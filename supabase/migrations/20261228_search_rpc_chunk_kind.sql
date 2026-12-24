-- 20261228_search_rpc_chunk_kind.sql
-- Chunk-Art (kind) durch die beiden Live-Suchfunktionen.
--
-- Basis ist 20261226_search_rpc_chunk_provenance.sql: beide Rumpfe sind
-- wortgleich uebernommen. Einzige Aenderung ist die Rueckgabe von einer
-- zusaetzlichen Spalte, die aus document_chunks gelesen wird (nach Karte
-- #788 dort gespeichert):
--   kind text  -- text, table, code, heading, list, image; NULL fuer Altbestand
-- Ranking, Limits, Schwellen, Caps und Filterlogik bleiben unveraendert.
--
-- create or replace kann die Ausgabespalten einer Funktion nicht aendern,
-- deshalb drop + create. Der Drop laeuft in derselben Transaktion wie der neue
-- Rumpf, damit es kein Fenster gibt, in dem die Suche ohne Funktion laeuft.
-- Argumentnamen, Reihenfolge und DEFAULTs bleiben identisch (PostgREST ruft
-- mit benannten Argumenten); zu jeder Funktion existiert weiterhin genau eine
-- Signatur.
--
-- kind ist in RETURNS TABLE die letzte Spalte und in jeder Zeilenform das
-- letzte Element hinter page/section. hybrid_document_search arbeitet auf
-- documents.summary_embedding (Stage 1, Basket-Auswahl), nicht auf Chunks:
-- dort gibt es keine Chunk-Art, die Spalte ist immer NULL.
--
-- Fasst NICHT an: hybrid_search_backup, hybrid_search_20062026,
-- hybrid_document_search_backup, hybrid_document_search_20062026.

begin;

-- ---------------------------------------------------------------------------
-- Stage 2 / Live-Pfad: hybrid_search (4 tsquery-Aufbau-Stellen)
-- ---------------------------------------------------------------------------

drop function if exists public.hybrid_search(text, vector, uuid, double precision, integer, integer, uuid[], jsonb, uuid[], text, boolean);

create or replace function public.hybrid_search(query_text text, query_embedding vector, user_id_param uuid, similarity_threshold double precision DEFAULT 0.5, keyword_limit integer DEFAULT 20, match_count integer DEFAULT 10, project_ids_param uuid[] DEFAULT NULL::uuid[], date_range_param jsonb DEFAULT NULL::jsonb, document_ids_filter uuid[] DEFAULT NULL::uuid[], keyword_query text DEFAULT NULL::text, basket_guarantee boolean DEFAULT false)
 RETURNS TABLE(chunk_id uuid, document_id uuid, content text, chunk_index integer, similarity double precision, keyword_rank double precision, rrf_score double precision, search_type text, document_name text, filename text, created_at timestamp with time zone, project_id uuid, project_name text, page integer, section text, kind text)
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
      kw_query := websearch_to_tsquery('simple', keyword_query) || websearch_to_tsquery('german', keyword_query);
    EXCEPTION WHEN others THEN
      kw_query := plainto_tsquery('simple', keyword_query) || plainto_tsquery('german', keyword_query);
    END;
  ELSIF query_text IS NOT NULL AND trim(query_text) <> '' THEN
    BEGIN
      kw_query := websearch_to_tsquery('simple', query_text) || websearch_to_tsquery('german', query_text);
    EXCEPTION WHEN others THEN
      kw_query := plainto_tsquery('simple', query_text) || plainto_tsquery('german', query_text);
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
      dc.page,
      dc.section,
      dc.kind,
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
      dc.page,
      dc.section,
      dc.kind,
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
      v.page,
      v.section,
      v.kind,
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
      k.page,
      k.section,
      k.kind,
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
      f.page,
      f.section,
      f.kind,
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
  missing_docs AS (
    SELECT UNNEST(document_ids_filter) as doc_id
    WHERE basket_guarantee
      AND document_ids_filter IS NOT NULL
      AND array_length(document_ids_filter, 1) > 0
    EXCEPT
    SELECT DISTINCT deduped.document_id FROM deduped
  ),
  basket_ranked AS (
    SELECT
      dc.id,
      dc.document_id,
      dc.content,
      dc.chunk_index,
      dc.page,
      dc.section,
      dc.kind,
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
    SELECT br.id, br.document_id, br.content, br.chunk_index, br.page, br.section, br.kind,
           br.sim_score,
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
    d.proj_name as project_name,
    d.page,
    d.section,
    d.kind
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
    bg.proj_name as project_name,
    bg.page,
    bg.section,
    bg.kind
  FROM basket_guaranteed bg

  ORDER BY rrf_score DESC, similarity DESC, keyword_rank DESC, chunk_index ASC
  LIMIT match_count;
END;
$function$
;

-- ---------------------------------------------------------------------------
-- Stage 1: hybrid_document_search (2 tsquery-Aufbau-Stellen,
-- explicit_doc_reference-Kurzweg gegen title_author_tsv)
-- ---------------------------------------------------------------------------

drop function if exists public.hybrid_document_search(vector, uuid, double precision, integer, uuid[], jsonb, text);

create or replace function public.hybrid_document_search(query_embedding vector, user_id_param uuid, similarity_threshold double precision DEFAULT 0.3, match_count integer DEFAULT 20, project_ids_param uuid[] DEFAULT NULL::uuid[], date_range_param jsonb DEFAULT NULL::jsonb, explicit_doc_reference text DEFAULT NULL::text)
 RETURNS TABLE(document_id uuid, document_name text, document_summary text, similarity double precision, keyword_rank double precision, rrf_score double precision, search_type text, project_id uuid, page integer, section text, kind text)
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
      ref_query := websearch_to_tsquery('simple', explicit_doc_reference) || websearch_to_tsquery('german', explicit_doc_reference);
    EXCEPTION WHEN others THEN
      ref_query := plainto_tsquery('simple', explicit_doc_reference) || plainto_tsquery('german', explicit_doc_reference);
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
      END as source_type,
      NULL::text as kind
    FROM vector_results v
    LEFT JOIN explicit_ref_results e ON v.id = e.id

    UNION ALL

    SELECT
      e.id,
      e.original_name,
      e.document_summary,
      e.sim_score,
      e.project_id,
      'explicit_reference'::text as source_type,
      NULL::text as kind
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
      c.source_type,
      c.kind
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
    d.project_id,
    -- Stage 1 waehlt Dokumente ueber ihre Summary-Vektoren aus; Chunk-Art
    -- existiert auf dieser Ebene nicht. Die Spalte bleibt fuer die gleiche
    -- Zeilenform beider Funktionen im Ergebnis und ist hier immer NULL.
    NULL::integer as page,
    NULL::text as section,
    NULL::text as kind
  FROM deduped d
  ORDER BY d.sim_score DESC, d.id ASC
  LIMIT match_count;
END;
$function$
;

commit;
