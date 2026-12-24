-- ============================================================================
-- Harden websearch_to_tsquery construction against malformed input
-- ============================================================================
-- Date: 2026-07-03
-- Task: #594 follow-up hardening pass (no retrieval redesign).
--
-- Problem:
--   Task #594 replaced the old keyword_phrases pipeline with a single
--   websearch_to_tsquery('simple', keyword_query) call. websearch_to_tsquery
--   raises a syntax error on malformed websearch syntax (e.g. an unmatched
--   double quote from the query brain or from buildKeywordQuery). That error
--   would propagate out of the RPC and crash the search request instead of
--   degrading gracefully. The same applies to the explicit_doc_reference
--   shortcut in hybrid_document_search.
--
-- Solution:
--   1. Wrap each websearch_to_tsquery('simple', ...) construction in a
--      PL/pgSQL BEGIN ... EXCEPTION WHEN others THEN block. On ANY parse
--      error, fall back to plainto_tsquery('simple', <same input>), which
--      never throws — it tokenizes plain text without special syntax.
--   2. Replace the ''::tsquery "disabled" sentinel with NULL. The existing
--      WHERE guards (kw_query <> ''::tsquery / ref_query <> ''::tsquery)
--      become IS NOT NULL checks. NULL is the cleaner disabled sentinel:
--      ts_rank(tsv, NULL) and tsv @@ NULL both evaluate to NULL (false in
--      WHERE), so a NULL kw_query short-circuits the keyword leg exactly as
--      before, and a NULL ref_query disables the explicit-reference leg.
--
-- What is NOT changed:
--   - Function signatures (same params, same names, same DEFAULTs) — so
--     CREATE OR REPLACE is used (no DROP required).
--   - RRF fusion, vector leg, date-range logic, project filters,
--     match_count limits, document_ids_filter, GREATEST(title/author)
--     score fix, return column set.
--   - Stage 1 hybrid_document_search semantics (vector-only + optional
--     explicit_reference union). Only the tsquery construction is hardened.
--
-- Verification target:
--   SELECT public.hybrid_search(
--     'test', <embedding>, <user_id>, 0.5, 20, 10, NULL, NULL, NULL,
--     '"unmatched quote'
--   );
--   -- Must return rows (vector leg) WITHOUT raising, falling back to
--   -- plainto_tsquery for the keyword leg.
-- ============================================================================

-- ============================================================================
-- hybrid_search — harden kw_query construction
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
  )
  SELECT DISTINCT ON (f.id)
    f.id as chunk_id,
    f.document_id,
    f.content,
    f.chunk_index,
    f.sim_score as similarity,
    f.kw_score as keyword_rank,
    f.rrf as rrf_score,
    f.source_type as search_type,
    f.original_name as document_name,
    f.filename,
    f.created_at,
    f.project_id,
    f.proj_name as project_name
  FROM fused f
  ORDER BY f.id, f.rrf DESC;
END;
$function$;

COMMENT ON FUNCTION public.hybrid_search(
  text, vector, uuid, double precision, integer, integer, uuid[], jsonb, uuid[], text
) IS 'Chunk-level hybrid (vector + keyword) search with RRF fusion. Keyword leg uses websearch_to_tsquery(''simple'', keyword_query) with fallback to query_text; BOTH wrapped in BEGIN...EXCEPTION that degrades to plainto_tsquery(''simple'', ...) on malformed websearch syntax so the RPC never raises a syntax error. Disabled (NULL) sentinel when both inputs are empty. Scores from GREATEST(ts_rank(content_tsv), ts_rank(title_author_tsv)) so title/author-only matches are not zero-scored. Parameters: query_text (raw fallback), query_embedding, user_id_param, similarity_threshold, keyword_limit, match_count, project_ids_param, date_range_param, document_ids_filter, keyword_query (websearch-syntax string from query brain).';


-- ============================================================================
-- hybrid_document_search — harden ref_query construction (Stage 1)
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
  )
  SELECT DISTINCT ON (c.id)
    c.id as document_id,
    c.original_name as document_name,
    c.document_summary,
    c.sim_score as similarity,
    0.0::double precision as keyword_rank,
    c.sim_score as rrf_score,
    c.source_type as search_type,
    c.project_id
  FROM combined c
  ORDER BY c.id, c.sim_score DESC;
END;
$function$;

COMMENT ON FUNCTION public.hybrid_document_search(
  vector, uuid, double precision, integer, uuid[], jsonb, text
) IS 'Stage 1 document-level basket retrieval. Vector-similarity-only against summary_embedding (keyword search removed — summaries are paraphrases, not reliable for exact-term matching). Optional explicit_doc_reference (websearch-syntax string) triggers a narrow title/author shortcut via title_author_tsv, unioning matching docs with search_type=''explicit_reference''. websearch_to_tsquery is wrapped in BEGIN...EXCEPTION that degrades to plainto_tsquery(''simple'', ...) on malformed websearch syntax so the RPC never raises a syntax error. NULL sentinel disables the explicit-reference leg when explicit_doc_reference is NULL/empty. Off by default. Parameters: query_embedding, user_id_param, similarity_threshold, match_count, project_ids_param, date_range_param, explicit_doc_reference.';
