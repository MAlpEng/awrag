-- Optimize hybrid_search keyword leg: use plainto_tsquery for @@ filter (fast GIN AND check),
-- keep phraseto_tsquery only inside ts_rank() for precision scoring.
-- Add minimum kwrank guard (>= 0.01) using GREATEST across content_tsv and title_author_tsv
-- so a match on any field keeps the row alive.
-- When keyword_phrases is NULL/empty, both filter and rank queries fall back
-- to the original to_tsquery OR-of-words behaviour — no change.
-- Date: 2026-06-25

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
  keyword_phrases text[] DEFAULT NULL::text[]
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

COMMENT ON FUNCTION hybrid_search IS 'Hybrid search combining vector similarity and keyword search using Reciprocal Rank Fusion (RRF, k=60). When keyword_phrases is provided, the @@ filter uses plainto_tsquery (AND token check, fast GIN) while ts_rank scoring uses phraseto_tsquery (adjacent-word weighting for precision). A minimum kwrank guard (>= 0.01 across all tsvectors) filters junk before fusion. Falls back to OR-of-words on query_text when keyword_phrases is NULL/empty.';
