-- ============================================================================
-- BACKUP FILE — Pre-drop snapshot: hybrid_document_search, 8-arg overload
-- ============================================================================
-- Date: 2026-12-10
-- Task: Remove the ambiguous 8-argument overload of hybrid_document_search.
--
-- Purpose: Documentation/rollback snapshot of the FULL ORIGINAL definition of
--          the 8-argument overload, pulled live from the database via
--          pg_get_functiondef (NOT from memory, NOT reconstructed from repo
--          files).
--
-- Overload dropped by 20261210_drop_ambiguous_hybrid_document_search_overload.sql:
--   public.hybrid_document_search(
--     query_embedding vector,
--     user_id_param uuid,
--     similarity_threshold double precision DEFAULT 0.5,   <-- differs from the
--     match_count integer,                                     surviving overload
--     project_ids_param uuid[],                                (which uses 0.3)
--     date_range_param jsonb,
--     explicit_doc_reference text,
--     include_doc_categories text[] DEFAULT NULL
--   )
--
-- Why it is dropped:
--   1. PostgREST/RPC calls with named arguments became ambiguous. Once the app
--      stopped sending the 8th argument (include_doc_categories), Postgres
--      could not choose between the 7-arg and 8-arg candidates and returned:
--        'Could not choose the best candidate function between: ...'
--      Result: Stage 1 (basket retrieval) failed on EVERY search, the search
--      silently fell back to full search, and document summaries were missing
--      from the API response (empty summary in the extension).
--   2. The LLM-guessed hard category filter (include_doc_categories) was
--      deliberately removed from the query pipeline, so this overload is no
--      longer wanted.
--
--   The two function bodies differ only in two places: one extra
--   doc_category filter block in each of the two CTEs (vector_results,
--   explicit_ref_results), plus the differing similarity_threshold default
--   (0.5 here vs. 0.3 in the surviving overload). The app passes
--   similarity_threshold explicitly (0.3), so the default value is irrelevant
--   to callers.
--
-- This file is NOT a schema change. It is a documentation/rollback reference.
-- Do NOT run this file to "restore" — and do NOT apply it in a normal
-- migration run. Recreating this overload would immediately reintroduce the
-- PostgREST ambiguity and break Stage 1 again.
--
-- How to roll back (manual, exceptional, needs release approval):
--   1. Verify the ambiguity is actually the cause (i.e. the 7-arg overload is
--      present and the app really needs the category filter again).
--   2. Copy the CREATE OR REPLACE FUNCTION block below into a NEW, separately
--      reviewed migration file (do not edit this backup in place).
--   3. Apply that new migration via the normal, approved migration path, and
--      make sure the application call site passes the 8th named argument
--      (include_doc_categories) explicitly so the call is unambiguous again.
--
-- Related: 20260805_add_doc_category_filter_rpc.sql (introduced this overload),
--          20261210_drop_ambiguous_hybrid_document_search_overload.sql (drops it)
-- ============================================================================


-- ============================================================================
-- hybrid_document_search — ORIGINAL 8-ARGUMENT DEFINITION (verbatim, live)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.hybrid_document_search(query_embedding vector, user_id_param uuid, similarity_threshold double precision DEFAULT 0.5, match_count integer DEFAULT 20, project_ids_param uuid[] DEFAULT NULL::uuid[], date_range_param jsonb DEFAULT NULL::jsonb, explicit_doc_reference text DEFAULT NULL::text, include_doc_categories text[] DEFAULT NULL::text[])
 RETURNS TABLE(document_id uuid, document_name text, document_summary text, similarity double precision, keyword_rank double precision, rrf_score double precision, search_type text, project_id uuid)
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
      AND (include_doc_categories IS NULL OR d.doc_category IS NULL OR d.doc_category = ANY(include_doc_categories))
      AND (
        date_range_param IS NULL
        OR (
          from_date IS NOT NULL
          AND to_date   IS NOT NULL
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
      AND (include_doc_categories IS NULL OR d.doc_category IS NULL OR d.doc_category = ANY(include_doc_categories))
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
