-- ============================================================================
-- Fix: final fused top-K ordering in public.hybrid_search (and Stage 1)
-- ============================================================================
-- Date: 2026-07-03
-- Task: Fix final fused top-K ordering in public.hybrid_search; apply the
--       same top-K concept to public.hybrid_document_search (Stage 1).
--
-- Bug (hybrid_search):
--   The final selection after the `fused` CTE was:
--     SELECT DISTINCT ON (f.id) ... FROM fused f ORDER BY f.id, f.rrf DESC;
--   Two problems:
--     1. The outer ORDER BY leads with `f.id`, so the global output is
--        grouped/sorted by chunk UUID, NOT by fused score. A keyword-only
--        chunk with the highest RRF could be buried below a vector-only
--        chunk with a lower RRF purely because of UUID ordering.
--     2. There is no LIMIT after dedup/fusion, so callers can receive more
--        rows than `match_count` (vector leg alone already returns up to
--        match_count, and the keyword-leg UNION ALL adds keyword-only rows).
--
-- Bug (hybrid_document_search):
--   Same shape on Stage 1: the final selection after `combined` leads the
--   outer ORDER BY with `c.id` and has no LIMIT, so the document basket is
--   ordered by document UUID rather than similarity and is not capped to
--   match_count after the vector/explicit-reference union.
--
-- Fix (both functions):
--   Split the final selection into two stages:
--     1. A `deduped` CTE that keeps DISTINCT ON (id) ORDER BY id, <score> DESC
--        — exactly the existing dedupe behavior (best row per chunk/document).
--     2. An outer SELECT that re-orders the deduped set GLOBALLY by fused
--        score (rrf for hybrid_search, sim_score for Stage 1) and finally
--        applies LIMIT match_count.
--
-- What is NOT changed:
--   - Function signatures (same params, same names, same DEFAULTs) -> CREATE
--     OR REPLACE is used (no DROP required).
--   - RETURN column set (names + types). The outer SELECT still emits the
--     exact alias names the app (src/app/api/search/route.ts,
--     src/app/api/v1/search/route.ts) and the extension consume:
--       hybrid_search:         chunk_id, document_id, content, chunk_index,
--                               similarity, keyword_rank, rrf_score,
--                               search_type, document_name, filename,
--                               created_at, project_id, project_name.
--       hybrid_document_search: document_id, document_name, document_summary,
--                               similarity, keyword_rank, rrf_score,
--                               search_type, project_id.
--   - vector leg, keyword leg, websearch_to_tsquery / BEGIN...EXCEPTION
--     fallback to plainto_tsquery, date filter, project_ids_param filter,
--     document_ids_filter, GREATEST(content_tsv, title_author_tsv) scoring,
--     RRF formula, k_const, title/author expansion, explicit_doc_reference
--     shortcut in Stage 1.
--
-- Verification (hybrid_search):
--   Run a query that returns BOTH vector-only and keyword-only candidates.
--   After the fix the result set must satisfy:
--     - count(*) <= match_count
--     - rows are globally ordered by rrf_score DESC (with tie-breakers
--       similarity DESC, keyword_rank DESC, chunk_index ASC)
--     - the highest-rrf keyword/hybrid result is no longer buried by
--       chunk_id ordering.
-- Verification (hybrid_document_search):
--   - count(*) <= match_count
--   - rows ordered globally by similarity DESC, then document_id ASC.
-- ============================================================================


