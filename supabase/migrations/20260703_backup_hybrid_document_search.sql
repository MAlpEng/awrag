-- ============================================================================
-- BACKUP FILE — Pre-simplification snapshot: hybrid_document_search
-- ============================================================================
-- Date: 2026-07-03
-- Task: Simplify keyword-search leg of hybrid_search and hybrid_document_search
-- Purpose: Documentation/rollback snapshot of the CURRENT, unmodified
--          CREATE OR REPLACE FUNCTION definition pulled live from the
--          database via pg_get_functiondef (NOT from memory/repo files).
--
-- This file is NOT a schema change. It is a documentation/rollback reference.
-- Do NOT run this file to "restore" — it captures the state BEFORE the
-- simplify_keyword_leg migration. To restore, copy the function body from
-- here into a new migration.
--
-- Overloads verified live (2026-07-03):
--   hybrid_document_search  oid=407295  args: (query_text text, query_embedding vector, user_id_param uuid, similarity_threshold double precision, keyword_limit integer, match_count integer, project_ids_param uuid[], date_range_param jsonb, keyword_phrases text[])
--   Only one signature — no hidden overloads.
--
-- Related backup: 20260703_backup_hybrid_search_and_summary_similarity_search.sql
--
-- tsvector config alignment verified live (2026-07-03):
--   documents.title_author_tsv    → generated: to_tsvector('simple'::regconfig, ...)
--   documents.document_summary_tsv→ generated: to_tsvector('simple'::regconfig, ...)
--   ALL columns use 'simple' config — query-side calls must use 'simple'.
-- ============================================================================


-- ============================================================================
-- hybrid_document_search (oid=407295) — ORIGINAL DEFINITION
-- ============================================================================

CREATE OR REPLACE FUNCTION public.hybrid_document_search(query_text text, query_embedding vector, user_id_param uuid, similarity_threshold double precision DEFAULT 0.3, keyword_limit integer DEFAULT 20, match_count integer DEFAULT 20, project_ids_param uuid[] DEFAULT NULL::uuid[], date_range_param jsonb DEFAULT NULL::jsonb, keyword_phrases text[] DEFAULT NULL::text[])
 RETURNS TABLE(document_id uuid, document_name text, document_summary text, similarity double precision, keyword_rank double precision, rrf_score double precision, search_type text, project_id uuid)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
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
  vector_ranked AS (
    SELECT
      *,
      ROW_NUMBER() OVER (ORDER BY sim_score DESC)::double precision as v_rank,
      'vector'::text as leg
    FROM vector_results
  ),
  keyword_results AS (
    SELECT
      d.id,
      d.original_name,
      d.document_summary,
      ts_rank(d.title_author_tsv, kw_rank_query)::double precision as kw_score,
      d.project_id
    FROM documents d
    WHERE d.user_id = user_id_param
      AND (d.title_author_tsv @@ kw_filter_query OR d.document_summary_tsv @@ kw_filter_query)
      AND GREATEST(
            ts_rank(d.title_author_tsv, kw_rank_query),
            ts_rank(d.document_summary_tsv, kw_rank_query)
          )::double precision >= 0.01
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
      v.original_name,
      v.document_summary,
      v.sim_score,
      COALESCE(k.kw_score, 0.0) as kw_score,
      (1.0 / (k_const + v.v_rank)) +
        COALESCE((1.0 / (k_const + k.k_rank)), 0.0) as rrf,
      CASE
        WHEN k.id IS NOT NULL THEN 'hybrid'
        ELSE 'vector'
      END as source_type,
      v.project_id
    FROM vector_ranked v
    LEFT JOIN keyword_ranked k ON v.id = k.id

    UNION ALL

    SELECT
      k.id,
      k.original_name,
      k.document_summary,
      k.sim_score,
      k.kw_score,
      (1.0 / (k_const + k.k_rank)) +
        COALESCE((1.0 / (k_const + v.v_rank)), 0.0) as rrf,
      CASE
        WHEN v.id IS NOT NULL THEN 'hybrid'
        ELSE 'keyword'
      END as source_type,
      k.project_id
    FROM keyword_ranked k
    LEFT JOIN vector_ranked v ON k.id = v.id
    WHERE v.id IS NULL
  )
  SELECT DISTINCT ON (f.id)
    f.id as document_id,
    f.original_name as document_name,
    f.document_summary,
    f.sim_score as similarity,
    f.kw_score as keyword_rank,
    f.rrf as rrf_score,
    f.source_type as search_type,
    f.project_id
  FROM fused f
  ORDER BY f.id, f.rrf DESC;
END;
$function$;
