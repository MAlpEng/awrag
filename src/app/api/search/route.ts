import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { generateEmbeddings } from '@/lib/embedding/client';
import { EMBEDDING_MODEL } from '@/lib/config';
import { incrementUsage } from '@/lib/fastspring/subscription';
import { understandQuery } from '@/lib/rag/query-understand';
import { buildTaskInstruction } from '@/lib/query/buildTaskInstruction';

export async function POST(request: NextRequest) {
  try {
    console.log('Search endpoint called');

    // Initialize authenticated Supabase client
    const supabase = await createClient();

    // Check user authentication
    const { data: { user }, error: userError } = await supabase.auth.getUser();

    if (userError || !user) {
      console.log('Authentication failed:', userError?.message || 'No user found');
      return NextResponse.json(
        { success: false, error: 'Authentication required' },
        { status: 401 }
      );
    }

    console.log('Search request from authenticated user:', user.id);

    const { query, limit = 10, project_ids } = await request.json();

    if (!query || typeof query !== 'string') {
      return NextResponse.json(
        { success: false, error: 'Query parameter is required and must be a string' },
        { status: 400 }
      );
    }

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
    //     (the bug originally reported in Task #591, fixed in v1 in #592).
    //
    // The in-app route uses an RLS-scoped cookie client, so RLS
    // (projects_select_policy = user_id = auth.uid()) automatically scopes
    // both branches to the authenticated user's own rows — no service-role
    // client is needed (unlike /api/v1/search which uses bearer-token auth).
    let userProjects: Array<{ id: string; name: string }> = [];
    try {
      if (project_ids && Array.isArray(project_ids) && project_ids.length > 0) {
        const { data, error } = await supabase
          .from('projects')
          .select('id, name')
          .eq('user_id', user.id)
          .in('id', project_ids);

        if (error) {
          console.error('selected projects lookup failed, skipping folder-name scoping', error);
        } else {
          userProjects = (data as Array<{ id: string; name: string }>) || [];
        }
      } else {
        const { data, error } = await supabase
          .from('projects')
          .select('id, name')
          .eq('user_id', user.id);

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
    let parsedQuery: any = null;
    try {
      console.log('forwarding projectFolderNames to brain',
        { count: projectFolderNames.length, names: projectFolderNames });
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

    // Compute taskInstruction from parsedQuery instructions
    const taskInstruction = buildTaskInstruction(parsedQuery?.instructions ?? []);

    // Three-tier threshold: broad retrieval bypasses, project-scoped lowers bar, full search stays strict
    const threshold =
      parsedQuery?.constraints?.broadRetrieval ? 0.0
        : (project_ids && Array.isArray(project_ids) && project_ids.length > 0) ? 0.3
        : 0.5;

    // Build semantic queries array with safe fallback
    const semanticQueries: string[] =
      parsedQuery?.targets?.semantic_queries?.length > 0
        ? parsedQuery.targets.semantic_queries
        : [query];

    if (parsedQuery?.targets?.hyde_snippet) {
      semanticQueries.push(parsedQuery.targets.hyde_snippet);
    }

    // Use first semantic query as effectiveQuery (for keyword fallback / logging only)
    const effectiveQuery = semanticQueries[0];

    console.log("search query selection", {
      raw: query,
      semantic_queries: semanticQueries,
      effective: effectiveQuery,
    });

    // Access constraints.doc_scope
    const docScope =
      parsedQuery?.constraints?.doc_scope &&
      Array.isArray(parsedQuery.constraints.doc_scope)
        ? parsedQuery.constraints.doc_scope
        : [];

    console.log("query constraints.doc_scope", { docScope });

    // Extract date_range from parsedQuery.constraints.date_range
    const dateRange = parsedQuery?.constraints?.date_range ?? null;

    let effectiveDateRange: { from: string; to: string } | null = null;
    if (dateRange && typeof dateRange.from === 'string' && typeof dateRange.to === 'string') {
      effectiveDateRange = {
        from: dateRange.from,
        to: dateRange.to,
      };
    } else {
      console.log('query constraints.date_range invalid or missing, skipping date filter', {
        dateRange,
      });
    }

    // Extract keyword_terms from parsedQuery.targets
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

    console.log("query targets.keyword_terms", { keywordTerms });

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

    // Used as the query_text argument to hybrid_search (the raw text the RPC
    // falls back to when keyword_query is empty/null).
    const effectiveQueryTextForRpc = keywordQueryText || effectiveQuery;

    // Validate project_ids if provided
    if (project_ids && (!Array.isArray(project_ids) || !project_ids.every((id: any) => typeof id === 'string'))) {
      return NextResponse.json(
        { success: false, error: 'project_ids must be an array of UUID strings' },
        { status: 400 }
      );
    }

    // Resolve doc_scope (project name references from query understanding) to
    // project IDs, with USER-OVERRIDE semantics (Option 1a — matches the v1
    // route's Task #592 fix):
    //   - If the user explicitly selected projects (`project_ids` non-empty),
    //     the user's choice is the hard floor: we IGNORE the brain's
    //     `doc_scope` narrowing entirely and search exactly what the user
    //     picked. The brain's folder-name guessing is only honoured in
    //     search-all mode, where it is the user's only narrowing signal.
    //     This guarantees a user-selected folder can never be silently
    //     dropped because the brain's `doc_scope` didn't include it (the
    //     prior intersection logic could drop user-selected folders).
    //   - If the user is in search-all mode (no `project_ids`), apply the
    //     brain's `doc_scope`: resolve each name to a project id via the
    //     already-fetched `userProjects` map (no extra DB call — the (name)
    //     uniqueness is guaranteed per-user by `idx_projects_user_name_unique`),
    //     and narrow `effectiveProjectIds` to the matched ids.
    //   - On no/empty name match in search-all mode: fall back to searching
    //     all the user's projects (`effectiveProjectIds` stays null), which
    //     is what the user implicitly asked for by being in search-all mode.
    let effectiveProjectIds = project_ids || null;

    const userExplicitlySelected =
      project_ids && Array.isArray(project_ids) && project_ids.length > 0;

    if (docScope.length > 0 && !userExplicitlySelected && userProjects.length > 0) {
      // `docScope` kommt aus dem (untypisierten) Brain-JSON; die Annotation
      // macht den Callback typsicher (war der einzige tsc-Fehler dieser Datei).
      const lowercaseScope = new Set(docScope.map((s: string) => s.toLowerCase()));
      const scopeMatchedIds = userProjects
        .filter(p => lowercaseScope.has(p.name.toLowerCase()))
        .map(p => p.id);

      if (scopeMatchedIds.length > 0) {
        effectiveProjectIds = scopeMatchedIds;
        console.log('doc_scope narrowed project_ids (search-all mode)',
          { docScope, effectiveProjectIds });
      } else {
        console.log('doc_scope did not match any user projects, searching all (search-all mode)', {
          docScope,
        });
      }
    } else if (userExplicitlySelected) {
      console.log('doc_scope ignored — user explicitly selected projects (Option 1a user-override)', {
        docScope,
        project_ids,
      });
    }

    console.log('Search query:', query);

    // Generate embeddings for all semantic queries using self-hosted service
    let queryEmbeddings: number[][];

    try {
      queryEmbeddings = await Promise.all(
        semanticQueries.map(q =>
          generateEmbeddings([q]).then(e => e[0])
        )
      );

      if (!queryEmbeddings.length || queryEmbeddings.some(e => !e || e.length !== 768)) {
        throw new Error('Invalid embeddings returned from service');
      }

      console.log('Query embeddings generated', {
        count: queryEmbeddings.length,
        dimensions: queryEmbeddings[0].length,
      });
    } catch (embeddingError) {
      console.error('Query embedding error:', embeddingError);
      return NextResponse.json(
        { success: false, error: 'Failed to generate query embeddings' },
        { status: 500 }
      );
    }
    
    // Perform vector similarity search using the RPC function
    try {
      console.log('Performing vector similarity search with threshold:', threshold);
      console.log('Query embedding dimensions:', queryEmbeddings[0].length);

      // Define the type for hybrid search results
      type HybridSearchResult = {
        document_id: string;
        document_name: string;
        filename: string;
        content: string;
        chunk_index: number;
        similarity: number;
        keyword_rank: number;
        rrf_score: number;
        search_type: string;
        document_summary?: string;
        summary_similarity?: number;
      };

      // include debugging to see api call for RPC
      console.log('HYBRID_SEARCH_SETUP', {
        semanticQueries,
        keywordQueryText,
        threshold,
        effectiveProjectIds,
        dateRange: effectiveDateRange, // NEW
        embeddingCount: queryEmbeddings.length,
        embeddingDim: queryEmbeddings[0]?.length,
      });
      
      // Run hybrid_search once per embedding      
      const hybridCalls = queryEmbeddings.map((embedding, index) => {
        console.log('HYBRID_SEARCH_CALL', {
          index,
          query_text: effectiveQueryTextForRpc,
          keyword_query: keywordQueryText || null,
          embedding_dim: embedding.length,
          threshold,
          keyword_limit: 20,
          match_count: limit,
          project_ids_param: effectiveProjectIds || null,
          date_range_param: effectiveDateRange,
        });

        return supabase.rpc('hybrid_search', {
          query_text: effectiveQueryTextForRpc,
          query_embedding: embedding,
          user_id_param: user.id,
          similarity_threshold: threshold,
          keyword_limit: 20,
          match_count: limit,
          project_ids_param: effectiveProjectIds || null,
          date_range_param: effectiveDateRange,
          keyword_query: keywordQueryText || null,
          basket_guarantee: false,
        });
      });

      // debug block added until here

      const hybridResults = await Promise.all(hybridCalls);

      // Flatten results and check for errors
      const searchResultsArrays: HybridSearchResult[][] = [];
      for (const { data, error } of hybridResults) {
        if (error) {
          console.error('Similarity search error for one semantic query:', error);
          return NextResponse.json(
            {
              success: false,
              error: 'Search failed. Please try again.',
              details: error.message,
            },
            { status: 500 }
          );
        }
        if (data) searchResultsArrays.push(data);
      }

      const searchResults: HybridSearchResult[] = searchResultsArrays.flat();
      console.log('Vector search completed, results:', searchResults.length);

      // Group results by document and aggregate information
      type MatchingChunk = {
        chunk_index: number;
        content: string;
        similarity: number;
        keyword_rank: number;
        rrf_score: number;
        search_type: string;
      };

      type DocumentGroup = {
        document_id: string;
        document_name: string;
        filename: string;
        matching_chunks: MatchingChunk[];
        max_similarity: number;
        max_rrf_score: number;
        total_matches: number;
        original_name?: string;
        file_size?: number;
        status?: string;
        created_at?: string;
        storage_path?: string;
        document_summary?: string;
        metadata?: any;
        project_id?: string;
      };

      const groupedResults = new Map<string, DocumentGroup>();

      if (searchResults && searchResults.length > 0) {
        for (const result of searchResults) {
          const docId = result.document_id;

          if (!groupedResults.has(docId)) {
            groupedResults.set(docId, {
              document_id: docId,
              document_name: result.document_name || 'Unknown',
              filename: result.filename || '',
              matching_chunks: [],
              max_similarity: 0,
              max_rrf_score: 0,
              total_matches: 0
            });
          }

          const docGroup = groupedResults.get(docId)!;
          const rrf = result.rrf_score ?? 0;
          const kw = result.keyword_rank ?? 0;
          const st = result.search_type ?? 'vector';

          docGroup.matching_chunks.push({
            chunk_index: result.chunk_index,
            content: result.content,
            similarity: result.similarity,
            keyword_rank: kw,
            rrf_score: rrf,
            search_type: st
          });
          docGroup.max_similarity = Math.max(docGroup.max_similarity, result.similarity);
          docGroup.max_rrf_score = Math.max(docGroup.max_rrf_score, rrf);
          docGroup.total_matches++;
        }

        Array.from(groupedResults.values()).forEach((group: DocumentGroup) => {
          group.matching_chunks.sort((a: MatchingChunk, b: MatchingChunk) => b.rrf_score - a.rrf_score);
        });
      }

      // Fetch complete document details for all documents in results
      if (groupedResults.size > 0) {
        const documentIds = Array.from(groupedResults.keys());

        const { data: documents, error: docError } = await supabase
          .from('documents')
          .select('id, filename, original_name, file_size, status, created_at, storage_path, document_summary, metadata, project_id')
          .in('id', documentIds);

        if (docError) {
          console.error('Error fetching document details:', docError);
        } else if (documents) {
          // Merge document details into grouped results
          (documents as any[]).forEach(doc => {
            const group = groupedResults.get(doc.id);
            if (group) {
              Object.assign(group, doc);
            }
          });
        }
      }

      // Convert to array and sort by max RRF score
      const aggregatedResults: DocumentGroup[] = Array.from(groupedResults.values())
        .sort((a, b) => b.max_rrf_score - a.max_rrf_score);

      // Track search usage for plan limits (monthly incremental counter)
      try {
        await incrementUsage(supabase, user.id, 'searches', 1);
        console.log('Search usage incremented for user:', user.id);
      } catch (usageError) {
        console.error('Failed to increment search usage:', usageError);
        // Continue with search response even if tracking fails
      }

      return NextResponse.json({
        success: true,
        data: {
          results: aggregatedResults,
          raw_chunks: searchResults || [],
          query: effectiveQuery,
          original_query: query,
          total_documents: aggregatedResults.length,
          total_chunks: searchResults?.length || 0,
          search_type: 'hybrid_rrf',
          threshold_used: threshold,
          instructions: parsedQuery?.instructions ?? [],   // raw array, for reference
          taskInstruction,                                 // pre-built human-readable string
        },
        message: searchResults?.length === 0
          ? `No documents found matching your query with similarity above ${threshold * 100}%`
          : `Found ${aggregatedResults.length} documents with ${searchResults?.length || 0} matching chunks`
      });

    } catch (searchError) {
      console.error('Search execution error:', searchError);
      return NextResponse.json(
        { success: false, error: 'Search execution failed' },
        { status: 500 }
      );
    }

  } catch (error) {
    console.error('Unexpected search error:', error);
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    );
  }
}

export async function GET(request: NextRequest) {
  // Simple GET endpoint for testing
  return NextResponse.json({
    success: true,
    message: 'Search endpoint is working. Use POST with { "query": "your search query" }'
  });
}