-- ============================================================================
-- public.hybrid_search — fix final post-fusion top-K
-- ============================================================================
-- Only the final selection block (after the `fused` CTE) changes: the bare
--   SELECT DISTINCT ON (f.id) ... ORDER BY f.id, f.rrf DESC;
-- is replaced by a `deduped` CTE + globally ordered, LIMIT-capped outer
-- SELECT. Everything above the `fused` CTE is byte-for-byte identical to the
-- live pg_get_functiondef snapshot captured in
-- 20260703_backup_hybrid_search_before_final_topk.sql.
-- ============================================================================
CREATE OR REPLACE FUNCTION public.hybrid_search(
  query_text text,
  query_embedding vector,
  user_id_param uuid,
  similarity_threshold double precision DEFAULT 0.5,
  keyword_limit integer DEFAULT 20,
  match_count integer DEFAULT 10,
  project_ids_param uuid[] DEFAULT NULL::uuid[],
  date_range_param jsonb DEFAULT NULL::jsonb,
  document_ids_filter uuid[] DEFAULT NULL::uuid[],
  keyword_query text DEFAULT NULL
)
RETURNS TABLE(
  chunk_id uuid,
  document_id uuid,
  content text,
  chunk_index integer,
  similarity double precision,
  keyword_rank double precision,
  rrf_score double precision,
  search_type text,
  document_name text,
  filename text,
  created_at timestamp with time zone,
  project_id uuid,
  project_name text
)
LANGUAGE plpgsql
AS $function$
DECLARE
  from_date date;
  to_date   date;
  kw_query  tsquery;
  k_const   double precision := 60.0;
