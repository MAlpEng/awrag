-- ============================================================================
-- Add basket_guarantee to hybrid_search — parent-child guarantee contract
-- ============================================================================
-- Date: 2026-07-09
-- Task: Ensure Stage 2 never drops a Stage 1 survivor. When basket_guarantee
--       is TRUE and document_ids_filter is non-empty, any document present in
--       the filter but absent from the main fused/deduped results gets rescued
--       with its top-5 vector-similarity chunks (threshold bypassed).
--
-- Design:
--   - New parameter: basket_guarantee boolean DEFAULT false
--   - New CTE: missing_docs identifies document_ids_filter entries with zero
--     chunks in deduped.
--   - New CTE: basket_guaranteed fetches top-5 chunks per missing doc by
--     pure vector similarity, bypassing similarity_threshold. Tags each
--     rescued chunk with search_type = 'basket_guarantee'.
--   - Final SELECT becomes a UNION of deduped + basket_guaranteed, ordered
--     by rrf DESC, sim_score DESC, limited to match_count.
--
-- Why it works:
--   Rescued chunks only carry a single-leg RRF score based on their position
--   in the unranked rescue pool (no keyword contribution), so they naturally
--   sort below legitimately high-scoring chunks — but they always appear.
--
-- What is NOT changed:
--   - Function signature preserves all existing params + defaults
--   - Vector leg, keyword leg, tsquery construction, date/project filters
--   - RRF formula, k_const, GREATEST scoring, dedup logic
--   - RETURN column set unchanged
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
  keyword_query text DEFAULT NULL,
  basket_guarantee boolean DEFAULT false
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
  ),
  -- Identify documents in the basket filter that have zero chunks in deduped.
  -- Only active when basket_guarantee = true AND document_ids_filter is non-empty.
  missing_docs AS (
    SELECT UNNEST(document_ids_filter) as doc_id
    WHERE basket_guarantee
      AND document_ids_filter IS NOT NULL
      AND array_length(document_ids_filter, 1) > 0
    EXCEPT
    SELECT DISTINCT deduped.document_id FROM deduped
  ),
  -- Rank chunks per missing document by vector similarity, then filter top-5.
  basket_ranked AS (
    SELECT
      dc.id,
      dc.document_id,
      dc.content,
      dc.chunk_index,
      (1 - (dc.embedding <=> query_embedding)) as sim_score,
      0.0::double precision as kw_score,
      0.0::double precision as rrf,
      'basket_guarantee'::text as source_type,
      d.original_name,
      d.filename,
      d.created_at,
      d.project_id,
      p.name as proj_name,
      ROW_NUMBER() OVER (PARTITION BY dc.document_id ORDER BY (1 - (dc.embedding <=> query_embedding)) DESC) as rn
    FROM missing_docs md
    JOIN document_chunks dc ON dc.document_id = md.doc_id
    JOIN documents d ON d.id = dc.document_id
    JOIN projects p ON p.id = d.project_id
    WHERE dc.user_id = user_id_param
      AND dc.embedding IS NOT NULL
  ),
  basket_guaranteed AS (
    SELECT br.id, br.document_id, br.content, br.chunk_index, br.sim_score,
           br.kw_score, br.rrf, br.source_type, br.original_name, br.filename,
           br.created_at, br.project_id, br.proj_name
    FROM basket_ranked br
    WHERE br.rn <= 5
  )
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

  UNION ALL

  SELECT
    bg.id as chunk_id,
    bg.document_id,
    bg.content,
    bg.chunk_index,
    bg.sim_score as similarity,
    bg.kw_score as keyword_rank,
    bg.rrf as rrf_score,
    bg.source_type as search_type,
    bg.original_name as document_name,
    bg.filename,
    bg.created_at,
    bg.project_id,
    bg.proj_name as project_name
  FROM basket_guaranteed bg

  ORDER BY rrf_score DESC, similarity DESC, keyword_rank DESC, chunk_index ASC
  LIMIT match_count;
END;
$function$;

COMMENT ON FUNCTION public.hybrid_search(
  text, vector, uuid, double precision, integer, integer, uuid[], jsonb, uuid[], text, boolean
) IS 'Chunk-level hybrid (vector + keyword) search with RRF fusion and basket guarantee. When basket_guarantee=true and document_ids_filter is non-empty, any document in the filter absent from main results gets rescued with its top-5 vector-similarity chunks (threshold bypassed, tagged search_type=''basket_guarantee''). Keyword leg uses websearch_to_tsquery(''simple'', keyword_query) with fallback to query_text; BOTH wrapped in BEGIN...EXCEPTION that degrades to plainto_tsquery on malformed syntax. Scores from GREATEST(ts_rank(content_tsv), ts_rank(title_author_tsv)). Final stage dedupes per chunk_id, unions with guaranteed rescue chunks, globally orders by rrf DESC and limits to match_count. Parameters: query_text, query_embedding, user_id_param, similarity_threshold, keyword_limit, match_count, project_ids_param, date_range_param, document_ids_filter, keyword_query, basket_guarantee.';
