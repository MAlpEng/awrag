import { NextRequest, NextResponse } from 'next/server';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { generateEmbeddings } from '@/lib/embedding/client';
import { z } from 'zod';
import { unauthorizedResponse, errorResponse } from '@/lib/api-auth';
import { validateApiKeyFromDb } from '@/lib/api-keys';
import { validateOAuthToken } from '@/lib/auth/validateOAuthToken';
import { checkApiKeyRateLimit, isInternalCall, readApiRateLimit } from '@/lib/rate-limit';
import { incrementUsage, getUserSubscription } from '@/lib/fastspring/subscription';
import type { Database } from '@/lib/supabase/types';
import { EMBEDDING_MODEL } from '@/lib/config';
import { understandQuery, type QueryUnderstandingResult } from '@/lib/rag/query-understand';
import { rerank } from '@/lib/rag/rerank';
import { buildTaskInstruction } from '@/lib/query/buildTaskInstruction';

const corsHeaders = {
  'Access-Control-Allow-Origin': 'https://app.laiers.ai',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

const CANDIDATE_CHUNKS_PER_DOCUMENT = 3;

/**
 * Resolve the effective project scope for a search.
 *
 * `allowlist` comes from the API key (`api_keys.project_ids`). It is applied by
 * /api/v1/mcp and by keys that carry a project restriction; it never comes from
 * the query-understanding brain.
 *
 * - no allowlist            -> the client's selection (or null = all projects)
 * - allowlist, no selection -> the allowlist itself
 * - selection within it     -> the selection
 * - selection outside it    -> 'forbidden'
 */
export type ProjectScope = string[] | null | 'forbidden';

export function resolveAllowedProjectIds(
  requested: string[] | null | undefined,
  allowlist: string[] | null | undefined
): ProjectScope {
  const selected = requested && requested.length > 0 ? requested : null;
  const allowed = allowlist && allowlist.length > 0 ? allowlist : null;

  if (!allowed) return selected;
  if (!selected) return [...allowed];

  const allowedSet = new Set(allowed);
  return selected.every(id => allowedSet.has(id)) ? [...selected] : 'forbidden';
}

const RERANK_MIN_SCORE = (() => {
  const raw = process.env.RERANK_MIN_SCORE;
  if (raw === undefined || raw.trim() === '') return 0.05;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0.05;
})();

const RERANK_RELATIVE_MIN_RATIO = (() => {
  const raw = process.env.RERANK_RELATIVE_MIN_RATIO;
  if (raw === undefined || raw.trim() === '') return 0.25;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed >= 0 && parsed <= 1 ? parsed : 0.25;
})();

const searchRequestSchema = z.object({
  query: z.string().min(1).max(20000).describe('The search query text'),
  project_ids: z.array(z.string().uuid()).optional().describe('Filter by specific project UUIDs'),
  limit: z.number().int().min(1).optional().default(10).describe('Number of documents returned in results (default: 10)'),
  threshold: z.number().min(0).max(1).optional().default(0.5).describe('Similarity threshold (default: 0.5)'),
  candidate_limit: z.number().int().min(1).max(200).optional().default(30).describe('Chunk candidates fetched per query embedding from the RPC before dedupe and grouping (default: 30, max: 200)'),
  min_doc_score: z.number().min(0).max(1).optional().default(0.01).describe('Min max_rrf_score for a document to survive grouping (default: 0.01)'),
  enable_multi_concept: z.boolean().optional().default(false).transform(() => false),
  brain: z.boolean().optional().default(true).describe('Query-understanding brain (default: true; false = raw query only)'),
});

interface SearchResult {
  content: string;
  similarity: number;
  keyword_rank: number;
  rrf_score: number;
  rerank_score?: number;
  search_type: string;
  // Chunk provenance taken straight from the RPC row (document_chunks.page /
  // .section). Set by the search RPCs; the metadata fallback below stays for
  // rows/paths that carry the values only in the document metadata.
  page?: number | null;
  section?: string | null;
  kind?: string | null;
  metadata: {
    document_id: string;
    document_name: string;
    project_id: string;
    project_name?: string;
    chunk_index: number;
    // Page/section come from the stored chunk metadata; either key may be set
    // depending on the parser (PDF pagination vs. markdown headings).
    page?: number | string;
    page_number?: number | string;
    section?: string;
    heading?: string;
    kind?: string;
  };
}

interface GroupedSearchResult {
  document_id: string;
  document_name: string;
  filename: string;
  matching_chunks: Array<{
    chunk_index: number;
    content: string;
    similarity: number;
    keyword_rank: number;
    rrf_score: number;
    rerank_score?: number;
    search_type: string;
    page: number | null;
    section: string | null;
    kind: string | null;
  }>;
  max_similarity: number;
  max_rrf_score: number;
  max_rerank_score?: number;
  total_matches: number;
  project_id: string;
  project_name?: string;
  document_summary?: string;
  summary_similarity?: number;
  // NEW: Document metadata fields for browser extension
  metadata?: {
    source: string;
    normalized: {
      title: string;
      authors?: string[];
      year?: number;
      doi?: string | null;
      journal?: string | null;
      tags?: string[];
    };
  } | null;
  file_size?: number;
  created_at?: string;
}

interface DocumentBasket {
  document_id: string;
  document_name: string;
  summary_text: string;
  summary_similarity: number;
  search_type: string;
}

/**
 * Page number from a raw value: the RPC column is an integer, stored metadata
 * carries a number or a numeric string. Anything else (or a non-positive value)
 * is "no page" — never guessed as page 1.
 */
function normalizePage(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) return Math.round(raw);
  if (typeof raw === 'string' && /^\d+$/.test(raw.trim())) {
    const parsed = Number(raw.trim());
    return parsed > 0 ? parsed : null;
  }
  return null;
}