BEGIN
  IF date_range_param IS NOT NULL THEN
    from_date := (date_range_param ->> 'from')::date;
    to_date   := (date_range_param ->> 'to')::date;
  END IF;

  -- Build the keyword tsquery. Prefer the brain's keyword_query (already
  -- in websearch syntax). Fall back to the raw query_text if keyword_query
  -- is NULL/empty. websearch_to_tsquery can raise on malformed syntax
  -- (e.g. unmatched quotes); on ANY exception we degrade to
  -- plainto_tsquery, which never throws. When both inputs are empty the
  -- keyword leg is disabled via a NULL sentinel (IS NOT NULL guards
  -- below short-circuit the keyword CTE to zero rows).
  IF keyword_query IS NOT NULL AND trim(keyword_query) <> '' THEN
    BEGIN
      kw_query := websearch_to_tsquery('simple', keyword_query);
    EXCEPTION WHEN others THEN
      kw_query := plainto_tsquery('simple', keyword_query);
    END;
  ELSIF query_text IS NOT NULL AND trim(query_text) <> '' THEN
    BEGIN
      kw_query := websearch_to_tsquery('simple', query_text);
    EXCEPTION WHEN others THEN
      kw_query := plainto_tsquery('simple', query_text);
    END;
  ELSE
    kw_query := NULL;
  END IF;

  RETURN QUERY
  WITH vector_results AS (
    SELECT
      dc.id,
      dc.document_id,
      dc.content,
      dc.chunk_index,
      (1 - (dc.embedding <=> query_embedding)) as sim_score,
      d.original_name,
      d.filename,
      d.created_at,
      d.project_id,
      p.name as proj_name
    FROM document_chunks dc
    JOIN documents d ON d.id = dc.document_id
    JOIN projects p ON p.id = d.project_id
    WHERE dc.user_id = user_id_param
      AND dc.embedding IS NOT NULL
      AND (1 - (dc.embedding <=> query_embedding)) >= similarity_threshold
      AND (project_ids_param IS NULL OR d.project_id = ANY(project_ids_param))
      AND (document_ids_filter IS NULL OR dc.document_id = ANY(document_ids_filter))
      AND (
        date_range_param IS NULL
        OR (
          from_date IS NOT NULL
          AND to_date IS NOT NULL
          AND (
            CASE
              WHEN (d.metadata->'normalized'->>'year') IS NOT NULL
               AND (d.metadata->'normalized'->>'year') ~ '^\d{4}$'
              THEN (d.metadata->'normalized'->>'year')::int
                     BETWEEN EXTRACT(year FROM from_date)::int
                         AND EXTRACT(year FROM to_date)::int
              WHEN (d.metadata->'raw'->>'year') IS NOT NULL
               AND (d.metadata->'raw'->>'year') ~ '^\d{4}$'
              THEN (d.metadata->'raw'->>'year')::int
                     BETWEEN EXTRACT(year FROM from_date)::int
                         AND EXTRACT(year FROM to_date)::int
              ELSE d.created_at::date BETWEEN from_date AND to_date
            END
          )
        )
      )
    ORDER BY sim_score DESC
    LIMIT match_count
  ),
  vector_ranked AS (
    SELECT
      *,
      ROW_NUMBER() OVER (ORDER BY sim_score DESC)::double precision as v_rank,
      'vector'::text as leg
    FROM vector_results
  ),
  keyword_results AS (
    SELECT
      dc.id,
      dc.document_id,
      dc.content,
      dc.chunk_index,
      -- Score from BOTH content and title/author so that title/author-only
      -- matches are not silently zero-scored and cut before RRF.
      GREATEST(
        ts_rank(dc.content_tsv, kw_query),
        ts_rank(d.title_author_tsv, kw_query)
      )::double precision as kw_score,
      d.original_name,
      d.filename,
      d.created_at,
      d.project_id,
      p.name as proj_name
    FROM document_chunks dc
    JOIN documents d ON d.id = dc.document_id
    JOIN projects p ON p.id = d.project_id
    WHERE dc.user_id = user_id_param
      AND kw_query IS NOT NULL
      AND (dc.content_tsv @@ kw_query OR d.title_author_tsv @@ kw_query)
      AND GREATEST(
            ts_rank(dc.content_tsv, kw_query),
            ts_rank(d.title_author_tsv, kw_query)
          )::double precision >= 0.01
      AND (project_ids_param IS NULL OR d.project_id = ANY(project_ids_param))
      AND (document_ids_filter IS NULL OR dc.document_id = ANY(document_ids_filter))
      AND (
        date_range_param IS NULL
        OR (
          from_date IS NOT NULL
          AND to_date IS NOT NULL
          AND (
            CASE
              WHEN (d.metadata->'normalized'->>'year') IS NOT NULL
               AND (d.metadata->'normalized'->>'year') ~ '^\d{4}$'
              THEN (d.metadata->'normalized'->>'year')::int
                     BETWEEN EXTRACT(year FROM from_date)::int
                         AND EXTRACT(year FROM to_date)::int
              WHEN (d.metadata->'raw'->>'year') IS NOT NULL
               AND (d.metadata->'raw'->>'year') ~ '^\d{4}$'
              THEN (d.metadata->'raw'->>'year')::int
                     BETWEEN EXTRACT(year FROM from_date)::int
                         AND EXTRACT(year FROM to_date)::int
              ELSE d.created_at::date BETWEEN from_date AND to_date
            END
          )
        )
      )
    ORDER BY kw_score DESC
    LIMIT keyword_limit
  ),
  keyword_ranked AS (
    SELECT
      *,
      0.0::double precision as sim_score,
      ROW_NUMBER() OVER (ORDER BY kw_score DESC)::double precision as k_rank,
      'keyword'::text as leg
    FROM keyword_results
  ),
  fused AS (
    SELECT
      v.id,
      v.document_id,
      v.content,
      v.chunk_index,
      v.sim_score,
      COALESCE(k.kw_score, 0.0) as kw_score,
      (1.0 / (k_const + v.v_rank)) +
        COALESCE((1.0 / (k_const + k.k_rank)), 0.0) as rrf,
      CASE
        WHEN k.id IS NOT NULL THEN 'hybrid'
        ELSE 'vector'
      END as source_type,
      v.original_name,
      v.filename,
      v.created_at,
      v.project_id,
      v.proj_name
    FROM vector_ranked v
    LEFT JOIN keyword_ranked k ON v.id = k.id

    UNION ALL

    SELECT
      k.id,
      k.document_id,
      k.content,
      k.chunk_index,
      k.sim_score,
      k.kw_score,
      (1.0 / (k_const + k.k_rank)) +
        COALESCE((1.0 / (k_const + v.v_rank)), 0.0) as rrf,
      CASE
        WHEN v.id IS NOT NULL THEN 'hybrid'
        ELSE 'keyword'
      END as source_type,
      k.original_name,
      k.filename,
      k.created_at,
      k.project_id,
      k.proj_name
    FROM keyword_ranked k
    LEFT JOIN vector_ranked v ON k.id = v.id
    WHERE v.id IS NULL
  ),
  -- Dedupe per chunk_id, keeping the highest-rrf row per chunk (in case the
  -- same chunk surfaces in both the vector leg and the keyword leg of the
  -- UNION ALL above). DISTINCT ON (id) requires the ORDER BY to lead with the
  -- DISTINCT column; rrf DESC is the tie-breaker that selects the best fused
  -- row for that chunk. No global ranking/LIMIT happens here.
  deduped AS (
    SELECT DISTINCT ON (f.id)
      f.id,
      f.document_id,
      f.content,
      f.chunk_index,
      f.sim_score,
      f.kw_score,
      f.rrf,
      f.source_type,
      f.original_name,
      f.filename,
      f.created_at,
      f.project_id,
      f.proj_name
    FROM fused f
    ORDER BY f.id, f.rrf DESC
  )
  -- Global final ranking by FUSED score (not chunk_id), with a hard top-K
  -- cap of match_count. Tie-breakers: similarity DESC, then keyword_rank DESC,
  -- then chunk_index ASC for a deterministic order. Output column aliases are
  -- exactly the names callers expect (RETURNS TABLE signature is unchanged).
  SELECT
    d.id as chunk_id,
    d.document_id,
    d.content,
    d.chunk_index,
    d.sim_score as similarity,
    d.kw_score as keyword_rank,
    d.rrf as rrf_score,
    d.source_type as search_type,
    d.original_name as document_name,
    d.filename,
    d.created_at,
    d.project_id,
    d.proj_name as project_name
  FROM deduped d
  ORDER BY d.rrf DESC, d.sim_score DESC, d.kw_score DESC, d.chunk_index ASC
  LIMIT match_count;
