-- ============================================================================
-- Add include_doc_categories filter to hybrid_document_search (Stage 1)
-- ============================================================================
-- Date: 2026-08-05
-- Task: Allow Stage 1 basket retrieval to filter by document category, so the
--       query brain can restrict results to relevant doc types (e.g., only
--       academic_paper + technical_report for a scientific query).
--
-- New parameter: include_doc_categories text[] DEFAULT NULL
--   When non-null, only documents whose doc_category matches one of the
--   provided categories pass Stage 1. NULL means no filtering (backward compat).
--
-- What is NOT changed:
--   - Function signature preserves all existing params + defaults
--   - Vector leg, explicit reference leg, date/project filters
--   - Similarity threshold default (now 0.5 from previous migration)
--   - RETURN column set unchanged
-- ============================================================================

CREATE OR REPLACE FUNCTION public.hybrid_document_search(
  query_embedding vector,
  user_id_param uuid,
  similarity_threshold double precision DEFAULT 0.5,
  match_count integer DEFAULT 20,
  project_ids_param uuid[] DEFAULT NULL::uuid[],
  date_range_param jsonb DEFAULT NULL::jsonb,
  explicit_doc_reference text DEFAULT NULL,
  include_doc_categories text[] DEFAULT NULL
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

COMMENT ON FUNCTION public.hybrid_document_search(
  vector, uuid, double precision, integer, uuid[], jsonb, text, text[]
) IS 'Stage 1 document-level basket retrieval. Vector-similarity-only against summary_embedding. Optional include_doc_categories parameter filters results to only matching doc_category values (NULL = no filter). Optional explicit_doc_reference triggers narrow title/author shortcut. Default similarity_threshold: 0.5.';