function normalizeSection(raw: unknown): string | null {
  return typeof raw === 'string' && raw.trim() ? raw.trim() : null;
}

/**
 * Page number of a chunk from its stored metadata, or null when the source had
 * no pagination. Keeps the shape identical across the parsers (number or
 * numeric string under `page` / `page_number`).
 */
function chunkPage(meta: SearchResult['metadata'] | undefined): number | null {
  return normalizePage(meta?.page ?? meta?.page_number);
}

function chunkSection(meta: SearchResult['metadata'] | undefined): string | null {
  return normalizeSection(meta?.section ?? meta?.heading);
}

const CHUNK_KINDS = new Set(['text', 'table', 'code', 'heading', 'list', 'image']);

/**
 * Chunk kind from a raw value (RPC column or stored metadata). Anything outside
 * the six known kinds — including null for pre-kind chunks — is "no kind".
 */
function chunkKind(meta: { kind?: unknown } | undefined): string | null {
  if (typeof meta?.kind !== 'string') return null;
  const value = meta.kind.trim().toLowerCase();
  return CHUNK_KINDS.has(value) ? value : null;
}

/**
 * Groups search result chunks by document and aggregates information
 * Merges basket summary data when available (from Stage 1)
 * Limits to top K chunks per document for balanced representation
 * Fetches and merges document metadata for browser extension
 *
 * Exported so the chunk -> `matching_chunks` mapping (page/section provenance
 * with its metadata fallback) can be probed offline with pure fixtures.
 */
export async function groupChunksByDocument(
  searchResults: SearchResult[],
  supabase: any,
  basketMap?: Map<string, DocumentBasket>,
  chunksPerDocument: number = 3  // NEW: Configurable K (defaults to 3)
): Promise<GroupedSearchResult[]> {
  const groupedResults = new Map<string, GroupedSearchResult>();

  if (searchResults && searchResults.length > 0) {
    // First pass: Group all chunks by document
    const documentChunks = new Map<string, SearchResult[]>();
    for (const result of searchResults) {
      const docId = result.metadata.document_id;
      if (!documentChunks.has(docId)) {
        documentChunks.set(docId, []);
      }
      documentChunks.get(docId)!.push(result);
    }

    // Second pass: Limit to top K chunks per document (use function parameter, not hard-coded value)
    documentChunks.forEach((chunks, docId) => {
      const topChunks = chunks
        .sort((a: SearchResult, b: SearchResult) => b.rrf_score - a.rrf_score)
        .slice(0, chunksPerDocument);

      const firstChunk = topChunks[0];
      groupedResults.set(docId, {
        document_id: docId,
        document_name: firstChunk.metadata.document_name || 'Unknown',
        filename: firstChunk.metadata.document_name || '',
        matching_chunks: topChunks.map((chunk: SearchResult) => ({
          chunk_index: chunk.metadata.chunk_index,
          content: chunk.content,
          similarity: chunk.similarity,
          keyword_rank: chunk.keyword_rank,
          rrf_score: chunk.rrf_score,
          rerank_score: chunk.rerank_score,
          search_type: chunk.search_type,
          page: chunk.page ?? chunkPage(chunk.metadata),
          section: chunk.section ?? chunkSection(chunk.metadata),
          kind: chunk.kind ?? chunkKind(chunk.metadata)
        })),
        max_similarity: topChunks[0].similarity,
        max_rrf_score: topChunks[0].rrf_score,
        max_rerank_score: Math.max(...topChunks.map((c: SearchResult) => c.rerank_score ?? 0)),
        total_matches: topChunks.length,
        project_id: firstChunk.metadata.project_id,
        project_name: firstChunk.metadata.project_name
      });

      // Merge basket summary data if available (Stage 1 context)
      if (basketMap) {
        const basket = basketMap.get(docId);
        if (basket) {
          groupedResults.get(docId)!.document_summary = basket.summary_text;
          groupedResults.get(docId)!.summary_similarity = basket.summary_similarity;
          console.log(`🧺 [BASKET MERGE] Merged summary for doc ${docId}: summary_length=${basket.summary_text?.length || 0}, similarity=${basket.summary_similarity}`);
        }
      }
    });

    const documentIds = Array.from(groupedResults.keys());
    if (documentIds.length > 0) {
      try {
        const { data: documentsMetadata, error: metadataError } = await supabase
          .from('documents')
          .select('id, metadata, file_size, created_at')
          .in('id', documentIds);

        if (!metadataError && documentsMetadata) {
          // Merge metadata into grouped results
          for (const doc of documentsMetadata) {
            const groupedResult = groupedResults.get(doc.id);
            if (groupedResult) {
              groupedResult.metadata = doc.metadata;
              groupedResult.file_size = doc.file_size;
              groupedResult.created_at = doc.created_at;
            }
          }
          console.log(`✅ [METADATA] Merged metadata for ${documentsMetadata.length} documents`);
        } else {
          console.warn('⚠️  [METADATA] Failed to fetch document metadata:', metadataError?.message);
        }
      } catch (error) {
        console.error('❌ [METADATA] Error fetching document metadata:', error);
      }
    }
  }

  // Convert to array and sort by max rrf_score
  return Array.from(groupedResults.values())
    .sort((a, b) => b.max_rrf_score - a.max_rrf_score);
}

