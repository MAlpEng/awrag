-- ============================================================================
-- Simplify keyword-search leg of hybrid_search and hybrid_document_search
-- ============================================================================
-- Date: 2026-07-03
-- Task: Replace the fragile phrase-matching pipeline (regexp_replace →
--   phraseto_tsquery → text cast → string_agg → tsquery cast) with a single
--   websearch_to_tsquery('simple', keyword_query) call. Remove keyword search
--   from Stage 1 (hybrid_document_search) and replace it with a narrow
--   explicit_document_reference title/author shortcut.
--
-- Changes:
--   1. hybrid_search: signature change keyword_phrases text[] → keyword_query text
--      - Single websearch_to_tsquery('simple', ...) for both filter and rank
--      - Removes regexp_replace punctuation stripping (websearch_to_tsquery handles it)
--      - Keeps dual content_tsv OR title_author_tsv matching
--      - Scores with GREATEST(ts_rank(content), ts_rank(title_author)) so
--        title/author-only matches are not silently zero-scored
--      - RRF fusion, vector leg, date range, project filter, document_ids_filter unchanged
--
--   2. hybrid_document_search: Stage 1 becomes vector-similarity-only
--      - Removes entire keyword leg + RRF fusion
--      - Removes keyword_phrases, keyword_limit, query_text params
--      - Adds explicit_doc_reference text param for narrow title/author shortcut
--      - When explicit_doc_reference is provided, unions docs matching
--        title_author_tsv into the result set with search_type='explicit_reference'
--      - Off by default — if explicit_doc_reference is NULL, Stage 1 is pure vector
--
-- tsvector config alignment (verified live 2026-07-03):
--   document_chunks.content_tsv   → 'simple' (trigger)
--   documents.title_author_tsv    → 'simple' (generated column)
--   documents.document_summary_tsv→ 'simple' (generated column)
--   All query-side calls use websearch_to_tsquery('simple', ...) — ALIGNED
--
-- Overload check (verified live 2026-07-03):
--   hybrid_search           — 1 signature (oid=407292)
--   hybrid_document_search  — 1 signature (oid=407295)
--   No signature collisions to handle. Old signatures are dropped explicitly
--   below because CREATE OR REPLACE cannot change a function's argument
--   types — it would create an overload instead of replacing.
-- ============================================================================

-- Drop old signatures explicitly (verified single overload each — no other
-- callers depend on the old text[] keyword_phrases param).
DROP FUNCTION IF EXISTS public.hybrid_search(
  text, vector, uuid, double precision, integer, integer, uuid[], jsonb, uuid[], text[]
);
DROP FUNCTION IF EXISTS public.hybrid_document_search(
  text, vector, uuid, double precision, integer, integer, uuid[], jsonb, text[]
);


-- ============================================================================
-- hybrid_search — simplified keyword leg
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

  -- Single websearch_to_tsquery construction.
  -- Prefer the keyword_query string from the query brain (already in
  -- websearch syntax with multi-word phrases quoted). Fall back to the raw
  -- query_text if keyword_query is NULL or empty — still simpler and more
  -- correct than the old OR-of-words replace() logic.
  IF keyword_query IS NOT NULL AND trim(keyword_query) <> '' THEN
    kw_query := websearch_to_tsquery('simple', keyword_query);
  ELSIF query_text IS NOT NULL AND trim(query_text) <> '' THEN
    kw_query := websearch_to_tsquery('simple', query_text);
  ELSE
    kw_query := ''::tsquery;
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
      AND kw_query <> ''::tsquery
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
) IS 'Chunk-level hybrid (vector + keyword) search with RRF fusion. Keyword leg uses websearch_to_tsquery(''simple'', keyword_query) with fallback to query_text. Scores from GREATEST(ts_rank(content_tsv), ts_rank(title_author_tsv)) so title/author-only matches are not zero-scored. Parameters: query_text (raw fallback), query_embedding, user_id_param, similarity_threshold, keyword_limit, match_count, project_ids_param, date_range_param, document_ids_filter, keyword_query (websearch-syntax string from query brain).';


-- ============================================================================
-- hybrid_document_search — Stage 1 vector-only + explicit reference shortcut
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
  IF explicit_doc_reference IS NOT NULL AND trim(explicit_doc_reference) <> '' THEN
    ref_query := websearch_to_tsquery('simple', explicit_doc_reference);
  ELSE
    ref_query := ''::tsquery;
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
    WHERE ref_query <> ''::tsquery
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
) IS 'Stage 1 document-level basket retrieval. Vector-similarity-only against summary_embedding (keyword search removed — summaries are paraphrases, not reliable for exact-term matching). Optional explicit_doc_reference (websearch-syntax string) triggers a narrow title/author shortcut via title_author_tsv, unioning matching docs with search_type=''explicit_reference''. Off by default when explicit_doc_reference is NULL. Parameters: query_embedding, user_id_param, similarity_threshold, match_count, project_ids_param, date_range_param, explicit_doc_reference.';
