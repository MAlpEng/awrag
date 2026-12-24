/**
 * Query-Understanding als reines Modul im App-Prozess.
 *
 * Portiert aus `supabase/functions/ragbox-query-understand/index.ts` (Karte 2/8,
 * `docs/specs/edge-functions-abbau.md` §4 D2 + §5). Der Port ist
 * **verhaltensneutral**: Prompt-Text, Token-Budgets, JSON-Reparatur und die
 * Retry-Logik sind byte-gleich aus der Edge Function übernommen; getauscht ist
 * nur der Transport (HTTP-Selbstaufruf -> `src/lib/ai/provider.ts`).
 *
 * Unterschiede zur Edge Function, absichtlich und ohne Verhaltenswirkung:
 * - Keine Auth: der Aufruf kommt aus dem eigenen Prozess, nicht von außen.
 *   (Die alte Edge Function ließ anonyme Aufrufe ohnehin zu.)
 * - Kein `serve()`-Handler, kein CORS, keine Supabase-Client-Instanz.
 *
 * Kein `next/server`-Import: das Modul ist ohne Next-Boot testbar.
 */

import { chatCompletion } from '@/lib/ai/provider';

// Query understanding result structure
export interface QueryUnderstandingResult {
  raw_query: string;
  normalized_query: string;
  instructions: InstructionType[];
  constraints: Constraints;
  targets: RetrievalTargets;
  normalized_entities: NormalizedEntities;
}

// Instruction types - actions the system should perform
export type InstructionType = 
  | 'summarize'
  | 'compare'
  | 'explain'
  | 'critique'
  | 'build_plan'
  | 'extract_facts'
  | 'find_evidence'
  | 'translate'
  | 'generate_questions'
  | 'identify_key_points';

// Document category enum for search filtering
export type DocCategory =
  | 'academic_paper'
  | 'technical_report'
  | 'cv_resume'
  | 'presentation'
  | 'manual'
  | 'email_correspondence'
  | 'educational_material'
  | 'contract_legal'
  | 'personal_finance'
  | 'business_finance'
  | 'blog_post'
  | 'book'
  | 'thesis'
  | 'webpage'
  | 'other';

// Constraint structures
export interface Constraints {
  doc_scope: string[] | null;           // Collection/project filters like "awRAG_docs"
  project_ids: string[] | null;         // UUIDs of specific projects to search
  date_range: {
    from: string | null;                // ISO date string
    to: string | null;                  // ISO date string
  } | null;
  language: string | null;              // Language code (ISO 639-1)
  sources_only: boolean;                // Only return source documents without processing
  broadRetrieval: boolean;              // Whether to use broad retrieval (lower threshold) or topic-specific search
  relevant_doc_categories: DocCategory[] | null;  // Doc categories to include in Stage 1 basket
}

// Retrieval targets for different search strategies
export interface RetrievalTargets {
  semantic_queries: string[];           // Phrases for vector/semantic search
  keyword_terms: string[];              // Terms for keyword/tsvector search
  keyword_query: string | null;         // Websearch-syntax string for websearch_to_tsquery
                                        // (multi-word phrases wrapped in double quotes)
  exact_doc_names: string[];            // Exact document names to retrieve directly
  explicit_doc_reference: string | null; // Explicit doc/author/title reference in
                                         // websearch syntax for Stage 1 shortcut
  hyde_snippet: string | null;          // HyDE hypothetical document excerpt for embedding
}

// Normalized entities with canonical forms
export interface NormalizedEntities {
  products: CanonicalEntity[];
  orgs: CanonicalEntity[];
  people: CanonicalEntity[];
  datasets: CanonicalEntity[];
  concepts: CanonicalEntity[];
}

// Entity with canonical form and aliases
export interface CanonicalEntity {
  canonical: string;                    // Standardized name
  aliases: string[];                    // Known variations/aliases
  type: string;                         // Type classification
}

// Backward compatibility type
export type ParsedQuery = QueryUnderstandingResult;

// Response interface for the query preparation Edge Function
export interface QueryPrepResponse {
  success: boolean;
  phrases: string[];
  phrase_count: number;
  fallback?: boolean;
  parsed?: QueryUnderstandingResult;
}