/**
 * Stage 1: Find relevant documents via summary similarity search
 * Returns full basket data including summaries for context
 * Implements graceful fallback - returns null on error to allow full search
 *
 * Stage 1 is vector-similarity-only against summary_embedding. An optional
 * explicit_doc_reference (websearch-syntax string) triggers a narrow
 * title/author shortcut that unions matching document IDs into the result
 * set with search_type = 'explicit_reference'.
 */
async function getRelevantDocuments(
  supabase: any,
  queryEmbedding: number[],
  userId: string,
  projectIds: string[] | null,
  summaryThreshold: number = 0.3,
  dateRange: { from: string; to: string } | null = null,
  explicitDocReference: string | null = null
): Promise<DocumentBasket[] | null> {
  try {
    console.log('🎯 [BASKET STAGE 1] Finding relevant documents via vector similarity search', {
      hasExplicitRef: !!explicitDocReference,
    });

    const { data: relevantDocs, error: basketError } = await supabase
      .rpc('hybrid_document_search', {
        query_embedding: queryEmbedding,
        user_id_param: userId,
        similarity_threshold: summaryThreshold,
        match_count: 20,
        project_ids_param: projectIds,
        date_range_param: dateRange,
        explicit_doc_reference: explicitDocReference
      });

    if (basketError) {
      console.warn('⚠️  [BASKET STAGE 1] Hybrid document search failed, falling back to full search:', basketError.message);
      return null;
    }

    const documentBaskets: DocumentBasket[] = relevantDocs?.map((doc: any) => ({
      document_id: doc.document_id,
      document_name: doc.document_name,
      summary_text: doc.document_summary,
      summary_similarity: doc.similarity,
      search_type: doc.search_type ?? 'hybrid'
    })) || [];

    console.log(`✅ [BASKET STAGE 1] Found ${documentBaskets.length} relevant documents via hybrid search`);
    return documentBaskets;
  } catch (error) {
    console.warn('⚠️  [BASKET STAGE 1] Unexpected error, falling back to full search:', error);
    return null;
  }
}

/**
 * OPTIONS /api/v1/search
 * Handle CORS preflight requests
 */
export async function OPTIONS(request: NextRequest) {
  return new NextResponse(null, {
    status: 200,
    headers: corsHeaders,
  });
}

/**
 * POST /api/v1/search
 * Vector similarity search over user's documents
 * Requires: Bearer token (OAuth access token or API key) in Authorization header
 */