END;
$function$;

COMMENT ON FUNCTION public.hybrid_search(
  text, vector, uuid, double precision, integer, integer, uuid[], jsonb, uuid[], text
) IS 'Chunk-level hybrid (vector + keyword) search with RRF fusion. Keyword leg uses websearch_to_tsquery(''simple'', keyword_query) with fallback to query_text; BOTH wrapped in BEGIN...EXCEPTION that degrades to plainto_tsquery(''simple'', ...) on malformed websearch syntax so the RPC never raises a syntax error. Disabled (NULL) sentinel when both inputs are empty. Scores from GREATEST(ts_rank(content_tsv), ts_rank(title_author_tsv)) so title/author-only matches are not zero-scored. Final stage dedupes per chunk_id (DISTINCT ON (id) keeping highest rrf), then globally orders the deduped set by rrf DESC (tie-breakers: similarity DESC, keyword_rank DESC, chunk_index ASC) and limits to match_count, so callers receive at most match_count chunks globally ranked by fused score. Parameters: query_text (raw fallback), query_embedding, user_id_param, similarity_threshold, keyword_limit, match_count, project_ids_param, date_range_param, document_ids_filter, keyword_query (websearch-syntax string from query brain).';


-- ============================================================================
-- public.hybrid_document_search — fix final post-union top-K (Stage 1)
-- ============================================================================
-- Only the final selection block (after the `combined` CTE) changes: the
--   SELECT DISTINCT ON (c.id) ... ORDER BY c.id, c.sim_score DESC;
-- is replaced by a `deduped` CTE + globally ordered, LIMIT-capped outer
-- SELECT. The vector leg, explicit_ref_results leg, websearch_to_tsquery
-- / BEGIN...EXCEPTION fallback, date filter, and project filter are
-- byte-for-byte identical to the live pg_get_functiondef snapshot.
-- ============================================================================
CREATE OR REPLACE FUNCTION public.hybrid_document_search(
  query_embedding vector,
  user_id_param uuid,
  similarity_threshold double precision DEFAULT 0.3,
  match_count integer DEFAULT 20,
  project_ids_param uuid[] DEFAULT NULL::uuid[],
  date_range_param jsonb DEFAULT NULL::jsonb,
  explicit_doc_reference text DEFAULT NULL
)
RETURNS TABLE(
  document_id uuid,
  document_name text,
  document_summary text,
  similarity double precision,
  keyword_rank double precision,
  rrf_score double precision,
  search_type text,
  project_id uuid
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
AS $function$
DECLARE
  from_date date;
  to_date   date;
  ref_query tsquery;
BEGIN
  IF date_range_param IS NOT NULL THEN
    BEGIN
      from_date := (date_range_param ->> 'from')::date;
      to_date   := (date_range_param ->> 'to')::date;
    EXCEPTION WHEN others THEN
      from_date := NULL;
      to_date   := NULL;
    END;
  END IF;

  -- Build the explicit reference tsquery only when the query brain
  -- explicitly flagged a document/author/title reference. This is OFF by
  -- default — when NULL, Stage 1 is pure vector similarity.
  -- websearch_to_tsquery can raise on malformed syntax (e.g. unmatched
  -- quotes); on ANY exception we degrade to plainto_tsquery, which never
  -- throws. NULL sentinel disables the explicit-reference leg (the
  -- ref_query IS NOT NULL guard below short-circuits explicit_ref_results
  -- to zero rows).
  IF explicit_doc_reference IS NOT NULL AND trim(explicit_doc_reference) <> '' THEN
    BEGIN
      ref_query := websearch_to_tsquery('simple', explicit_doc_reference);
    EXCEPTION WHEN others THEN
      ref_query := plainto_tsquery('simple', explicit_doc_reference);
    END;
  ELSE
    ref_query := NULL;
  END IF;

  RETURN QUERY
  WITH vector_results AS (
    SELECT
      d.id,
      d.original_name,
      d.document_summary,
      (1 - (d.summary_embedding <=> query_embedding)) as sim_score,
      d.project_id
    FROM documents d
    WHERE d.user_id = user_id_param
      AND d.document_summary IS NOT NULL
      AND d.summary_embedding IS NOT NULL
      AND (1 - (d.summary_embedding <=> query_embedding)) >= similarity_threshold
      AND (project_ids_param IS NULL OR d.project_id = ANY(project_ids_param))
      AND (
        date_range_param IS NULL
        OR (
          from_date IS NOT NULL
          AND to_date IS NOT NULL
          AND (
            CASE
              WHEN (d.metadata->'normalized'->>'year') IS NOT NULL
               AND (d.metadata->'normalized'->>'year') ~ '^\d{4}$'
              THEN (d.metadata->'normalized'->>'year')::int
                     BETWEEN EXTRACT(year FROM from_date)::int
                         AND EXTRACT(year FROM to_date)::int
              WHEN (d.metadata->'raw'->>'year') IS NOT NULL
               AND (d.metadata->'raw'->>'year') ~ '^\d{4}$'
              THEN (d.metadata->'raw'->>'year')::int
                     BETWEEN EXTRACT(year FROM from_date)::int
                         AND EXTRACT(year FROM to_date)::int
              ELSE d.created_at::date BETWEEN from_date AND to_date
            END
          )
        )
      )
    ORDER BY sim_score DESC
    LIMIT match_count
  ),

  -- Narrow explicit document/author/title shortcut. Only fires when the
  -- query brain explicitly flagged a reference. Matches against
  -- title_author_tsv (title + author generated column).
  explicit_ref_results AS (
    SELECT
      d.id,
      d.original_name,
      d.document_summary,
      0.0::double precision as sim_score,
      d.project_id
    FROM documents d
    WHERE ref_query IS NOT NULL
      AND d.user_id = user_id_param
      AND d.title_author_tsv @@ ref_query
      AND (project_ids_param IS NULL OR d.project_id = ANY(project_ids_param))
      AND (
        date_range_param IS NULL
        OR (
          from_date IS NOT NULL
          AND to_date IS NOT NULL
          AND (
            CASE
              WHEN (d.metadata->'normalized'->>'year') IS NOT NULL
               AND (d.metadata->'normalized'->>'year') ~ '^\d{4}$'
              THEN (d.metadata->'normalized'->>'year')::int
                     BETWEEN EXTRACT(year FROM from_date)::int
                         AND EXTRACT(year FROM to_date)::int
              WHEN (d.metadata->'raw'->>'year') IS NOT NULL
               AND (d.metadata->'raw'->>'year') ~ '^\d{4}$'
              THEN (d.metadata->'raw'->>'year')::int
                     BETWEEN EXTRACT(year FROM from_date)::int
                         AND EXTRACT(year FROM to_date)::int
              ELSE d.created_at::date BETWEEN from_date AND to_date
            END
          )
        )
      )
    LIMIT match_count
  ),

  -- Union vector results with explicit reference results. Duplicates
  -- (a doc that matches both vector and explicit reference) keep the
  -- vector similarity score and are tagged 'hybrid'. Explicit-reference-
  -- only docs are tagged 'explicit_reference'.
  combined AS (
    SELECT
      v.id,
      v.original_name,
      v.document_summary,
      v.sim_score,
      v.project_id,
      CASE
        WHEN e.id IS NOT NULL THEN 'hybrid'
        ELSE 'vector'
      END as source_type
    FROM vector_results v
    LEFT JOIN explicit_ref_results e ON v.id = e.id

    UNION ALL

    SELECT
      e.id,
      e.original_name,
      e.document_summary,
      e.sim_score,
      e.project_id,
      'explicit_reference'::text as source_type
    FROM explicit_ref_results e
    LEFT JOIN vector_results v ON e.id = v.id
    WHERE v.id IS NULL
  ),
  -- Dedupe per document_id, keeping the best (highest sim_score) row per
  -- document. DISTINCT ON (id) requires ORDER BY to lead with the DISTINCT
  -- column; sim_score DESC is the tie-breaker. No global ranking/LIMIT here.
  deduped AS (
    SELECT DISTINCT ON (c.id)
      c.id,
      c.original_name,
      c.document_summary,
      c.sim_score,
      c.project_id,
      c.source_type
    FROM combined c
    ORDER BY c.id, c.sim_score DESC
  )
  -- Global final ranking for Stage 1: vector-first union + explicit
  -- reference, so order by similarity DESC (then document_id ASC tie-breaker
  -- for determinism) and limit to match_count. keyword_rank is emitted as
  -- the literal 0.0 (Stage 1 does not use keyword scoring). Output column
  -- aliases exactly match the RETURNS TABLE signature callers consume.
  SELECT
    d.id as document_id,
    d.original_name as document_name,
    d.document_summary,
    d.sim_score as similarity,
    0.0::double precision as keyword_rank,
    d.sim_score as rrf_score,
    d.source_type as search_type,
    d.project_id
  FROM deduped d
  ORDER BY d.sim_score DESC, d.id ASC
  LIMIT match_count;
END;
$function$;

COMMENT ON FUNCTION public.hybrid_document_search(
  vector, uuid, double precision, integer, uuid[], jsonb, text
) IS 'Stage 1 document-level basket retrieval. Vector-similarity-only against summary_embedding (keyword search removed — summaries are paraphrases, not reliable for exact-term matching). Optional explicit_doc_reference (websearch-syntax string) triggers a narrow title/author shortcut via title_author_tsv, unioning matching docs with search_type=''explicit_reference''. websearch_to_tsquery is wrapped in BEGIN...EXCEPTION that degrades to plainto_tsquery(''simple'', ...) on malformed websearch syntax so the RPC never raises a syntax error. NULL sentinel disables the explicit-reference leg when explicit_doc_reference is NULL/empty. Off by default. Final stage dedupes per document_id (DISTINCT ON (id) keeping highest sim_score), then globally orders by similarity DESC (tie-breaker: document_id ASC) and caps to match_count, so callers receive at most match_count documents globally ranked by similarity. Parameters: query_embedding, user_id_param, similarity_threshold, match_count, project_ids_param, date_range_param, explicit_doc_reference.';