// LLM prompt for structured query parsing based on the plan
const QUERY_UNDERSTANDING_PROMPT = `You are a query understanding expert for awRAG.io, a RAG-as-a-service platform. Your job is to parse natural language queries into structured components for precise document retrieval and processing.

Parse the user query into these exact components:

1. INSTRUCTIONS: Action verbs that specify what to do with retrieved content
   Examples: summarize, compare, explain, critique, build_plan, extract_facts, find_evidence

2. CONSTRAINTS: Limitations on the search scope
    - doc_scope: Collections like "awRAG_docs", "my_project", etc.
    - project_ids: Specific project UUIDs to limit search
    - date_range: Time constraints (from/to dates in ISO format)
    - language: Preferred language for results
    - sources_only: Boolean flag to return only source documents
    - broadRetrieval: Set true when the user wants all documents within a scope regardless of topic (e.g. "summarize all", "list all", "what's in this collection", "give me everything from project X"). Set false when the user has a specific topic or question to search for.
    - relevant_doc_categories: Array of document categories most relevant to this query. Available categories: academic_paper, technical_report, cv_resume, presentation, manual, email_correspondence, educational_material, contract_legal, personal_finance, business_finance, blog_post, book, thesis, webpage, other. Pick the 1-4 categories that best match what the user is looking for. For scientific/technical queries, typically ["academic_paper", "technical_report", "thesis", "book"] — include thesis and book because theses and textbook chapters are common in scientific corpora. For personnel/biography queries, include "cv_resume". For broad/unspecified queries, set to null (no filtering).

3. RETRIEVAL TARGETS: What to search for using different strategies
   - semantic_queries: Natural language phrases for vector/semantic search
   - If the query covers multiple distinct topics or angles, split into 2 to 3 separate semantic_queries, each targeting one concept
   - keyword_terms: Specific terms for keyword/tsvector search
   - keyword_query: A single string in PostgreSQL websearch_to_tsquery syntax. Wrap every multi-word (compound) phrase in double quotes so it is matched as an ordered phrase; leave genuinely atomic single-word terms unquoted. Join all terms with a single space. Example: if keyword_terms is ["computational fluid dynamics", "pgvector"], then keyword_query is '"computational fluid dynamics" pgvector'. If there are no keyword terms, set keyword_query to null.
   - exact_doc_names: Precise document names to retrieve directly. Populate this array ONLY when the user explicitly names a specific document title, filename, or author (e.g. "the Smith 2024 paper", "my resume.pdf", "documents by Jane Doe"). Leave it empty [] for topical queries that do not reference a specific document.
   - explicit_doc_reference: A single string (or null) containing the explicit document/author/title reference the user named, formatted in websearch_to_tsquery syntax (multi-word names quoted). This is used for a narrow Stage 1 title/author shortcut. Set to null unless exact_doc_names is non-empty OR the user explicitly named a document/author/title. Example: if the user asks "find the paper by Jane Smith about transformers", explicit_doc_reference is '"Jane Smith" transformers'.
   - hyde_snippet: A 2–3 sentence paragraph written as if it were a verbatim excerpt from a real document in the knowledge base that directly and factually answers the user's query. Use authoritative, declarative prose (no "I think", no "Here is", no conversational filler). If the query is a broad or navigational request (broadRetrieval: true, or no real question to answer), set hyde_snippet to null.

4. NORMALIZED ENTITIES: Canonical forms of products, organizations, people, datasets
   - Products: Software, platforms, tools (e.g., "awRAG.io" not "awrag")
   - Orgs: Companies, institutions, organizations
   - People: Researchers, authors, experts
   - Datasets: Named datasets, corpora
   - Concepts: Technical concepts, methodologies

Rules:
1. Always return valid JSON matching the exact schema
2. Extract ONLY what is explicitly mentioned in the query
3. Normalize entity names to canonical forms when possible
4. Keep semantic_queries as natural language phrases
5. Keep keyword_terms as compound phrases that capture multi-word concepts. For example, use "computational fluid dynamics" NOT "computational", "fluid", "dynamics". Only use single-word terms for genuinely atomic concepts. Always prefer the most specific compound phrase.
6. Build keyword_query from keyword_terms by wrapping each multi-word term in double quotes and joining with single spaces. Single-word terms stay unquoted. keyword_query must be valid PostgreSQL websearch_to_tsquery syntax. Example: keyword_terms ["neural plasticity", "neuroscience"] → keyword_query '"neural plasticity" neuroscience'.
7. Keep exact_doc_names as precise document identifiers. Only populate when the user explicitly names a document/author/title — never for topical queries.
8. Set explicit_doc_reference to null unless the user explicitly references a document, author, or title. When set, it feeds a narrow Stage 1 title/author shortcut — it must NOT be used as a general keyword fallback.
9. Preserve all original query information in normalized_query field
10. If the query contains multiple separate subjects or questions — even in the same sentence — split semantic_queries into one phrase per subject. Single-subject queries always get exactly one semantic_query.
11. hyde_snippet must read like a document excerpt, not a chatbot answer. Start with a factual statement, not "This document discusses".

Examples:

Input: "Explain how RAGBox handles PDF chunking. Also what are the pricing plans?"
Output: {
  "raw_query": "Explain how RAGBox handles PDF chunking. Also what are the pricing plans?",
  "normalized_query": "Explain how RAGBox handles PDF chunking. Also what are the pricing plans?",
  "instructions": ["explain", "extract_facts"],
  "constraints": {
    "doc_scope": null,
    "project_ids": null,
    "date_range": null,
    "language": null,
    "sources_only": false,
    "broadRetrieval": false,
    "relevant_doc_categories": ["technical_report", "manual"]
  },
  "targets": {
    "semantic_queries": [
      "PDF chunking and document processing pipeline in RAGBox",
      "RAGBox pricing plans and subscription tiers"
    ],
    "hyde_snippet": "RAGBox processes uploaded PDFs through a multi-stage pipeline: documents are first parsed into raw text using PyMuPDF4LLM, then split into overlapping chunks of configurable token size, and finally embedded using a sentence-transformer model before being stored in pgvector. Pricing is structured across three tiers — Starter, Pro, and Enterprise — each with different document limits and API call quotas.",
    "keyword_terms": ["PDF chunking", "pricing plans", "RAGBox"],
    "keyword_query": "\"PDF chunking\" \"pricing plans\" RAGBox",
    "exact_doc_names": [],
    "explicit_doc_reference": null
  },
  "normalized_entities": {
    "products": [{"canonical": "RAGBox", "aliases": ["ragbox"], "type": "platform"}],
    "orgs": [],
    "people": [],
    "datasets": [],
    "concepts": [
      {"canonical": "PDF chunking", "aliases": ["document chunking", "text splitting"], "type": "technical concept"},
      {"canonical": "pricing plans", "aliases": ["subscription", "tiers"], "type": "business concept"}
    ]
  }
}

Input: "Summarize the value proposition of awRAG.io only from awRAG docs and compare it briefly to SciSpace."
Output: {
  "raw_query": "Summarize the value proposition of awRAG.io only from awRAG docs and compare it briefly to SciSpace.",
  "normalized_query": "Summarize the value proposition of awRAG.io only from awRAG docs and compare it briefly to SciSpace.",
  "instructions": ["summarize", "compare"],
  "constraints": {
    "doc_scope": ["awRAG_docs"],
    "project_ids": null,
    "date_range": null,
    "language": null,
    "sources_only": false,
    "broadRetrieval": false,
    "relevant_doc_categories": ["academic_paper", "technical_report", "thesis", "book"]
  },
  "targets": {
    "semantic_queries": ["value proposition of awRAG.io compared to SciSpace"],
    "hyde_snippet": "awRAG.io provides a retrieval-augmented generation platform designed for teams who need to query private document collections at scale. Unlike SciSpace, which focuses on public academic literature, awRAG.io is optimized for private, multi-tenant document vaults with enterprise-grade access controls and a no-code integration layer.",
    "keyword_terms": ["awRAG.io", "SciSpace", "value proposition"],
    "keyword_query": "awRAG.io SciSpace \"value proposition\"",
    "exact_doc_names": [],
    "explicit_doc_reference": null
  },
  "normalized_entities": {
    "products": [{"canonical": "awRAG.io", "aliases": ["awrag"], "type": "platform"}],
    "orgs": [{"canonical": "SciSpace", "aliases": [], "type": "company"}],
    "people": [],
    "datasets": [],
    "concepts": [{"canonical": "value proposition", "aliases": [], "type": "business concept"}]
  }
}

Input: "Show me documents about neural plasticity from my neuroscience project dated January 2026 in English"
Output: {
  "raw_query": "Show me documents about neural plasticity from my neuroscience project dated January 2026 in English",
  "normalized_query": "Show me documents about neural plasticity from my neuroscience project dated January 2026 in English",
  "instructions": [],
  "constraints": {
    "doc_scope": ["neuroscience_project"],
    "project_ids": null,
    "date_range": {"from": "2026-01-01", "to": "2026-01-31"},
    "language": "en",
    "sources_only": true,
    "broadRetrieval": false,
    "relevant_doc_categories": ["academic_paper", "thesis", "book"]
  },
  "targets": {
    "semantic_queries": ["neural plasticity"],
    "hyde_snippet": "Neural plasticity refers to the brain's ability to reorganize its synaptic connections in response to learning, injury, or environmental stimuli. Research from January 2026 highlights that sustained cognitive training can induce measurable structural changes in the prefrontal cortex within weeks.",
    "keyword_terms": ["neural plasticity", "neuroscience"],
    "keyword_query": "\"neural plasticity\" neuroscience",
    "exact_doc_names": [],
    "explicit_doc_reference": null
  },
  "normalized_entities": {
    "products": [],
    "orgs": [],
    "people": [],
    "datasets": [],
    "concepts": [{"canonical": "neural plasticity", "aliases": ["brain plasticity"], "type": "scientific concept"}]
  }
}

Input: "Summarize all documents in my neuroscience project"
Output: {
  "raw_query": "Summarize all documents in my neuroscience project",
  "normalized_query": "Summarize all documents in my neuroscience project",
  "instructions": ["summarize"],
  "constraints": {
    "doc_scope": ["neuroscience_project"],
    "project_ids": null,
    "date_range": null,
    "language": null,
    "sources_only": false,
    "broadRetrieval": true,
    "relevant_doc_categories": null
  },
  "targets": {
    "semantic_queries": ["neuroscience documents"],
    "hyde_snippet": null,
    "keyword_terms": ["neuroscience"],
    "keyword_query": "neuroscience",
    "exact_doc_names": [],
    "explicit_doc_reference": null
  },
  "normalized_entities": {
    "products": [],
    "orgs": [],
    "people": [],
    "datasets": [],
    "concepts": [{"canonical": "neuroscience", "aliases": [], "type": "scientific field"}]
  }
}

Input: "Find the paper by Jane Smith about transformer pruning"
Output: {
  "raw_query": "Find the paper by Jane Smith about transformer pruning",
  "normalized_query": "Find the paper by Jane Smith about transformer pruning",
  "instructions": ["find_evidence"],
  "constraints": {
    "doc_scope": null,
    "project_ids": null,
    "date_range": null,
    "language": null,
    "sources_only": true,
    "broadRetrieval": false,
    "relevant_doc_categories": ["academic_paper"]
  },
  "targets": {
    "semantic_queries": ["transformer pruning techniques in neural networks"],
    "hyde_snippet": "Transformer pruning reduces model size by removing less important attention heads or weights. Jane Smith's work on structured pruning demonstrates that 40% of attention heads can be removed with minimal accuracy loss on benchmark tasks.",
    "keyword_terms": ["transformer pruning", "Jane Smith"],
    "keyword_query": "\"transformer pruning\" \"Jane Smith\"",
    "exact_doc_names": ["Jane Smith transformer pruning"],
    "explicit_doc_reference": "\"Jane Smith\" \"transformer pruning\""
  },
  "normalized_entities": {
    "products": [],
    "orgs": [],
    "people": [{"canonical": "Jane Smith", "aliases": [], "type": "researcher"}],
    "datasets": [],
    "concepts": [{"canonical": "transformer pruning", "aliases": ["model pruning"], "type": "technical concept"}]
  }
}

Return ONLY valid JSON with this exact structure. No other text.`;

