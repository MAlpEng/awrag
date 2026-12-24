-- ============================================================================
-- BACKUP FILE — Pre-simplification snapshot
-- ============================================================================
-- Date: 2026-07-03
-- Task: Simplify keyword-search leg of hybrid_search and hybrid_document_search
-- Purpose: Documentation/rollback snapshot of the CURRENT, unmodified
--          CREATE OR REPLACE FUNCTION definitions pulled live from the
--          database via pg_get_functiondef (NOT from memory/repo files).
--
-- This file is NOT a schema change. It is a documentation/rollback reference.
-- Do NOT run this file to "restore" — it captures the state BEFORE the
-- simplify_keyword_leg migration. To restore, copy the function body from
-- here into a new migration.
--
-- Overloads verified live (2026-07-03):
--   hybrid_search           oid=407292  args: (query_text text, query_embedding vector, user_id_param uuid, similarity_threshold double precision, keyword_limit integer, match_count integer, project_ids_param uuid[], date_range_param jsonb, document_ids_filter uuid[], keyword_phrases text[])
--   summary_similarity_search oid=385569 args: (query_embedding vector, user_id_param uuid, similarity_threshold double precision, match_count integer, project_ids_param uuid[], date_range_param jsonb)
--
-- Only one signature per function — no hidden overloads.
--
-- Related backup: 20260703_backup_hybrid_document_search.sql (hybrid_document_search original).
--
-- tsvector config alignment verified live (2026-07-03):
--   document_chunks.content_tsv   → trigger: to_tsvector('simple', COALESCE(NEW.content, ''))
--   documents.title_author_tsv    → generated: to_tsvector('simple'::regconfig, ...)
--   documents.document_summary_tsv→ generated: to_tsvector('simple'::regconfig, ...)
--   ALL columns use 'simple' config — query-side calls must use 'simple'.
-- ============================================================================


-- ============================================================================
-- hybrid_search (oid=407292) — ORIGINAL DEFINITION
-- ============================================================================

CREATE OR REPLACE FUNCTION public.hybrid_search(query_text text, query_embedding vector, user_id_param uuid, similarity_threshold double precision DEFAULT 0.5, keyword_limit integer DEFAULT 20, match_count integer DEFAULT 10, project_ids_param uuid[] DEFAULT NULL::uuid[], date_range_param jsonb DEFAULT NULL::jsonb, document_ids_filter uuid[] DEFAULT NULL::uuid[], keyword_phrases text[] DEFAULT NULL::text[])
 RETURNS TABLE(chunk_id uuid, document_id uuid, content text, chunk_index integer, similarity double precision, keyword_rank double precision, rrf_score double precision, search_type text, document_name text, filename text, created_at timestamp with time zone, project_id uuid, project_name text)
 LANGUAGE plpgsql
AS $function$
DECLARE
  from_date date;
  to_date   date;
  kw_filter_query tsquery;
  kw_rank_query   tsquery;
  k_const   double precision := 60.0;
BEGIN
  IF date_range_param IS NOT NULL THEN
    from_date := (date_range_param ->> 'from')::date;
    to_date   := (date_range_param ->> 'to')::date;
  END IF;

  IF keyword_phrases IS NOT NULL AND array_length(keyword_phrases, 1) > 0 THEN
    kw_filter_query :=
      (SELECT COALESCE(string_agg(
         plainto_tsquery('simple',
           regexp_replace(trim(p), '[^\w\s]', '', 'g')
         )::text,
         ' | '
       ), '')::tsquery
       FROM unnest(keyword_phrases) AS p
       WHERE trim(p) <> '');

    kw_rank_query :=
      (SELECT COALESCE(string_agg(
         phraseto_tsquery('simple',
           regexp_replace(trim(p), '[^\w\s]', '', 'g')
         )::text,
         ' | '
       ), '')::tsquery
       FROM unnest(keyword_phrases) AS p
       WHERE trim(p) <> '');
  ELSE
    kw_filter_query :=
      CASE
        WHEN trim(query_text) = '' THEN ''::tsquery
        ELSE to_tsquery('simple',
               replace(
                 regexp_replace(trim(query_text), '[^\w\s]', '', 'g'),
                 ' ', ' | '
               )
             )
      END;

    kw_rank_query := kw_filter_query;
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
      ts_rank(dc.content_tsv, kw_rank_query)::double precision as kw_score,
      d.original_name,
      d.filename,
      d.created_at,
      d.project_id,
      p.name as proj_name
    FROM document_chunks dc
    JOIN documents d ON d.id = dc.document_id
    JOIN projects p ON p.id = d.project_id
    WHERE dc.user_id = user_id_param
      AND (dc.content_tsv @@ kw_filter_query OR d.title_author_tsv @@ kw_filter_query)
      AND GREATEST(
            ts_rank(dc.content_tsv, kw_rank_query),
            ts_rank(d.title_author_tsv, kw_rank_query)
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

-- ============================================================================
-- summary_similarity_search (oid=385569) — ORIGINAL DEFINITION
-- ============================================================================

CREATE OR REPLACE FUNCTION public.summary_similarity_search(query_embedding vector, user_id_param uuid, similarity_threshold double precision DEFAULT 0.6, match_count integer DEFAULT 20, project_ids_param uuid[] DEFAULT NULL::uuid[], date_range_param jsonb DEFAULT NULL::jsonb)
 RETURNS TABLE(document_id uuid, document_name text, summary_text text, similarity double precision, created_at timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
AS $function$
DECLARE
  from_date date;  -- NEW
  to_date   date;  -- NEW
BEGIN
  -- NEW: Parse from_date and to_date from date_range_param with safe error handling
  IF date_range_param IS NOT NULL THEN
    BEGIN
      from_date := (date_range_param ->> 'from')::date;
      to_date   := (date_range_param ->> 'to')::date;
    EXCEPTION WHEN others THEN
      -- Malformed or missing dates -> disable date filtering gracefully
      from_date := NULL;
      to_date   := NULL;
    END;
  END IF;

  RETURN QUERY
  SELECT
    d.id,
    d.original_name,
    d.document_summary,
    (1 - (d.summary_embedding <=> query_embedding))::float as sim,
    d.created_at
  FROM documents d
  WHERE d.user_id = user_id_param
    AND d.document_summary IS NOT NULL
    AND d.summary_embedding IS NOT NULL
    AND (project_ids_param IS NULL OR d.project_id = ANY(project_ids_param))
    AND (1 - (d.summary_embedding <=> query_embedding)) >= similarity_threshold
    -- NEW: Date range filtering (following same pattern as hybrid_search)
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
  ORDER BY d.summary_embedding <=> query_embedding ASC
  LIMIT match_count;
END;
$function$;
