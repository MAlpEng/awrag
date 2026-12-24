-- Add date_range filtering to summary_similarity_search and similarity_search functions
-- Following the same pattern as hybrid_search function

-- Update summary_similarity_search function to include date_range_param
CREATE OR REPLACE FUNCTION summary_similarity_search(
  query_embedding vector,
  user_id_param uuid,
  similarity_threshold double precision DEFAULT 0.6,
  match_count integer DEFAULT 20,
  project_ids_param uuid[] DEFAULT NULL::uuid[],
  date_range_param jsonb DEFAULT NULL  -- NEW
)
RETURNS TABLE(
  document_id uuid,
  document_name text,
  summary_text text,
  similarity double precision,
  created_at timestamp with time zone
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
AS $function$
DECLARE
  from_date date;  -- NEW
  to_date   date;  -- NEW
BEGIN
  -- NEW: Parse from_date and to_date from date_range_param
  IF date_range_param IS NOT NULL THEN
    from_date := (date_range_param ->> 'from')::date;
    to_date   := (date_range_param ->> 'to')::date;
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

-- Update similarity_search function to include date_range_param
CREATE OR REPLACE FUNCTION similarity_search(
  query_embedding vector,
  user_id_param uuid,
  similarity_threshold double precision DEFAULT 0.5,
  match_count integer DEFAULT 10,
  project_ids_param uuid[] DEFAULT NULL::uuid[],
  document_ids_filter uuid[] DEFAULT NULL::uuid[],
  date_range_param jsonb DEFAULT NULL  -- NEW
)
RETURNS TABLE(
  chunk_id uuid,
  document_id uuid,
  content text,
  chunk_index integer,
  similarity double precision,
  document_name text,
  filename text,
  created_at timestamp with time zone,
  project_id uuid,
  project_name text
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
AS $function$
DECLARE
  from_date date;  -- NEW
  to_date   date;  -- NEW
BEGIN
  -- NEW: Parse from_date and to_date from date_range_param
  IF date_range_param IS NOT NULL THEN
    from_date := (date_range_param ->> 'from')::date;
    to_date   := (date_range_param ->> 'to')::date;
  END IF;

  RETURN QUERY
  SELECT
    dc.id AS chunk_id,
    dc.document_id,
    dc.content,
    dc.chunk_index,
    (1 - (dc.embedding <=> query_embedding))::double precision AS similarity,
    d.original_name AS document_name,
    d.filename,
    dc.created_at,
    d.project_id,
    p.name AS project_name
  FROM document_chunks dc
  INNER JOIN documents d ON d.id = dc.document_id
  INNER JOIN projects p ON p.id = d.project_id
  WHERE dc.embedding IS NOT NULL
    AND (1 - (dc.embedding <=> query_embedding)) >= similarity_threshold
    AND dc.user_id = user_id_param
    AND (project_ids_param IS NULL OR d.project_id = ANY(project_ids_param))
    AND (document_ids_filter IS NULL OR dc.document_id = ANY(document_ids_filter))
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
  ORDER BY dc.embedding <=> query_embedding ASC
  LIMIT match_count;
END;
$function$;

COMMENT ON FUNCTION summary_similarity_search IS 'Find relevant documents via summary similarity with optional project and date range filtering';
COMMENT ON FUNCTION similarity_search IS 'Find relevant chunks via vector similarity with optional project, document, and date range filtering';