// Budget for the query-understanding call. Reasoning is switched off
// (reasoning_effort: 'none'), so no tokens are consumed by thinking; the JSON
// itself needs 440-650 tokens against the full brain schema. 4000 is a pure
// safety ceiling (max_tokens is a cap, not a target), so a long or unexpected
// answer cannot be truncated.
const INITIAL_MAX_TOKENS = 4000;
// The single retry gets double the initial budget, hard-capped at 8000.
const MAX_RETRY_TOKENS = 8000;

function cleanJsonResponse(text: string): string {
  let cleaned = text.trim();

  if (cleaned.startsWith('```json')) {
    cleaned = cleaned.replace(/```json\s*/g, '');
  }
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/```\s*/g, '');
  }
  if (cleaned.endsWith('```')) {
    cleaned = cleaned.replace(/\s*```$/g, '');
  }

  return cleaned.trim();
}

/**
 * Repairs JSON containing unescaped double quotes inside string values.
 * LLM often emits:   "keyword_query": "awRAG.io Funktionsweise "Probleme loesen" Nutzer"
 * Which becomes:      "keyword_query": "awRAG.io Funktionsweise \"Probleme loesen\" Nutzer"
 *
 * Strategy: one pass state machine over the whole text (works for pretty-printed
 * and single-line JSON alike). While inside a string, a quote is the real closer
 * only if the next non-whitespace character is structural (`,` `}` `]` `:` or end
 * of input); any other quote is a bare quote and gets escaped. Backslash runs are
 * tracked so an already-escaped \" is never double-escaped.
 */
function repairUnescapedQuotes(jsonText: string): string {
  let out = '';
  let inString = false;
  let escaped = false;

  for (let i = 0; i < jsonText.length; i++) {
    const ch = jsonText[i];

    if (!inString) {
      out += ch;
      if (ch === '"') {
        inString = true;
        escaped = false;
      }
      continue;
    }

    if (escaped) {
      // Previous char was a backslash, so this char is already escaped.
      out += ch;
      escaped = false;
      continue;
    }

    if (ch === '\\') {
      out += ch;
      escaped = true;
      continue;
    }

    if (ch === '"') {
      let j = i + 1;
      while (j < jsonText.length && /\s/.test(jsonText[j])) j++;
      const next = j < jsonText.length ? jsonText[j] : '';
      const isCloser =
        next === '' || next === ',' || next === '}' || next === ']' || next === ':';

      if (isCloser) {
        out += ch;
        inString = false;
      } else {
        out += '\\"';
      }
      continue;
    }

    out += ch;
  }

  return out;
}

/**
 * Parses a completion as JSON, falling back to repairUnescapedQuotes for the
 * common "bare quotes inside a string value" failure mode.
 */
function tryParseJson(text: string): { ok: true; value: any } | { ok: false; error: string } {
  const cleaned = cleanJsonResponse(text);
  console.log('🧹 Cleaned response:', cleaned);

  try {
    return { ok: true, value: JSON.parse(cleaned) };
  } catch {
    const repaired = repairUnescapedQuotes(cleaned);
    try {
      const value = JSON.parse(repaired);
      console.log('✅ JSON repaired successfully');
      return { ok: true, value };
    } catch (repairError) {
      return { ok: false, error: (repairError as Error).message };
    }
  }
}

/**
 * Builds the system prompt, injecting the authoritative list of project
 * folder names when available so the LLM can scope doc_scope to real folders
 * only (loose match: case-insensitive, singular/plural, abbreviation).
 * With an empty list we keep the original prompt unchanged (no behavior change).
 */
function buildSystemPrompt(projectFolderNames: string[] = []): string {
  if (!projectFolderNames || projectFolderNames.length === 0) {
    return QUERY_UNDERSTANDING_PROMPT;
  }

  const namesBlock = projectFolderNames.map(n => `"${n}"`).join(', ');

  const injection = `

PROJECT FOLDER SCOPING (authoritative list — strict):

AVAILABLE PROJECT FOLDERS in this user's vault: [${namesBlock}]

When deciding constraints.doc_scope:
- Treat the AVAILABLE PROJECT FOLDERS list as authoritative. The user may only scope to folders in this list.
- Match loosely: case-insensitive, singular vs plural, abbreviation, or close spelling are all valid. Example: user typing "cvs" or "CVs" matches a folder named "CV"; user typing "resumes" matches a folder named "Resume" or "Resume Bank".
- If the query references or implies narrowing to one (or more) of these folders — even without explicit phrases like "in my X project" — and you can match it loosely to a folder in the list, set constraints.doc_scope to the EXACT folder name string(s) from the list above (use the exact spelling/casing as it appears in the list).
- Do NOT invent folder names that are not in the supplied list.
- If the query does not reference any folder from the list, OR no folder from the list is a plausible match, set constraints.doc_scope to null. A null doc_scope means "search across all of the user's folders" — this is the correct fall-through when narrowing is implied but no folder name matches.
- If the query implies no narrowing to a folder at all (e.g. a general topic question), also set constraints.doc_scope to null.
- Never set constraints.doc_scope to a value that is not present in the AVAILABLE PROJECT FOLDERS list above.

Additional example (illustrates singular/plural loose match):

Input: "Which of my CVs or resumes are the best fitting for an AI strategist role?"
Available folders: ["CV", "Resume Bank", "awRAG docs"]
Output: {
  "raw_query": "Which of my CVs or resumes are the best fitting for an AI strategist role?",
  "normalized_query": "Which of my CVs or resumes are the best fitting for an AI strategist role?",
  "instructions": ["compare", "find_evidence"],
    "constraints": {
    "doc_scope": ["CV", "Resume Bank"],
    "project_ids": null,
    "date_range": null,
    "language": null,
    "sources_only": true,
    "broadRetrieval": false,
    "relevant_doc_categories": ["cv_resume"]
  },
  "targets": {
    "semantic_queries": ["CV and resume matching for AI strategist role", "AI strategist role key qualifications"],
    "hyde_snippet": "An AI strategist role requires a blend of product strategy, machine learning literacy, and stakeholder communication. Strong candidate resumes highlight cross-functional AI program leadership, model selection rationale, and measurable business impact from deployed AI systems.",
    "keyword_terms": ["AI strategist", "resume", "CV"],
    "keyword_query": "\"AI strategist\" resume CV",
    "exact_doc_names": [],
    "explicit_doc_reference": null
  },
  "normalized_entities": {
    "products": [],
    "orgs": [],
    "people": [],
    "datasets": [],
    "concepts": [{"canonical": "AI strategist", "aliases": ["AI strategy"], "type": "role"}]
  }
}

Additional example (folder referenced loosely, falls back to null because no folder in the list matches):

Input: "Find me research on transformer pruning"
Available folders: ["Recipes", "Travel Blog"]
Output: {
    "constraints": {
    "doc_scope": null,
    "project_ids": null,
    "date_range": null,
    "language": null,
    "sources_only": false,
    "broadRetrieval": false,
    "relevant_doc_categories": ["academic_paper"]
  }
}
The query implies a topic, not a folder. None of [Recipes, Travel Blog] is a plausible folder match → doc_scope is null.

Return ONLY valid JSON with this exact structure. No other text.`;

  return QUERY_UNDERSTANDING_PROMPT + injection;
}


/**
 * Ein Completion-Aufruf gegen den Provider. Gleiche Semantik wie
 * `callAiCompletion` in der Edge Function: 60 s Timeout, `reasoning_effort:
 * 'none'`, optional JSON-Mode; `finish_reason` wird nach oben gereicht, damit
 * ein abgeschnittener (`length`) oder leerer Completion erkannt wird.
 */
async function callAiCompletion(
  systemPrompt: string,
  query: string,
  label: string,
  maxTokens: number,
  forceJsonMode: boolean
): Promise<{ text: string; finishReason: string | null }> {
  const result = await chatCompletion({
    systemPrompt,
    userMessage: query,
    maxTokens,
    temperature: 0.0,
    reasoningEffort: 'none',
    jsonMode: forceJsonMode,
    timeoutMs: 60000, // 60 s: wie in der Edge Function
    label,
  });

  if (result.text) {
    console.log('📄 AI response text:', result.text);
  }

  return { text: result.text, finishReason: result.finishReason };
}

async function parseQueryWithLLM(query: string, projectFolderNames: string[] = []): Promise<any> {
  try {
    const modelId = process.env.AI_MODEL_ID;
    const provider = process.env.AI_PROVIDER || 'anthropic';

    console.log('🤖 Calling AI service for query understanding', {
      query_preview: query.substring(0, 100),
      query_length: query.length,
      model: modelId,
      provider,
      project_folder_names_count: projectFolderNames.length
    });

    const systemPrompt = buildSystemPrompt(projectFolderNames);

    // 1) Initial attempt with the normal (non-JSON-mode) payload.
    const initial = await callAiCompletion(
      systemPrompt, query, 'initial', INITIAL_MAX_TOKENS, false
    );

    // A retry is needed whenever the completion is unusable: truncated by the
    // token budget (finish_reason 'length'), empty, or not parseable as JSON.
    let parsedResponse;
    let retryReason: 'length' | 'empty' | 'parse' | null = null;

    if (!initial.text) {
      retryReason = 'empty';
    } else if (initial.finishReason === 'length') {
      retryReason = 'length';
    } else {
      const initialParse = tryParseJson(initial.text);
      if (initialParse.ok) {
        parsedResponse = initialParse.value;
      } else {
        console.warn('⚠️ Initial JSON parse failed (parse + repair):', initialParse.error);
        retryReason = 'parse';
      }
    }

    // 2) Single retry with response_format json_object and a larger budget.
    if (retryReason) {
      const retryMaxTokens = Math.min(INITIAL_MAX_TOKENS * 2, MAX_RETRY_TOKENS);

      console.warn('⚠️ Retrying query understanding with response_format json_object', {
        retry_reason: retryReason,
        retry_max_tokens: retryMaxTokens
      });

      const retry = await callAiCompletion(
        systemPrompt, query, 'json_mode_retry', retryMaxTokens, true
      );

      if (!retry.text) {
        throw new Error('Failed to parse AI response as JSON: empty JSON-mode retry');
      }

      if (retry.finishReason === 'length') {
        console.error('❌ JSON-mode retry truncated again (finish_reason=length)', {
          retry_max_tokens: retryMaxTokens
        });
      }

      const retryParse = tryParseJson(retry.text);
      if (!retryParse.ok) {
        console.error('❌ JSON-mode retry also failed to parse:', retryParse.error);
        throw new Error('Failed to parse AI response as JSON');
      }

      parsedResponse = retryParse.value;
      console.log('✅ JSON parse succeeded on JSON-mode retry');
    }

    // Validate required fields
    if (!parsedResponse.raw_query || !parsedResponse.normalized_query) {
      throw new Error('AI response missing required fields');
    }

    console.log('✅ Successfully parsed query:', {
      instructions: parsedResponse.instructions,
      constraints: parsedResponse.constraints,
      targets: parsedResponse.targets
    });

    return parsedResponse;

  } catch (error: any) {
    console.error('❌ Query understanding failed:', error.message);
    throw error;
  }
}

/**
 * Parst eine Query zu strukturiertem Query-Verständnis.
 *
 * @param raw_query Roh-Query des Nutzers
 * @param projectFolderNames Autoritative Liste der Projekt-/Ordner-Namen des
 *   Nutzers, damit `constraints.doc_scope` nur auf echte Ordner zeigt
 *   (case-insensitive, Singular/Plural, Abkürzungen). Leer = Altverhalten.
 * @returns dieselbe Struktur, die früher `parsed` aus der Edge Function war
 */
export async function understandQuery(
  raw_query: string,
  projectFolderNames: string[] = []
): Promise<QueryUnderstandingResult> {
  if (!raw_query || typeof raw_query !== 'string' || raw_query.trim().length === 0) {
    throw new Error('Query must be a non-empty string');
  }

  const names = Array.isArray(projectFolderNames)
    ? projectFolderNames.filter((n): n is string => typeof n === 'string' && n.trim().length > 0)
    : [];

  return parseQueryWithLLM(raw_query, names);
}

/**
 * Dieselbe Auswertung wie der HTTP-Vertrag der alten Edge Function
 * (`{ success, phrases, phrase_count, parsed }`), inklusive der
 * Rückfallreihenfolge `semantic_queries -> normalized_query -> query`.
 * Bleibt als Form erhalten, damit ein späterer Vergleich gegen den alten
 * Function-Body ohne Nachbau möglich ist; die Routen brauchen nur `understandQuery`.
 */
export async function understandQueryResponse(
  raw_query: string,
  projectFolderNames: string[] = []
): Promise<QueryPrepResponse> {
  const parsed = await understandQuery(raw_query, projectFolderNames);

  let phrases: string[];
  if (parsed.targets?.semantic_queries && parsed.targets.semantic_queries.length > 0) {
    phrases = parsed.targets.semantic_queries;
  } else if (parsed.normalized_query) {
    phrases = [parsed.normalized_query];
  } else {
    phrases = [raw_query];
  }

  return {
    success: true,
    phrases,
    phrase_count: phrases.length,
    parsed,
  };
}