export async function POST(request: NextRequest) {
  // Optional listwise rerank in front of the grouping step; off unless the env switch is set.
  const rerankEnabled = process.env.RERANK_ENABLED === '1';
  try {
    const authHeader = request.headers.get('authorization');

    if (!authHeader) {
      return unauthorizedResponse('Missing Authorization header', corsHeaders);
    }

    if (!authHeader.startsWith('Bearer ')) {
      return unauthorizedResponse('Invalid Authorization format. Use: Bearer <token>', corsHeaders);
    }

    const token = authHeader.substring(7).trim();

    if (!token) {
      return unauthorizedResponse('Empty Bearer token', corsHeaders);
    }

    let userId: string | undefined;
    let apiKeyProjectIds: string[] | null = null;
    let authViaApiKey = false;
    const oauthResult = await validateOAuthToken(token);

    if (oauthResult.isValid) {
      userId = oauthResult.userId;
    } else {
      const apiKeyResult = await validateApiKeyFromDb(token);

      if (!apiKeyResult.isValid) {
        return unauthorizedResponse('Authentication failed. Invalid OAuth token or API key.', corsHeaders);
      }

      userId = apiKeyResult.userId;
      apiKeyProjectIds = apiKeyResult.projectIds ?? null;
      authViaApiKey = true;

      // Before any embedding/DB work: rate limit per API key.
      // Internal calls (MCP -> REST on the same instance) are skipped, the outer
      // MCP request already consumed its token.
      if (!isInternalCall(request)) {
        const gate = checkApiKeyRateLimit(apiKeyResult.keyId ?? apiKeyResult.userId ?? 'unknown');
        if (!gate.allowed) {
          const retryAfter = Math.max(1, Math.ceil(gate.retryAfterMs / 1000));
          return NextResponse.json(
            {
              success: false,
              error: `Rate limit exceeded: max ${readApiRateLimit()} requests per minute per API key. Retry in ${retryAfter}s.`,
            },
            { status: 429, headers: { ...corsHeaders, 'Retry-After': String(retryAfter) } }
          );
        }
      }
    }

    if (!userId) {
      return errorResponse('Unable to identify user from credentials', 403, undefined, corsHeaders);
    }

    const supabase = createSupabaseClient<Database>(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false
        }
      }
    );

    const subscription = await getUserSubscription(supabase, userId);
    if (!subscription) {
      return errorResponse('Unable to retrieve subscription details', 500, undefined, corsHeaders);
    }
    const searchesUsed = subscription.current_usage.searches_used;
    const searchesLimit = subscription.plan?.limits.searches_per_month || 100;

    if (searchesUsed >= searchesLimit) {
      return errorResponse(
        `Monthly search limit reached (${searchesLimit} searches). Upgrade your plan for more searches.`,
        403,
        { currentUsage: searchesUsed, limit: searchesLimit },
        corsHeaders
      );
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch (e) {
      return errorResponse('Invalid JSON in request body', 400, undefined, corsHeaders);
    }

    const validationResult = searchRequestSchema.safeParse(body);
    if (!validationResult.success) {
      const issues = validationResult.error.issues;
      // Give a human-readable message for the most common failure
      const queryIssue = issues.find(i => i.path.includes('query'));
      let errorMessage = 'Invalid request parameters';
      if (queryIssue && queryIssue.code === 'too_big') {
        errorMessage = `Query too long (max ${(queryIssue.maximum as number)} characters)`;
      }
      return errorResponse(
        errorMessage,
        400,
        { errors: validationResult.error.flatten() },
        corsHeaders
      );
    }

    const { query, project_ids, limit, threshold, candidate_limit, min_doc_score, brain } = validationResult.data;

    const allowedProjectIds = resolveAllowedProjectIds(project_ids ?? null, authViaApiKey ? apiKeyProjectIds : null);
    if (allowedProjectIds === 'forbidden') {
      return errorResponse('project not allowed for this key', 403, undefined, corsHeaders);
    }
    console.log('[SEARCH] project allowlist', { viaApiKey: authViaApiKey, requested: project_ids ?? null, allowed: allowedProjectIds });

    // Fetch the user's project folders up front so the query-understanding
    // brain can scope `doc_scope` to real folder names (case-insensitive /
    // singular-plural / abbreviation matching), and so we can later resolve
    // `doc_scope` -> project ids without a second round trip.
    //
    // Behaviour:
    //   - User sent `project_ids` (specific selection): fetch only those —
    //     the brain receives the names of the user's selected folders and may
    //     narrow WITHIN this set, but a user-selected folder is never dropped
    //     (see the doc_scope narrowing block below — Option 1a user-override).
    //   - No `project_ids` (search-all mode): fetch ALL of the user's projects
    //     — gives the brain the full authoritative folder list so that a
    //     query like "which of my CVs..." can narrow to the "CVs" folder even
    //     when the user has not pre-selected anything. Without this branch the
    //     brain used to receive [] and silently fell back to no narrowing
    //     (the bug originally reported in Task #591).
    let userProjects: Array<{ id: string; name: string }> = [];
    try {
      if (project_ids && Array.isArray(project_ids) && project_ids.length > 0) {
        const { data, error } = await supabase
          .from('projects')
          .select('id, name')
          .eq('user_id', userId)
          .in('id', project_ids) as any;
        if (error) {
          console.error('selected projects lookup failed, skipping folder-name scoping', error);
        } else {
          userProjects = (data as Array<{ id: string; name: string }>) || [];
        }
      } else {
        const { data, error } = await supabase
          .from('projects')
          .select('id, name')
          .eq('user_id', userId) as any;
        if (error) {
          console.error('all-projects lookup failed, skipping folder-name scoping', error);
        } else {
          userProjects = (data as Array<{ id: string; name: string }>) || [];
        }
      }
    } catch (projectsFetchError) {
      console.error('projects fetch failed, skipping folder-name scoping', projectsFetchError);
      userProjects = [];
    }

    // Authoritative list of folder names to send to query-understand. Empty
    // array = legacy behaviour (the brain acts without a folder list — this
    // only happens now if the projects fetch errored above; the search-all
    // mode deliberately populates the list with all the user's folders).
    const projectFolderNames: string[] = userProjects.map(p => p.name);

    // Call understandQuery for query understanding (read-only integration)
    let parsedQuery: QueryUnderstandingResult | null = null;
    if (brain) {
      try {
        console.log('forwarding projectFolderNames to brain',
          { count: projectFolderNames.length, names: projectFolderNames });
        // Call understandQuery without user token for simplified authentication
        parsedQuery = await understandQuery(query, projectFolderNames);
        console.log('Query understanding result:', {
          instructions: parsedQuery.instructions,
          targets: parsedQuery.targets,
          constraints: parsedQuery.constraints
        });
      } catch (understandError) {
        console.error('query-understand failed, using raw query:', understandError);
        // IMPORTANT: graceful fallback – do not throw, keep using raw query
      }
    }

    const effectiveQuery =
      parsedQuery?.targets?.semantic_queries?.[0] ||
      parsedQuery?.normalized_query ||
      query;

    const taskInstruction = buildTaskInstruction(parsedQuery?.instructions ?? []);

    const keywordTerms: string[] =
      parsedQuery?.targets?.keyword_terms &&
      Array.isArray(parsedQuery.targets.keyword_terms)
        ? [...parsedQuery.targets.keyword_terms]
        : [];

    if (parsedQuery?.normalized_entities) {
      const entityTypeKeys = ['products', 'orgs', 'people', 'datasets', 'concepts'] as const;
      const allAliases = entityTypeKeys.flatMap(
        key => (parsedQuery.normalized_entities[key] ?? []).flatMap((e: { aliases: string[] }) => e.aliases ?? [])
      );
      const existingLower = new Set(keywordTerms.map(t => t.toLowerCase()));
      for (const alias of allAliases) {
        if (!existingLower.has(alias.toLowerCase())) {
          keywordTerms.push(alias);
          existingLower.add(alias.toLowerCase());
        }
      }
    }

    // Build the keyword query string for websearch_to_tsquery.
    // Prefer the brain's keyword_query (already in websearch syntax with
    // multi-word phrases quoted). Fall back to building it from keyword_terms
    // by wrapping multi-word terms in double quotes and joining with spaces.
    const buildKeywordQuery = (terms: string[]): string =>
      terms
        .map(t => t.trim())
        .filter(t => t.length > 0)
        // websearch_to_tsquery treats " as phrase delimiter. Strip embedded
        // double quotes by replacing with a space, then collapse the run of
        // whitespace. Apostrophes are preserved (no O'Brien breakage).
        .map(t => t.replace(/"/g, ' ').replace(/\s+/g, ' ').trim())
        .filter(t => t.length > 0)
        .map(t => (t.includes(' ') ? `"${t}"` : t))
        .join(' ');

    const brainKeywordQuery =
      parsedQuery?.targets?.keyword_query && typeof parsedQuery.targets.keyword_query === 'string'
        ? parsedQuery.targets.keyword_query
        : null;

    const keywordQueryText = brainKeywordQuery ?? buildKeywordQuery(keywordTerms);

    // Build explicit_doc_reference for the Stage 1 title/author shortcut.
    // Only set when the brain explicitly flags a document/author/title
    // reference (exact_doc_names non-empty OR explicit_doc_reference set).
    const brainExplicitRef =
      parsedQuery?.targets?.explicit_doc_reference && typeof parsedQuery.targets.explicit_doc_reference === 'string'
        ? parsedQuery.targets.explicit_doc_reference
        : null;
    const explicitDocNames =
      parsedQuery?.targets?.exact_doc_names &&
      Array.isArray(parsedQuery.targets.exact_doc_names) &&
      parsedQuery.targets.exact_doc_names.length > 0
        ? parsedQuery.targets.exact_doc_names
        : [];
    const explicitDocReference =
      brainExplicitRef ?? (explicitDocNames.length > 0 ? buildKeywordQuery(explicitDocNames) : null);

    console.log(`🔎 [SEARCH] Starting search, limit: ${limit} results`);

    const summaryThreshold =
      parsedQuery?.constraints?.broadRetrieval ? 0.0 : 0.3;

    console.log('🧺 [STAGE 1] summary_threshold', {
      summaryThreshold,
      broadRetrieval: !!parsedQuery?.constraints?.broadRetrieval,
      brain: !!parsedQuery,
    });

    // Validate and map project constraints
    let validProjectIds: string[] | null = null;
    let effectiveProjectIds: string[] | null = Array.isArray(allowedProjectIds) ? [...allowedProjectIds] : null;

    // Resolve doc_scope (project name references from query understanding) to
    // project IDs, with USER-OVERRIDE semantics (Option 1a):
    //   - If the user explicitly selected projects (`project_ids` non-empty),
    //     the user's choice is the hard floor: we IGNORE the brain's
    //     `doc_scope` narrowing entirely and search exactly what the user
    //     picked. The brain's folder-name guessing is only honoured in
    //     search-all mode, where it is the user's only narrowing signal.
    //     This guarantees a user-selected folder can never be silently
    //     dropped because the brain's `doc_scope` didn't include it.
    //   - If the user is in search-all mode (no `project_ids`), apply the
    //     brain's `doc_scope`: resolve each name to a project id via the
    //     already-fetched `userProjects` map (no extra DB call — the (name)
    //     uniqueness is guaranteed per-user by
    //     `idx_projects_user_name_unique`), and narrow `effectiveProjectIds`
    //     to the matched ids.
    //   - On no/empty name match in search-all mode: fall back to searching
    //     all the user's projects (`effectiveProjectIds` stays null), which
    //     is what the user implicitly asked for by being in search-all mode.
    const docScope =
      parsedQuery?.constraints?.doc_scope &&
      Array.isArray(parsedQuery.constraints.doc_scope)
        ? parsedQuery.constraints.doc_scope
        : [];

    const userExplicitlySelected = !!effectiveProjectIds && effectiveProjectIds.length > 0;

    // doc_scope narrowing is NEUTRALISED by default (user rule 13.12.2026):
    // an empty project selection must mean "search all folders", never "search
    // whatever folder the brain guessed". The logic is kept intact so it can be
    // re-enabled with DOC_SCOPE_NARROWING=1 without touching the code again.
    const DOC_SCOPE_NARROWING_ENABLED = process.env.DOC_SCOPE_NARROWING === '1';

    if (docScope.length > 0 && !userExplicitlySelected && userProjects.length > 0) {
      const lowercaseScope = new Set(docScope.map(s => s.toLowerCase()));
      const scopeMatchedIds = userProjects
        .filter(p => lowercaseScope.has(p.name.toLowerCase()))
        .map(p => p.id);

      if (scopeMatchedIds.length > 0) {
        if (DOC_SCOPE_NARROWING_ENABLED) {
          effectiveProjectIds = scopeMatchedIds;
          console.log('doc_scope narrowed project_ids (search-all mode)',
            { docScope, effectiveProjectIds });
        } else {
          console.log('doc_scope suggestion ignored — searching all projects',
            { suggestedFolders: docScope, wouldHaveNarrowedTo: scopeMatchedIds, enableWith: 'DOC_SCOPE_NARROWING=1' });
        }
      }
    }
    // When userExplicitlySelected: do nothing — `effectiveProjectIds`
    // already equals `project_ids`, exactly honoring the user's selection
    // regardless of what the brain's `doc_scope` concluded.

    // If query understanding provided explicit project_ids, intersect with request parameters
    if (parsedQuery?.constraints?.project_ids && parsedQuery.constraints.project_ids.length > 0) {
      const queryConstraintProjectIds = parsedQuery.constraints.project_ids;

      if (effectiveProjectIds && effectiveProjectIds.length > 0) {
        // Intersect
        effectiveProjectIds = effectiveProjectIds.filter(id =>
          queryConstraintProjectIds.includes(id)
        );
      } else if (DOC_SCOPE_NARROWING_ENABLED) {
        // Only query constraints
        effectiveProjectIds = queryConstraintProjectIds;
      } else {
        // Same rule as doc_scope: a brain suggestion may not narrow the search.
        console.log('brain project_ids suggestion ignored — searching all projects',
          { suggestedProjectIds: queryConstraintProjectIds, enableWith: 'DOC_SCOPE_NARROWING=1' });
      }
    }

    // Validate final project IDs against user's owned projects
    if (effectiveProjectIds && effectiveProjectIds.length > 0) {
      const { data: ownedProjectIds } = await supabase
        .from('projects')
        .select('id')
        .eq('user_id', userId)
        .in('id', effectiveProjectIds) as any;

      validProjectIds = (ownedProjectIds as Array<{ id: string }>)?.map(p => p.id) || [];
    }

    // Extract date range constraint from query understanding
    const rawDateRange = parsedQuery?.constraints?.date_range ?? null;
    let dateRange: { from: string; to: string } | null = null;
    if (rawDateRange && typeof rawDateRange.from === 'string' && typeof rawDateRange.to === 'string') {
      dateRange = { from: rawDateRange.from, to: rawDateRange.to };
    } else {
      console.log('query constraints.date_range invalid or missing, skipping date filter', { rawDateRange });
    }

    // Compute dynamic Stage 2 threshold based on broadRetrieval constraint.
    // Used for hybrid_search similarity_threshold parameter.
    // Degraded mode (brain failed, parsedQuery null) must not fall back to the
    // strict client default 0.5; use the same 0.3 as Stage 1 instead.
    const stage2Reason: 'brain_failed' | 'broad_retrieval' | 'client' =
      !parsedQuery ? 'brain_failed' : parsedQuery.constraints?.broadRetrieval ? 'broad_retrieval' : 'client';
    const stage2Threshold =
      stage2Reason === 'broad_retrieval' ? 0.0 : stage2Reason === 'brain_failed' ? 0.3 : threshold;
    console.log('🧺 [STAGE 2] threshold', { stage2Threshold, reason: stage2Reason });

    const semanticQueries: string[] =
      (parsedQuery?.targets?.semantic_queries?.length ?? 0) > 0
        ? [...parsedQuery!.targets!.semantic_queries!]
        : [effectiveQuery];

    if (parsedQuery?.targets?.hyde_snippet) {
      semanticQueries.push(parsedQuery.targets.hyde_snippet);
    }

    let queryEmbeddings: number[][];
    try {
      queryEmbeddings = await Promise.all(
        semanticQueries.map(q =>
          generateEmbeddings([q]).then(e => e[0])
        )
      );

      if (!queryEmbeddings.length || queryEmbeddings.some(e => !e || e.length !== 768)) {
        throw new Error('Invalid embedding returned from service');
      }
    } catch (embeddingError) {
      console.error('❌ [SEARCH] Embedding error:', embeddingError);
      throw embeddingError;
    }

    const basketPromises = queryEmbeddings.map((emb) =>
      getRelevantDocuments(supabase, emb, userId!, validProjectIds || null, summaryThreshold, dateRange, explicitDocReference)
    );
    const basketResults = await Promise.all(basketPromises);

    const mergedBasketMap = new Map<string, DocumentBasket>();
    let allBasketsFailed = true;
    for (const baskets of basketResults) {
      if (baskets !== null) {
        allBasketsFailed = false;
        for (const b of baskets) {
          const existing = mergedBasketMap.get(b.document_id);
          if (!existing || b.summary_similarity > existing.summary_similarity) {
            mergedBasketMap.set(b.document_id, b);
          }
        }
      }
    }

    const documentBaskets: DocumentBasket[] | null = allBasketsFailed ? null : Array.from(mergedBasketMap.values());

    const documentIds = documentBaskets?.map(b => b.document_id) || null;

    const basketMap = documentBaskets
      ? mergedBasketMap
      : undefined;

    if (basketMap && basketMap.size > 0) {
      console.log(`🧺 [BASKET] Created basketMap with ${basketMap.size} documents (from ${queryEmbeddings.length} embeddings)`);
      basketMap.forEach((basket: DocumentBasket, docId: string) => {
        console.log(`🧺 [BASKET] Doc ${docId}: summary_length=${basket.summary_text?.length || 0}, similarity=${basket.summary_similarity}`);
      });
    }

    const basketMode = documentBaskets === null
      ? 'fallback'
      : (documentBaskets.length === 0 ? 'empty' : 'basket');

    let effectiveDocumentIds = documentIds;
    if (documentBaskets !== null && documentBaskets.length === 0) {
      console.log('ℹ️  [SEARCH] No documents passed summary threshold, falling back to full chunk search');
      effectiveDocumentIds = null;
    }

    const searchMode = effectiveDocumentIds === null ? 'full' : 'basket';
    console.log(`🔎 [SEARCH] Mode: ${searchMode} (${effectiveDocumentIds?.length || 'all'} documents)`);

    const matchCount = Math.min(candidate_limit, 100);

    type HybridSearchResult = {
      chunk_id: string;
      document_id: string;
      content: string;
      chunk_index: number;
      similarity: number;
      keyword_rank: number;
      rrf_score: number;
      search_type: string;
      document_name: string;
      filename: string;
      created_at: string;
      project_id: string;
      project_name: string;
      // Chunk provenance columns added to the RPC in #786.
      page: number | null;
      section: string | null;
      kind: string | null;
    };

    const hybridCalls = queryEmbeddings.map((embedding) => {
      const rpcArgs = {
        query_text: keywordQueryText || effectiveQuery,
        query_embedding: embedding,
        user_id_param: userId,
        similarity_threshold: stage2Threshold,
        keyword_limit: 20,
        match_count: matchCount,
        project_ids_param: validProjectIds || null,
        date_range_param: dateRange,
        document_ids_filter: effectiveDocumentIds,
        keyword_query: keywordQueryText || null,
        basket_guarantee: effectiveDocumentIds !== null,
      };
      return supabase.rpc('hybrid_search', rpcArgs);
    });

    const hybridResults = await Promise.all(hybridCalls);

    const phraseResults: any[] = [];
    for (const { data, error } of hybridResults) {
      if (error) {
        console.error('❌ [SEARCH] Hybrid search error:', error);
        throw error;
      }
      if (data) phraseResults.push(...data);
    }

    const seen = new Set<string>();
    const dedupedResults = phraseResults.filter((r: any) => {
      if (seen.has(r.chunk_id)) return false;
      seen.add(r.chunk_id);
      return true;
    });

    console.log(`✅ [SEARCH] Found ${dedupedResults.length} unique results (from ${phraseResults.length} total)`);

    // 1) pro Dokument deckeln: nur die besten K Chunks je Dokument
    const perDocCount = new Map<string, number>();
    const cappedResults = [...dedupedResults]
      .sort((a: any, b: any) => (b.rrf_score ?? 0) - (a.rrf_score ?? 0))
      .filter((r: any) => {
        const docId = r.document_id ?? '';
        const n = perDocCount.get(docId) ?? 0;
        if (n >= CANDIDATE_CHUNKS_PER_DOCUMENT) return false;
        perDocCount.set(docId, n + 1);
        return true;
      });

    // 2) global auf candidate_limit
    const candidateCutResults = cappedResults.slice(0, candidate_limit);

    if (cappedResults.length < dedupedResults.length) {
      console.log(`✂️  [CANDIDATE CAP] ${dedupedResults.length} → ${cappedResults.length} chunks (max ${CANDIDATE_CHUNKS_PER_DOCUMENT} per document, ${perDocCount.size} documents)`);
    }

    if (candidateCutResults.length < dedupedResults.length) {
      console.log(`✂️  [CANDIDATE CUT] ${dedupedResults.length} → ${candidateCutResults.length} chunks (candidate_limit=${candidate_limit})`);
    }

    // Optional listwise rerank: reorder the candidate window before grouping.
    // Any failure (fallback, provider error, timeout, broken JSON) keeps the RRF order untouched.
    let rerankApplied = false;
    let rankedCandidates = candidateCutResults;
    if (rerankEnabled && candidateCutResults.length > 1) {
      const rerankStart = Date.now();
      let rerankModel: string | null = null;
      let rerankFallback = true;
      try {
        // Direkter Modulaufruf (kein HTTP-Selbstaufruf, Spec §4 D2). `rerank()`
        // fängt seine eigenen Fehler und liefert dann `fallback: true` mit der
        // Eingabereihenfolge; der try/catch hier bleibt als letzte Schranke.
        const outcome = await rerank(
          effectiveQuery,
          candidateCutResults.map((r: any) => ({
            id: r.chunk_id,
            text: (r.content ?? '').slice(0, 1500)
          }))
        );

        if (!outcome.fallback && Array.isArray(outcome.order) && outcome.order.length > 0) {
          const rankById = new Map<string, number>();
          const scoreById = new Map<string, number>();
          for (const entry of outcome.order) {
            if (typeof entry?.id !== 'string' || rankById.has(entry.id)) continue;
            rankById.set(entry.id, rankById.size);
            scoreById.set(entry.id, typeof entry.score === 'number' ? entry.score : 0);
          }
          const reranked = candidateCutResults
            .filter((r: any) => rankById.has(r.chunk_id))
            .sort((a: any, b: any) => rankById.get(a.chunk_id)! - rankById.get(b.chunk_id)!)
            .map((r: any) => ({ ...r, rerank_score: scoreById.get(r.chunk_id) }));
          // Chunks the model did not rank keep their original order at the end.
          const unranked = candidateCutResults.filter((r: any) => !rankById.has(r.chunk_id));
          rankedCandidates = [...reranked, ...unranked];
          rerankModel = outcome.model;
          rerankFallback = false;
          rerankApplied = true;
        } else {
          console.error('❌ [RERANK] fallback, keeping RRF order:', outcome.error ?? 'rerank failed');
        }
      } catch (rerankError) {
        console.error('❌ [RERANK] call failed, keeping RRF order:', rerankError instanceof Error ? rerankError.message : rerankError);
      }
      console.log(`[RERANK] n=${candidateCutResults.length} ms=${Date.now() - rerankStart} fallback=${rerankFallback} model=${rerankModel}`);
    }

    const allUniqueDocIds = new Set<string>();
    for (const result of candidateCutResults) {
      if (result.document_id) {
        allUniqueDocIds.add(result.document_id);
      }
    }

    const totalUniqueDocuments = allUniqueDocIds.size;
    const totalChunks = candidateCutResults.length;

    console.log(`📊 [SUMMARY] Total chunks: ${totalChunks}, Unique documents: ${totalUniqueDocuments}, Basket mode: ${basketMode}`);

    const processedResults: SearchResult[] = rankedCandidates.map((result: any) => ({
      content: result.content,
      similarity: result.similarity,
      keyword_rank: result.keyword_rank ?? 0,
      rrf_score: result.rrf_score ?? 0,
      rerank_score: result.rerank_score,
      search_type: result.search_type ?? 'hybrid',
      page: normalizePage(result.page),
      section: normalizeSection(result.section),
      kind: chunkKind({ kind: result.kind }),
      metadata: {
        document_id: result.document_id,
        document_name: result.document_name || result.filename || 'Unknown',
        project_id: result.project_id,
        project_name: result.project_name,
        chunk_index: result.chunk_index
      }
    }));

    const groupedResults = await groupChunksByDocument(
      processedResults,
      supabase,
      basketMap,
      limit
    );

    const preFilterCount = groupedResults.length;
    const topRerankScore = rerankApplied
      ? Math.max(0, ...groupedResults.map((doc: GroupedSearchResult) => doc.max_rerank_score ?? 0))
      : 0;
    const effectiveRerankMin = Math.max(RERANK_MIN_SCORE, topRerankScore * RERANK_RELATIVE_MIN_RATIO);
    let filteredResults = groupedResults.filter(
      (doc: GroupedSearchResult) => rerankApplied
        ? (doc.max_rerank_score ?? 0) >= effectiveRerankMin
        : doc.max_rrf_score >= min_doc_score
    );

    if (rerankApplied && filteredResults.length === 0 && preFilterCount > 0) {
      filteredResults = groupedResults;
      console.log(`⚠️  [RERANK-FILTER] 0 documents at min=${effectiveRerankMin}, keeping all ${preFilterCount}`);
    } else if (filteredResults.length < preFilterCount) {
      if (rerankApplied) {
        console.log(
          `✂️  [RERANK-FILTER] ${preFilterCount} → ${filteredResults.length} documents (relative=${RERANK_RELATIVE_MIN_RATIO}, top=${topRerankScore} → min=${effectiveRerankMin}, floor=${RERANK_MIN_SCORE})`
        );
      } else {
        console.log(
          `✂️  [MIN-DOC-SCORE] ${preFilterCount} → ${filteredResults.length} documents (min_doc_score=${min_doc_score})`
        );
      }
    }

    console.log(`🧺 [BASKET] Grouped ${filteredResults.length} documents`);
    for (const doc of filteredResults) {
      console.log(`🧺 [BASKET] Doc ${doc.document_id}: has_summary=${!!doc.document_summary}, summary_similarity=${doc.summary_similarity}, max_rrf_score=${doc.max_rrf_score}, max_rerank_score=${doc.max_rerank_score}`);
    }

    try {
      await incrementUsage(supabase, userId, 'searches', 1);
      console.log('Search usage incremented for user:', userId);
    } catch (usageError) {
      console.error('Failed to increment search usage:', usageError);
    }

    const returnedResults = filteredResults.slice(0, limit);
    console.log(`[LIMIT] Returning ${returnedResults.length} of ${filteredResults.length} documents (limit=${limit})`);

    const responseData: any = {
      query,
      total_unique_documents: totalUniqueDocuments,
      total_chunks: totalChunks,
      task_instruction: taskInstruction,
      basket_retrieval: {
        enabled: true,
        mode: basketMode === 'basket' ? 'hybrid_basket' : (basketMode === 'fallback' ? 'fallback' : 'empty'),
        baskets: effectiveDocumentIds?.length ?? 0,
        summaries_included: true,
        search_type: 'hybrid',
        summary_threshold: summaryThreshold,
        broad_retrieval: parsedQuery?.constraints?.broadRetrieval ?? false,
        candidate_limit,
        min_doc_score
      },
      results: returnedResults,
      result_count: returnedResults.length
    };

    return NextResponse.json({
      success: true,
      data: responseData
    }, {
      status: 200,
      headers: {
        ...corsHeaders,
        'X-Total-Count': String(totalChunks),
        'Cache-Control': 'no-cache, no-store, must-revalidate'
      }
    });

  } catch (error) {
    console.error('Search API error:', error);
    return errorResponse(`Internal server error: ${String(error)}`, 500, undefined, corsHeaders);
  }
}

/**
 * GET /api/v1/search
 * Returns endpoint information
 */
export async function GET(request: NextRequest) {
  return NextResponse.json({
    success: true,
    message: 'awRAG Search API v1',
    usage: {
      method: 'POST',
      authentication: 'Bearer token (OAuth access token or API key) required',
      body: {
        query: 'string (required) - The search query text',
        project_ids: 'array of UUIDs (optional) - Filter by specific projects',
        limit: 'number (optional) - Number of documents returned (default: 10)'
      }
    }
  }, {
    status: 200,
    headers: corsHeaders
  });
}
