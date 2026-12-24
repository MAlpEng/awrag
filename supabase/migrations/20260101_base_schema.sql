-- ============================================================================
-- awRAG.io — Basis-Schema des Self-Host-Stacks
-- ============================================================================
-- ERZEUGT aus `docker exec supabase-db pg_dump -U postgres --schema-only --schema=public`
-- gegen die Produktionsdatenbank (Stand 22.12.2026). Enthaelt Tabellen, Indizes,
-- Constraints, Policies, Trigger, Kommentare und **alle** RPCs im damaligen Stand.
--
-- Warum ein Baseline statt einer Replay-Historie: die Migrationsdateien in
-- supabase/migrations/ sind die Geschichte dieses Schemas. Ein Wiedereinspielen
-- von Grund auf erzeugt Funktions-Ueberladungen (hybrid_search mit 8, 9 und 10
-- Argumenten), die PostgREST nicht mehr aufloesen kann; Stage 1 faellt dann
-- lautlos aus. Deshalb gilt:
--
--   supabase/selfhost/baseline-manifest.txt listet die Dateien, die in diesem
--   Baseline aufgehen. Der Runner (scripts/selfhost-migrate.sh) wendet sie auf
--   einer leeren Datenbank NICHT an, sondern schreibt sie nur in die
--   Buchfuehrung public.schema_migrations. Alles, was nach diesem Baseline
--   dazukommt, laeuft normal.
--
-- Nicht in diesem Baseline (laufen deshalb nach):
--   * alle Dateien mit *_backup_* (Rollback-Snapshots)
--   * 20261220_storage_ragbox_docs_rls.sql (Policies im Schema storage, das
--     dieser Dump nicht enthaelt; storage-api legt es beim Start an)
--   * 20261222_selfhost_storage_bucket.sql (Bucket-Zeile)
--
-- BEWUSST ENTFERNT: die Trigger-Funktion zur Storage-Aufraeumung und der
-- BEFORE-DELETE-Trigger auf public.documents (frueher: automatisches Loeschen
-- des Storage-Objekts per pg_net gegen die Cloud-API). Ihr Koerper enthielt
-- eine fest verdrahtete Cloud-URL und ein service_role-Key-Fragment; beides
-- gehoert nicht in einen oeffentlichen Export. Die App loescht Storage-Objekte
-- selbst ueber die Storage-API, der Trigger war nur ein Komfortpfad fuer
-- direkte SQL-Loeschungen und kein Schema-Bestandteil.
--
-- Neu erzeugen nur zusammen mit einer neuen Manifest-Datei und danach gegen eine
-- leere Datenbank fahren (scripts/selfhost-migrate.sh, zweimal).
-- ============================================================================

-- SQL-Funktionen mit LANGUAGE sql werden beim Anlegen geprueft; einige von ihnen
-- greifen auf Tabellen zu, die erst weiter unten entstehen.
SET check_function_bodies = false;

--
-- PostgreSQL database dump
--

\restrict onKsQj0rMW2odXetOAhvEIkbBOmJtOSSxynb2G0dhkXFk63UQnR0JuxZJvjIjbR

-- Dumped from database version 17.6
-- Dumped by pg_dump version 17.6


--
-- Name: public; Type: SCHEMA; Schema: -; Owner: -
--



--
-- Name: SCHEMA public; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON SCHEMA public IS 'standard public schema';


--
-- Name: bulk_update_chunk_embeddings(uuid[], jsonb, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.bulk_update_chunk_embeddings(p_chunk_ids uuid[], p_embeddings jsonb, p_user_id uuid) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    AS $$
DECLARE
  affected_rows INTEGER;
BEGIN
  UPDATE document_chunks AS dc
  SET embedding = ((p_embeddings -> (idx - 1)::int)::text)::vector(768)
  FROM UNNEST(p_chunk_ids) WITH ORDINALITY AS data(chunk_id, idx)
  WHERE dc.id = data.chunk_id
    AND dc.user_id = p_user_id;

  GET DIAGNOSTICS affected_rows = ROW_COUNT;

  IF affected_rows != array_length(p_chunk_ids, 1) THEN
    RAISE EXCEPTION 'Chunk count mismatch: expected %, got %',
      array_length(p_chunk_ids, 1), affected_rows;
  END IF;

  RETURN affected_rows;
END;
$$;


--
-- Name: FUNCTION bulk_update_chunk_embeddings(p_chunk_ids uuid[], p_embeddings jsonb, p_user_id uuid); Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON FUNCTION public.bulk_update_chunk_embeddings(p_chunk_ids uuid[], p_embeddings jsonb, p_user_id uuid) IS 'Batch update chunk embeddings in single query (Task #378: 333x-660x faster than sequential loop)';


--
-- Name: clean_expired_oauth_tokens(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.clean_expired_oauth_tokens() RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    AS $$
DECLARE
  deleted_codes INTEGER;
  deleted_access_tokens INTEGER;
  deleted_refresh_tokens INTEGER;
  total_deleted INTEGER;
BEGIN
  -- Delete expired authorization codes
  DELETE FROM oauth_authorization_codes
  WHERE expires_at < NOW() OR used = true;
  GET DIAGNOSTICS deleted_codes = ROW_COUNT;

  -- Delete expired access tokens (cascades to refresh tokens)
  DELETE FROM oauth_access_tokens
  WHERE expires_at < NOW();
  GET DIAGNOSTICS deleted_access_tokens = ROW_COUNT;

  -- Delete expired or revoked refresh tokens
  DELETE FROM oauth_refresh_tokens
  WHERE expires_at < NOW() OR revoked = true;
  GET DIAGNOSTICS deleted_refresh_tokens = ROW_COUNT;

  total_deleted := deleted_codes + deleted_access_tokens + deleted_refresh_tokens;

  RAISE NOTICE 'Cleaned up % expired OAuth tokens (codes: %, access: %, refresh: %)',
    total_deleted, deleted_codes, deleted_access_tokens, deleted_refresh_tokens;

  RETURN total_deleted;
END;
$$;


--
-- Name: FUNCTION clean_expired_oauth_tokens(); Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON FUNCTION public.clean_expired_oauth_tokens() IS 'Cleanup expired OAuth authorization codes, access tokens, and refresh tokens';


--
-- Name: clean_old_document_audit_logs(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.clean_old_document_audit_logs() RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    AS $$
BEGIN
  DELETE FROM public.document_operations_audit_logs
  WHERE created_at < NOW() - INTERVAL '90 days';
END;
$$;


--
-- Name: FUNCTION clean_old_document_audit_logs(); Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON FUNCTION public.clean_old_document_audit_logs() IS 'Deletes audit logs older than 90 days (SOC 2 retention policy). Run daily via pg_cron.';


--
-- Name: clean_old_embedding_jobs(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.clean_old_embedding_jobs() RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    AS $$
DECLARE
  deleted_count INTEGER;
BEGIN
  -- Delete completed/failed jobs older than 30 days
  DELETE FROM embedding_jobs
  WHERE (status = 'completed' OR status = 'failed')
    AND (
      (status = 'completed' AND completed_at < NOW() - INTERVAL '30 days')
      OR (status = 'failed' AND created_at < NOW() - INTERVAL '30 days')
    );
  
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  
  RAISE NOTICE 'Cleaned up % old embedding jobs (> 30 days)', deleted_count;
  
  RETURN deleted_count;
END;
$$;


--
-- Name: FUNCTION clean_old_embedding_jobs(); Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON FUNCTION public.clean_old_embedding_jobs() IS 'Cleanup embedding jobs older than 30 days (completed/failed only)';


--
-- Name: clean_old_oauth_audit_logs(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.clean_old_oauth_audit_logs() RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    AS $$
DECLARE
  deleted_count INTEGER;
BEGIN
  -- Delete audit logs older than 90 days
  DELETE FROM oauth_audit_logs
  WHERE created_at < NOW() - INTERVAL '90 days';

  GET DIAGNOSTICS deleted_count = ROW_COUNT;

  RAISE NOTICE 'Cleaned up % old OAuth audit logs (> 90 days)', deleted_count;

  RETURN deleted_count;
END;
$$;


--
-- Name: FUNCTION clean_old_oauth_audit_logs(); Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON FUNCTION public.clean_old_oauth_audit_logs() IS 'Cleanup OAuth audit logs older than 90 days (SOC 2 retention policy)';


--
-- Name: cleanup_expired_sessions(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.cleanup_expired_sessions() RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    AS $$
DECLARE
  deleted_count INTEGER;
BEGIN
  DELETE FROM auth_sessions WHERE expires < now();
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$;


--
-- Name: FUNCTION cleanup_expired_sessions(); Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON FUNCTION public.cleanup_expired_sessions() IS 'Cleanup function for expired sessions';


--
-- Name: create_free_subscription_on_email_confirmation(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.create_free_subscription_on_email_confirmation() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    AS $$
BEGIN
  -- Check if this is an email confirmation (email_confirmed_at was NULL and is now NOT NULL)
  IF OLD.email_confirmed_at IS NULL AND NEW.email_confirmed_at IS NOT NULL THEN
    -- Check if user already has a subscription
    IF NOT EXISTS (SELECT 1 FROM public.subscriptions WHERE user_id = NEW.id) THEN
      -- Create free tier subscription for the user
      INSERT INTO public.subscriptions (
        user_id,
        status,
        current_usage
      ) VALUES (
        NEW.id,
        'free',
        jsonb_build_object(
          'documents_used', 0,
          'searches_used', 0,
          'reranked_searches_used', 0,
          'document_mode_calls_used', 0,
          'period_start', NULL,
          'period_end', NULL
        )
      );
      
      RAISE NOTICE '[EMAIL-CONFIRMATION] Created free subscription for user %', NEW.id;
    ELSE
      RAISE NOTICE '[EMAIL-CONFIRMATION] User % already has a subscription', NEW.id;
    END IF;
  END IF;
  
  RETURN NEW;
END;
$$;


--
-- Name: document_chunks_content_tsv_trigger(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.document_chunks_content_tsv_trigger() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
begin
  new.content_tsv :=
      to_tsvector('simple', coalesce(new.context_prefix,'') || ' ' || coalesce(new.content,''))
   || to_tsvector('german', coalesce(new.context_prefix,'') || ' ' || coalesce(new.content,''))
  ;
  return new;
end $$;


--
-- Name: get_next_embedding_job(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.get_next_embedding_job(target_filter text DEFAULT NULL::text) RETURNS TABLE(id uuid, user_id uuid, status text, target text, payload jsonb, attempts integer)
    LANGUAGE plpgsql SECURITY DEFINER
    AS $$
BEGIN
  RETURN QUERY
  SELECT
    ej.id,
    ej.user_id,
    ej.status,
    ej.target,
    ej.payload,
    ej.attempts
  FROM embedding_jobs ej
  WHERE
    (ej.status = 'pending' OR (ej.status = 'failed' AND ej.attempts < 3 AND ej.next_retry_at <= NOW()))
    AND (target_filter IS NULL OR ej.target = target_filter)
  ORDER BY ej.created_at ASC
  LIMIT 1
  FOR UPDATE SKIP LOCKED;
END;
$$;


--
-- Name: FUNCTION get_next_embedding_job(target_filter text); Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON FUNCTION public.get_next_embedding_job(target_filter text) IS 'Worker polling with optional target filter for CPU/GPU worker separation.';


--
-- Name: get_nextauth_user_id(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.get_nextauth_user_id() RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    AS $$
DECLARE
  user_id UUID;
BEGIN
  -- Try to get user ID from custom header (set by middleware)
  SELECT current_setting('request.headers.sb-user-id', true)::uuid INTO user_id;
  
  -- Return the user ID or null if not found
  RETURN user_id;
EXCEPTION
  WHEN OTHERS THEN
    -- If setting doesn't exist or invalid, return null
    RETURN NULL;
END;
$$;


--
-- Name: FUNCTION get_nextauth_user_id(); Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON FUNCTION public.get_nextauth_user_id() IS 'Get current user ID from NextAuth session context';


--
-- Name: hybrid_document_search(public.vector, uuid, double precision, integer, uuid[], jsonb, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.hybrid_document_search(query_embedding public.vector, user_id_param uuid, similarity_threshold double precision DEFAULT 0.3, match_count integer DEFAULT 20, project_ids_param uuid[] DEFAULT NULL::uuid[], date_range_param jsonb DEFAULT NULL::jsonb, explicit_doc_reference text DEFAULT NULL::text) RETURNS TABLE(document_id uuid, document_name text, document_summary text, similarity double precision, keyword_rank double precision, rrf_score double precision, search_type text, project_id uuid)
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    AS $_$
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
$_$;


--
-- Name: FUNCTION hybrid_document_search(query_embedding public.vector, user_id_param uuid, similarity_threshold double precision, match_count integer, project_ids_param uuid[], date_range_param jsonb, explicit_doc_reference text); Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON FUNCTION public.hybrid_document_search(query_embedding public.vector, user_id_param uuid, similarity_threshold double precision, match_count integer, project_ids_param uuid[], date_range_param jsonb, explicit_doc_reference text) IS 'Stage 1 document-level basket retrieval. Vector-similarity-only against summary_embedding (keyword search removed — summaries are paraphrases, not reliable for exact-term matching). Optional explicit_doc_reference (websearch-syntax string) triggers a narrow title/author shortcut via title_author_tsv, unioning matching docs with search_type=''explicit_reference''. websearch_to_tsquery is wrapped in BEGIN...EXCEPTION that degrades to plainto_tsquery(''simple'', ...) on malformed websearch syntax so the RPC never raises a syntax error. NULL sentinel disables the explicit-reference leg when explicit_doc_reference is NULL/empty. Off by default. Final stage dedupes per document_id (DISTINCT ON (id) keeping highest sim_score), then globally orders by similarity DESC (tie-breaker: document_id ASC) and caps to match_count, so callers receive at most match_count documents globally ranked by similarity. Parameters: query_embedding, user_id_param, similarity_threshold, match_count, project_ids_param, date_range_param, explicit_doc_reference.';


--
-- Name: hybrid_search(text, public.vector, uuid, double precision, integer, integer, uuid[], jsonb, uuid[], text, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.hybrid_search(query_text text, query_embedding public.vector, user_id_param uuid, similarity_threshold double precision DEFAULT 0.5, keyword_limit integer DEFAULT 20, match_count integer DEFAULT 10, project_ids_param uuid[] DEFAULT NULL::uuid[], date_range_param jsonb DEFAULT NULL::jsonb, document_ids_filter uuid[] DEFAULT NULL::uuid[], keyword_query text DEFAULT NULL::text, basket_guarantee boolean DEFAULT false) RETURNS TABLE(chunk_id uuid, document_id uuid, content text, chunk_index integer, similarity double precision, keyword_rank double precision, rrf_score double precision, search_type text, document_name text, filename text, created_at timestamp with time zone, project_id uuid, project_name text)
    LANGUAGE plpgsql
    AS $_$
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
$_$;


--
-- Name: FUNCTION hybrid_search(query_text text, query_embedding public.vector, user_id_param uuid, similarity_threshold double precision, keyword_limit integer, match_count integer, project_ids_param uuid[], date_range_param jsonb, document_ids_filter uuid[], keyword_query text, basket_guarantee boolean); Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON FUNCTION public.hybrid_search(query_text text, query_embedding public.vector, user_id_param uuid, similarity_threshold double precision, keyword_limit integer, match_count integer, project_ids_param uuid[], date_range_param jsonb, document_ids_filter uuid[], keyword_query text, basket_guarantee boolean) IS 'Chunk-level hybrid (vector + keyword) search with RRF fusion and basket guarantee. When basket_guarantee=true and document_ids_filter is non-empty, any document in the filter absent from main results gets rescued with its top-5 vector-similarity chunks (threshold bypassed, tagged search_type=''basket_guarantee''). Keyword leg uses websearch_to_tsquery(''simple'', keyword_query) with fallback to query_text; BOTH wrapped in BEGIN...EXCEPTION that degrades to plainto_tsquery on malformed syntax. Scores from GREATEST(ts_rank(content_tsv), ts_rank(title_author_tsv)). Final stage dedupes per chunk_id, unions with guaranteed rescue chunks, globally orders by rrf DESC and limits to match_count. Parameters: query_text, query_embedding, user_id_param, similarity_threshold, keyword_limit, match_count, project_ids_param, date_range_param, document_ids_filter, keyword_query, basket_guarantee.';


--
-- Name: hybrid_search_backup(text, public.vector, uuid, double precision, integer, integer, uuid[]); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.hybrid_search_backup(query_text text, query_embedding public.vector, user_id_param uuid, similarity_threshold double precision DEFAULT 0.5, keyword_limit integer DEFAULT 20, match_count integer DEFAULT 10, project_ids_param uuid[] DEFAULT NULL::uuid[]) RETURNS TABLE(chunk_id uuid, document_id uuid, content text, chunk_index integer, similarity double precision, keyword_rank double precision, search_type text, document_name text, filename text, created_at timestamp with time zone, project_id uuid, project_name text)
    LANGUAGE plpgsql
    AS $$
BEGIN
  RETURN QUERY
  WITH vector_results AS (
    SELECT
      dc.id,
      dc.document_id,
      dc.content,
      dc.chunk_index,
      (1 - (dc.embedding <=> query_embedding)) as sim_score,
      0.0::double precision as kw_rank,
      'vector'::text as type,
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
    ORDER BY sim_score DESC
    LIMIT match_count
  ),
  keyword_results AS (
    SELECT
      dc.id,
      dc.document_id,
      dc.content,
      dc.chunk_index,
      0.0::double precision as sim_score,
      ts_rank(dc.content_tsv, plainto_tsquery('simple', query_text))::double precision as kw_rank,
      'keyword'::text as type,
      d.original_name,
      d.filename,
      d.created_at,
      d.project_id,
      p.name as proj_name
    FROM document_chunks dc
    JOIN documents d ON d.id = dc.document_id
    JOIN projects p ON p.id = d.project_id
    WHERE dc.user_id = user_id_param
      AND dc.content_tsv @@ plainto_tsquery('simple', query_text)
      AND (project_ids_param IS NULL OR d.project_id = ANY(project_ids_param))
    ORDER BY kw_rank DESC
    LIMIT keyword_limit
  ),
  combined AS (
    SELECT * FROM vector_results
    UNION
    SELECT * FROM keyword_results
  )
  SELECT DISTINCT ON (c.id)
    c.id as chunk_id,
    c.document_id,
    c.content,
    c.chunk_index,
    c.sim_score as similarity,
    c.kw_rank as keyword_rank,
    c.type as search_type,
    c.original_name as document_name,
    c.filename,
    c.created_at,
    c.project_id,
    c.proj_name as project_name
  FROM combined c
  ORDER BY c.id, (c.sim_score + c.kw_rank) DESC;
END;
$$;


--
-- Name: hybrid_search_backup_20062026(text, public.vector, uuid, double precision, integer, integer, uuid[], jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.hybrid_search_backup_20062026(query_text text, query_embedding public.vector, user_id_param uuid, similarity_threshold double precision DEFAULT 0.5, keyword_limit integer DEFAULT 20, match_count integer DEFAULT 10, project_ids_param uuid[] DEFAULT NULL::uuid[], date_range_param jsonb DEFAULT NULL::jsonb) RETURNS TABLE(chunk_id uuid, document_id uuid, content text, chunk_index integer, similarity double precision, keyword_rank double precision, search_type text, document_name text, filename text, created_at timestamp with time zone, project_id uuid, project_name text)
    LANGUAGE plpgsql
    AS $_$
DECLARE
  from_date date;
  to_date   date;
  kw_query  tsquery;
BEGIN
  IF date_range_param IS NOT NULL THEN
    from_date := (date_range_param ->> 'from')::date;
    to_date   := (date_range_param ->> 'to')::date;
  END IF;

  kw_query :=
    CASE
      WHEN trim(query_text) = '' THEN ''::tsquery
      ELSE to_tsquery('simple',
             replace(
               regexp_replace(trim(query_text), '[^\w\s]', '', 'g'),
               ' ', ' | '
             )
           )
    END;

  RETURN QUERY
  WITH vector_results AS (
    SELECT
      dc.id,
      dc.document_id,
      dc.content,
      dc.chunk_index,
      (1 - (dc.embedding <=> query_embedding)) as sim_score,
      0.0::double precision as kw_rank,
      'vector'::text as type,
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
  keyword_results AS (
    SELECT
      dc.id,
      dc.document_id,
      dc.content,
      dc.chunk_index,
      0.0::double precision as sim_score,
      ts_rank(dc.content_tsv, kw_query)::double precision as kw_rank,
      'keyword'::text as type,
      d.original_name,
      d.filename,
      d.created_at,
      d.project_id,
      p.name as proj_name
    FROM document_chunks dc
    JOIN documents d ON d.id = dc.document_id
    JOIN projects p ON p.id = d.project_id
    WHERE dc.user_id = user_id_param
      AND dc.content_tsv @@ kw_query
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
    ORDER BY kw_rank DESC
    LIMIT keyword_limit
  ),
  combined AS (
    SELECT * FROM vector_results
    UNION
    SELECT * FROM keyword_results
  )
  SELECT DISTINCT ON (c.id)
    c.id as chunk_id,
    c.document_id,
    c.content,
    c.chunk_index,
    c.sim_score as similarity,
    c.kw_rank as keyword_rank,
    c.type as search_type,
    c.original_name as document_name,
    c.filename,
    c.created_at,
    c.project_id,
    c.proj_name as project_name
  FROM combined c
  ORDER BY c.id, (c.sim_score + c.kw_rank) DESC;
END;
$_$;


--
-- Name: insert_oauth_access_token(text, text, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.insert_oauth_access_token(p_token text, p_client_id text, p_user_id uuid) RETURNS TABLE(id uuid)
    LANGUAGE plpgsql SECURITY DEFINER
    AS $$
DECLARE
  v_token_hash TEXT;
  v_id UUID;
BEGIN
  v_token_hash := crypt(p_token, gen_salt('bf'));
  
  INSERT INTO oauth_access_tokens (token_hash, client_id, user_id)
  VALUES (v_token_hash, p_client_id, p_user_id)
  RETURNING oauth_access_tokens.id INTO v_id;
  
  RETURN QUERY SELECT v_id;
END;
$$;


--
-- Name: insert_oauth_refresh_token(text, uuid, text, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.insert_oauth_refresh_token(p_token text, p_access_token_id uuid, p_client_id text, p_user_id uuid) RETURNS TABLE(id uuid)
    LANGUAGE plpgsql SECURITY DEFINER
    AS $$
DECLARE
  v_token_hash TEXT;
  v_id UUID;
BEGIN
  v_token_hash := crypt(p_token, gen_salt('bf'));
  
  INSERT INTO oauth_refresh_tokens (token_hash, access_token_id, client_id, user_id)
  VALUES (v_token_hash, p_access_token_id, p_client_id, p_user_id)
  RETURNING oauth_refresh_tokens.id INTO v_id;
  
  RETURN QUERY SELECT v_id;
END;
$$;


--
-- Name: is_current_user(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.is_current_user(check_user_id uuid) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER
    AS $$
BEGIN
  RETURN get_nextauth_user_id() = check_user_id;
END;
$$;


--
-- Name: FUNCTION is_current_user(check_user_id uuid); Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON FUNCTION public.is_current_user(check_user_id uuid) IS 'Check if given user ID matches current user';


--
-- Name: merge_document_metadata(uuid, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.merge_document_metadata(doc_id uuid, new_metadata jsonb) RETURNS void
    LANGUAGE sql SECURITY DEFINER
    AS $$
  UPDATE documents 
  SET metadata = COALESCE(metadata, '{}'::jsonb) || new_metadata
  WHERE id = doc_id;
$$;


--
-- Name: similarity_search(public.vector, uuid, double precision, integer, uuid[], uuid[], jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.similarity_search(query_embedding public.vector, user_id_param uuid, similarity_threshold double precision DEFAULT 0.5, match_count integer DEFAULT 10, project_ids_param uuid[] DEFAULT NULL::uuid[], document_ids_filter uuid[] DEFAULT NULL::uuid[], date_range_param jsonb DEFAULT NULL::jsonb) RETURNS TABLE(chunk_id uuid, document_id uuid, content text, chunk_index integer, similarity double precision, document_name text, filename text, created_at timestamp with time zone, project_id uuid, project_name text)
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    AS $_$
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
$_$;


--
-- Name: FUNCTION similarity_search(query_embedding public.vector, user_id_param uuid, similarity_threshold double precision, match_count integer, project_ids_param uuid[], document_ids_filter uuid[], date_range_param jsonb); Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON FUNCTION public.similarity_search(query_embedding public.vector, user_id_param uuid, similarity_threshold double precision, match_count integer, project_ids_param uuid[], document_ids_filter uuid[], date_range_param jsonb) IS 'Find relevant chunks via vector similarity with optional project, document, and date range filtering';


--
-- Name: summary_similarity_search(public.vector, uuid, double precision, integer, uuid[], jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.summary_similarity_search(query_embedding public.vector, user_id_param uuid, similarity_threshold double precision DEFAULT 0.6, match_count integer DEFAULT 20, project_ids_param uuid[] DEFAULT NULL::uuid[], date_range_param jsonb DEFAULT NULL::jsonb) RETURNS TABLE(document_id uuid, document_name text, summary_text text, similarity double precision, created_at timestamp with time zone)
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    AS $_$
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
$_$;


--
-- Name: FUNCTION summary_similarity_search(query_embedding public.vector, user_id_param uuid, similarity_threshold double precision, match_count integer, project_ids_param uuid[], date_range_param jsonb); Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON FUNCTION public.summary_similarity_search(query_embedding public.vector, user_id_param uuid, similarity_threshold double precision, match_count integer, project_ids_param uuid[], date_range_param jsonb) IS 'Find relevant documents via summary similarity with optional project and date range filtering';


--
-- Name: update_updated_at_column(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.update_updated_at_column() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;


--
-- Name: validate_oauth_access_token(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.validate_oauth_access_token(p_token text) RETURNS TABLE(id uuid, user_id uuid, client_id text, expires_at timestamp with time zone)
    LANGUAGE plpgsql SECURITY DEFINER
    AS $$
BEGIN
  -- Validate access token using bcrypt comparison and check expiration
  RETURN QUERY
  SELECT 
    at.id,
    at.user_id,
    at.client_id,
    at.expires_at
  FROM oauth_access_tokens at
  WHERE crypt(p_token, at.token_hash) = at.token_hash
    AND at.expires_at > NOW();
END;
$$;


--
-- Name: FUNCTION validate_oauth_access_token(p_token text); Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON FUNCTION public.validate_oauth_access_token(p_token text) IS 'Validates OAuth access token using bcrypt comparison and expiration check. Returns token details if valid.';


--
-- Name: validate_oauth_client(text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.validate_oauth_client(p_client_id text, p_client_secret text) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER
    AS $$
DECLARE
  v_secret_hash TEXT;
BEGIN
  SELECT client_secret_hash INTO v_secret_hash
  FROM oauth_clients
  WHERE client_id = p_client_id;
  
  IF v_secret_hash IS NULL THEN
    RETURN FALSE;
  END IF;
  
  RETURN crypt(p_client_secret, v_secret_hash) = v_secret_hash;
END;
$$;


--
-- Name: validate_oauth_refresh_token(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.validate_oauth_refresh_token(p_token text) RETURNS TABLE(id uuid, client_id text, user_id uuid, expires_at timestamp with time zone, revoked boolean)
    LANGUAGE plpgsql SECURITY DEFINER
    AS $$
BEGIN
  RETURN QUERY
  SELECT rt.id, rt.client_id, rt.user_id, rt.expires_at, rt.revoked
  FROM oauth_refresh_tokens rt
  WHERE crypt(p_token, rt.token_hash) = rt.token_hash;
END;
$$;


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: api_keys; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.api_keys (
    id uuid DEFAULT extensions.uuid_generate_v4() NOT NULL,
    user_id uuid NOT NULL,
    key_hash text NOT NULL,
    key_prefix text NOT NULL,
    name text,
    created_at timestamp with time zone DEFAULT now(),
    last_used_at timestamp with time zone
);


--
-- Name: TABLE api_keys; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.api_keys IS 'API keys for programmatic/service access (existing system)';


--
-- Name: document_chunks; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.document_chunks (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    document_id uuid,
    content text NOT NULL,
    embedding public.vector(768),
    chunk_index integer NOT NULL,
    created_at timestamp with time zone DEFAULT now(),
    user_id uuid,
    content_tsv tsvector,
    context_prefix text
);


--
-- Name: COLUMN document_chunks.user_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.document_chunks.user_id IS 'Foreign key to auth.users - owner of the document chunk';


--
-- Name: document_operations_audit_logs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.document_operations_audit_logs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    event_type text NOT NULL,
    user_id uuid,
    document_id uuid,
    storage_path text,
    filename text,
    success boolean NOT NULL,
    error_message text,
    ip_address text,
    user_agent text,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: TABLE document_operations_audit_logs; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.document_operations_audit_logs IS 'Audit logs for document operations (deletion, upload, update) for SOC 2 compliance and security monitoring';


--
-- Name: COLUMN document_operations_audit_logs.event_type; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.document_operations_audit_logs.event_type IS 'Type of document operation: document_deleted, document_uploaded, document_updated, etc.';


--
-- Name: COLUMN document_operations_audit_logs.user_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.document_operations_audit_logs.user_id IS 'User who performed the operation (foreign key to auth.users)';


--
-- Name: COLUMN document_operations_audit_logs.document_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.document_operations_audit_logs.document_id IS 'UUID of the document affected by the operation';


--
-- Name: COLUMN document_operations_audit_logs.storage_path; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.document_operations_audit_logs.storage_path IS 'Storage path of the file (for deletion tracking)';


--
-- Name: COLUMN document_operations_audit_logs.filename; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.document_operations_audit_logs.filename IS 'Original filename of the document';


--
-- Name: COLUMN document_operations_audit_logs.success; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.document_operations_audit_logs.success IS 'Whether the operation completed successfully';


--
-- Name: COLUMN document_operations_audit_logs.error_message; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.document_operations_audit_logs.error_message IS 'Error message if operation failed';


--
-- Name: COLUMN document_operations_audit_logs.ip_address; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.document_operations_audit_logs.ip_address IS 'IP address of the client making the request';


--
-- Name: COLUMN document_operations_audit_logs.user_agent; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.document_operations_audit_logs.user_agent IS 'User agent string from the request';


--
-- Name: documents; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.documents (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    filename text NOT NULL,
    original_name text NOT NULL,
    file_size integer NOT NULL,
    storage_path text NOT NULL,
    status text DEFAULT 'processing'::text,
    created_at timestamp with time zone DEFAULT now(),
    project_id uuid,
    user_id uuid,
    zotero_key text,
    document_summary text,
    summary_embedding public.vector(768),
    metadata jsonb,
    markdown_path text,
    document_summary_tsv tsvector GENERATED ALWAYS AS (to_tsvector('simple'::regconfig, COALESCE(document_summary, ''::text))) STORED,
    doc_category text GENERATED ALWAYS AS (
CASE
    WHEN (((metadata -> 'normalized'::text) ->> 'doc_category'::text) = ANY (ARRAY['academic_paper'::text, 'technical_report'::text, 'cv_resume'::text, 'presentation'::text, 'manual'::text, 'email_correspondence'::text, 'educational_material'::text, 'contract_legal'::text, 'personal_finance'::text, 'business_finance'::text, 'blog_post'::text, 'book'::text, 'thesis'::text, 'webpage'::text, 'other'::text])) THEN ((metadata -> 'normalized'::text) ->> 'doc_category'::text)
    WHEN (((metadata -> 'normalized'::text) ->> 'itemType'::text) = 'journalArticle'::text) THEN 'academic_paper'::text
    WHEN (((metadata -> 'normalized'::text) ->> 'itemType'::text) = 'conferencePaper'::text) THEN 'academic_paper'::text
    WHEN (((metadata -> 'normalized'::text) ->> 'itemType'::text) = 'book'::text) THEN 'book'::text
    WHEN (((metadata -> 'normalized'::text) ->> 'itemType'::text) = 'bookSection'::text) THEN 'book'::text
    WHEN (((metadata -> 'normalized'::text) ->> 'itemType'::text) = 'thesis'::text) THEN 'thesis'::text
    WHEN (((metadata -> 'normalized'::text) ->> 'itemType'::text) = 'webpage'::text) THEN 'webpage'::text
    WHEN (lower(((metadata -> 'normalized'::text) ->> 'document_type'::text)) = ANY (ARRAY['cv'::text, 'resume'::text, 'curriculum vitae'::text, 'professional profile'::text, 'personal profile'::text, 'professional resume'::text, 'lebenslauf'::text, 'professional_cv'::text])) THEN 'cv_resume'::text
    WHEN (((metadata -> 'normalized'::text) ->> 'document_type'::text) = ANY (ARRAY['academic paper'::text, 'academic paper|technical report|book|thesis|presentation|manual|other'::text])) THEN 'academic_paper'::text
    WHEN (((metadata -> 'normalized'::text) ->> 'document_type'::text) = 'technical report'::text) THEN 'technical_report'::text
    WHEN (((metadata -> 'normalized'::text) ->> 'document_type'::text) = 'thesis'::text) THEN 'thesis'::text
    WHEN (((metadata -> 'normalized'::text) ->> 'document_type'::text) = 'presentation'::text) THEN 'presentation'::text
    WHEN (((metadata -> 'normalized'::text) ->> 'document_type'::text) = 'manual'::text) THEN 'manual'::text
    WHEN (((metadata -> 'normalized'::text) ->> 'document_type'::text) = ANY (ARRAY['email correspondence'::text, 'email'::text, 'recruitment communication'::text])) THEN 'email_correspondence'::text
    WHEN (((metadata -> 'normalized'::text) ->> 'document_type'::text) = ANY (ARRAY['educational material'::text, 'مذكرة تعليمية'::text])) THEN 'educational_material'::text
    WHEN (((metadata -> 'normalized'::text) ->> 'document_type'::text) = 'contract'::text) THEN 'contract_legal'::text
    WHEN (((metadata -> 'normalized'::text) ->> 'document_type'::text) = 'tax document'::text) THEN 'personal_finance'::text
    WHEN (((metadata -> 'normalized'::text) ->> 'document_type'::text) = 'blog post'::text) THEN 'blog_post'::text
    WHEN (((metadata -> 'normalized'::text) ->> 'document_type'::text) = ANY (ARRAY['technical proposal'::text, 'technical vision document'::text])) THEN 'technical_report'::text
    WHEN (((metadata -> 'normalized'::text) ->> 'document_type'::text) = 'other'::text) THEN 'other'::text
    ELSE NULL::text
END) STORED,
    title_author_tsv tsvector GENERATED ALWAYS AS ((to_tsvector('simple'::regconfig, ((((COALESCE(original_name, ''::text) || ' '::text) || COALESCE(((metadata -> 'normalized'::text) ->> 'title'::text), ((metadata -> 'raw'::text) ->> 'title'::text), ''::text)) || ' '::text) || translate((COALESCE(((metadata -> 'normalized'::text) -> 'authors'::text), ((metadata -> 'raw'::text) -> 'authors'::text), '[]'::jsonb))::text, '[]"'::text, '  '::text))) || to_tsvector('german'::regconfig, ((((COALESCE(original_name, ''::text) || ' '::text) || COALESCE(((metadata -> 'normalized'::text) ->> 'title'::text), ((metadata -> 'raw'::text) ->> 'title'::text), ''::text)) || ' '::text) || translate((COALESCE(((metadata -> 'normalized'::text) -> 'authors'::text), ((metadata -> 'raw'::text) -> 'authors'::text), '[]'::jsonb))::text, '[]"'::text, '  '::text))))) STORED
);


--
-- Name: COLUMN documents.user_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.documents.user_id IS 'Foreign key to auth.users - owner of the document';


--
-- Name: COLUMN documents.zotero_key; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.documents.zotero_key IS 'Unique Zotero item key for sync tracking and duplicate prevention';


--
-- Name: COLUMN documents.document_summary; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.documents.document_summary IS 'LLM-generated summary of document content (200-300 tokens) for semantic search';


--
-- Name: COLUMN documents.summary_embedding; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.documents.summary_embedding IS 'Cohere Multilingual v3 embedding (1024-dim) of document_summary for two-stage retrieval';


--
-- Name: COLUMN documents.metadata; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.documents.metadata IS 'Unified metadata envelope with source, raw, and normalized fields. Supports Zotero, RIS, BibTeX sources.';


--
-- Name: COLUMN documents.doc_category; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.documents.doc_category IS 'Normalized document category for search filtering. Fixed enum: academic_paper, technical_report, cv_resume, presentation, manual, email_correspondence, educational_material, contract_legal, personal_finance, business_finance, blog_post, book, thesis, webpage, other. NULL means unclassified. Populated from metadata.normalized.doc_category (new), metadata.normalized.itemType (Zotero), or metadata.normalized.document_type (legacy).';


--
-- Name: embedding_jobs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.embedding_jobs (
    id uuid DEFAULT extensions.uuid_generate_v4() NOT NULL,
    user_id uuid NOT NULL,
    status text DEFAULT 'pending'::text NOT NULL,
    payload jsonb NOT NULL,
    result jsonb,
    attempts integer DEFAULT 0 NOT NULL,
    error_message text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    started_at timestamp with time zone,
    completed_at timestamp with time zone,
    next_retry_at timestamp with time zone,
    target text DEFAULT 'auto'::text NOT NULL,
    CONSTRAINT embedding_jobs_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'processing'::text, 'completed'::text, 'failed'::text]))),
    CONSTRAINT embedding_jobs_target_check CHECK ((target = ANY (ARRAY['cpu'::text, 'gpu'::text, 'auto'::text]))),
    CONSTRAINT max_attempts CHECK ((attempts <= 3))
);


--
-- Name: TABLE embedding_jobs; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.embedding_jobs IS 'CPU-only embedding job queue using Postgres with FOR UPDATE SKIP LOCKED for exactly-once processing';


--
-- Name: COLUMN embedding_jobs.status; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.embedding_jobs.status IS 'Job status: pending → processing → completed/failed';


--
-- Name: COLUMN embedding_jobs.payload; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.embedding_jobs.payload IS 'Job data: type, texts array, optional document_id/chunk_ids for result linking';


--
-- Name: COLUMN embedding_jobs.result; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.embedding_jobs.result IS 'Embedding vectors (768-dim) and processing metadata';


--
-- Name: COLUMN embedding_jobs.attempts; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.embedding_jobs.attempts IS 'Retry counter (max 3 attempts)';


--
-- Name: COLUMN embedding_jobs.next_retry_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.embedding_jobs.next_retry_at IS 'Exponential backoff: 5s, 25s, 125s delays';


--
-- Name: COLUMN embedding_jobs.target; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.embedding_jobs.target IS 'Embedding service target: cpu (always-on), gpu (on-demand), auto (routing decision at poll time)';


--
-- Name: extension_downloads; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.extension_downloads (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid,
    downloaded_at timestamp with time zone DEFAULT now()
);


--
-- Name: gpu_server_state; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.gpu_server_state (
    id integer NOT NULL,
    status text NOT NULL,
    started_at timestamp with time zone,
    last_job_at timestamp with time zone,
    gpu_needed boolean DEFAULT false,
    updated_at timestamp with time zone DEFAULT now(),
    CONSTRAINT gpu_server_state_status_check CHECK ((status = ANY (ARRAY['stopped'::text, 'starting'::text, 'running'::text, 'stopping'::text])))
);


--
-- Name: TABLE gpu_server_state; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.gpu_server_state IS 'Tracks GPU server lifecycle state for automated startup/shutdown (Task #382)';


--
-- Name: COLUMN gpu_server_state.status; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.gpu_server_state.status IS 'Current server status: stopped, starting, running, stopping';


--
-- Name: COLUMN gpu_server_state.started_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.gpu_server_state.started_at IS 'Timestamp when server was started (for runtime calculation)';


--
-- Name: COLUMN gpu_server_state.last_job_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.gpu_server_state.last_job_at IS 'Timestamp of last GPU job processed (for idle detection)';


--
-- Name: COLUMN gpu_server_state.gpu_needed; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.gpu_server_state.gpu_needed IS 'Flag indicating GPU jobs are waiting (set by CPU worker)';


--
-- Name: gpu_server_state_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.gpu_server_state_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: gpu_server_state_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.gpu_server_state_id_seq OWNED BY public.gpu_server_state.id;


--
-- Name: import_jobs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.import_jobs (
    id uuid DEFAULT extensions.uuid_generate_v4() NOT NULL,
    user_id uuid NOT NULL,
    project_id uuid NOT NULL,
    source text NOT NULL,
    status text DEFAULT 'pending'::text NOT NULL,
    storage_path text NOT NULL,
    file_size bigint NOT NULL,
    total_files integer DEFAULT 0,
    processed_files integer DEFAULT 0,
    successful_files integer DEFAULT 0,
    failed_files integer DEFAULT 0,
    errors jsonb DEFAULT '[]'::jsonb,
    created_at timestamp with time zone DEFAULT now(),
    started_at timestamp with time zone,
    completed_at timestamp with time zone,
    matched_count integer DEFAULT 0,
    unmatched_pdfs integer DEFAULT 0,
    unmatched_metadata integer DEFAULT 0,
    CONSTRAINT import_jobs_source_check CHECK ((source = ANY (ARRAY['generic_zip'::text, 'zotero'::text]))),
    CONSTRAINT import_jobs_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'processing'::text, 'completed'::text, 'failed'::text]))),
    CONSTRAINT valid_file_counts CHECK (((processed_files = (successful_files + failed_files)) AND (processed_files <= total_files)))
);


--
-- Name: TABLE import_jobs; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.import_jobs IS 'Tracks ZIP import jobs with validation and progress counters';


--
-- Name: COLUMN import_jobs.source; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.import_jobs.source IS 'Import source type: generic_zip for file uploads, zotero for Zotero API imports';


--
-- Name: COLUMN import_jobs.status; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.import_jobs.status IS 'Job status: pending → processing → completed/failed';


--
-- Name: COLUMN import_jobs.total_files; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.import_jobs.total_files IS 'Total number of PDF files found in ZIP';


--
-- Name: COLUMN import_jobs.processed_files; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.import_jobs.processed_files IS 'Number of PDFs processed (Step 1: equals total_files after validation)';


--
-- Name: COLUMN import_jobs.successful_files; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.import_jobs.successful_files IS 'Number of PDFs successfully ingested (Step 1: always 0, Step 2: actual count)';


--
-- Name: COLUMN import_jobs.failed_files; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.import_jobs.failed_files IS 'Number of PDFs that failed ingestion (Step 1: always 0, Step 2: actual count)';


--
-- Name: COLUMN import_jobs.errors; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.import_jobs.errors IS 'Array of error objects: [{file: string, error: string}]';


--
-- Name: COLUMN import_jobs.matched_count; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.import_jobs.matched_count IS 'Number of PDFs successfully matched with metadata entries';


--
-- Name: COLUMN import_jobs.unmatched_pdfs; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.import_jobs.unmatched_pdfs IS 'Number of PDFs without matching metadata entries';


--
-- Name: COLUMN import_jobs.unmatched_metadata; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.import_jobs.unmatched_metadata IS 'Number of metadata entries without matching PDFs';


--
-- Name: oauth_access_tokens; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.oauth_access_tokens (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    token_hash text NOT NULL,
    client_id text NOT NULL,
    user_id uuid NOT NULL,
    expires_at timestamp with time zone DEFAULT (now() + '01:00:00'::interval) NOT NULL,
    created_at timestamp with time zone DEFAULT now(),
    CONSTRAINT token_hash_not_empty CHECK ((char_length(token_hash) > 0))
);


--
-- Name: TABLE oauth_access_tokens; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.oauth_access_tokens IS 'OAuth 2.0 access tokens for user-delegated access (Laiers integration) - 1 hour expiry';


--
-- Name: oauth_audit_logs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.oauth_audit_logs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    event_type text NOT NULL,
    client_id text,
    user_id uuid,
    ip_address text,
    user_agent text,
    success boolean NOT NULL,
    error_message text,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: TABLE oauth_audit_logs; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.oauth_audit_logs IS 'OAuth 2.0 audit logs for security monitoring and SOC 2 compliance (RFC 9700)';


--
-- Name: oauth_authorization_codes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.oauth_authorization_codes (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    code text NOT NULL,
    client_id text NOT NULL,
    user_id uuid NOT NULL,
    redirect_uri text NOT NULL,
    expires_at timestamp with time zone DEFAULT (now() + '00:10:00'::interval) NOT NULL,
    used boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now(),
    CONSTRAINT code_not_empty CHECK ((char_length(code) > 0)),
    CONSTRAINT redirect_uri_not_empty CHECK ((char_length(redirect_uri) > 0))
);


--
-- Name: TABLE oauth_authorization_codes; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.oauth_authorization_codes IS 'OAuth 2.0 authorization codes (10 min expiry, single-use)';


--
-- Name: oauth_clients; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.oauth_clients (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    client_id text NOT NULL,
    client_secret_hash text,
    name text NOT NULL,
    redirect_uris text[] DEFAULT '{}'::text[] NOT NULL,
    created_at timestamp with time zone DEFAULT now(),
    grant_types text[] DEFAULT ARRAY['authorization_code'::text],
    token_endpoint_auth_method text DEFAULT 'client_secret_post'::text,
    response_types text[] DEFAULT ARRAY['code'::text],
    CONSTRAINT client_id_length CHECK ((char_length(client_id) >= 8)),
    CONSTRAINT name_not_empty CHECK ((char_length(name) > 0))
);


--
-- Name: TABLE oauth_clients; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.oauth_clients IS 'OAuth 2.0 registered clients for user-delegated access (Laiers integration)';


--
-- Name: COLUMN oauth_clients.client_secret_hash; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.oauth_clients.client_secret_hash IS 'Hashed client secret. NULL for public clients using auth_method: none with PKCE';


--
-- Name: COLUMN oauth_clients.grant_types; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.oauth_clients.grant_types IS 'Allowed grant types for this client';


--
-- Name: COLUMN oauth_clients.token_endpoint_auth_method; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.oauth_clients.token_endpoint_auth_method IS 'Token endpoint authentication method: none, client_secret_post, client_secret_basic';


--
-- Name: COLUMN oauth_clients.response_types; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.oauth_clients.response_types IS 'Allowed response types for this client';


--
-- Name: oauth_refresh_tokens; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.oauth_refresh_tokens (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    token_hash text NOT NULL,
    access_token_id uuid NOT NULL,
    client_id text NOT NULL,
    user_id uuid NOT NULL,
    expires_at timestamp with time zone DEFAULT (now() + '30 days'::interval) NOT NULL,
    revoked boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now(),
    CONSTRAINT refresh_token_hash_not_empty CHECK ((char_length(token_hash) > 0))
);


--
-- Name: TABLE oauth_refresh_tokens; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.oauth_refresh_tokens IS 'OAuth 2.0 refresh tokens (30 day expiry, revokable)';


--
-- Name: projects; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.projects (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    description text,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    user_id uuid
);


--
-- Name: subscription_plans; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.subscription_plans (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    slug text NOT NULL,
    description text,
    fastspring_product_path text,
    price_monthly numeric(10,2) NOT NULL,
    currency text DEFAULT 'USD'::text NOT NULL,
    limits jsonb DEFAULT '{"documents": 100, "searches_per_month": 100, "reranked_searches_per_month": 10}'::jsonb NOT NULL,
    features text[] DEFAULT ARRAY[]::text[],
    is_active boolean DEFAULT true,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    stripe_price_id text,
    stripe_product_id text
);


--
-- Name: TABLE subscription_plans; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.subscription_plans IS 'LemonSqueezy subscription plan definitions with limits and features';


--
-- Name: COLUMN subscription_plans.stripe_price_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.subscription_plans.stripe_price_id IS 'Stripe Price ID (e.g., price_xxx) for monthly recurring billing';


--
-- Name: COLUMN subscription_plans.stripe_product_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.subscription_plans.stripe_product_id IS 'Stripe Product ID (e.g., prod_xxx) for subscription product';


--
-- Name: subscriptions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.subscriptions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    plan_id uuid,
    fastspring_subscription_id text,
    fastspring_account_id text,
    status text DEFAULT 'free'::text NOT NULL,
    billing_email text,
    billing_name text,
    trial_ends_at timestamp with time zone,
    renews_at timestamp with time zone,
    ends_at timestamp with time zone,
    current_usage jsonb DEFAULT '{"period_end": null, "period_start": null, "searches_used": 0, "documents_used": 0, "reranked_searches_used": 0}'::jsonb,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    stripe_customer_id text,
    stripe_subscription_id text,
    stripe_payment_method_id text,
    CONSTRAINT subscriptions_status_check CHECK ((status = ANY (ARRAY['free'::text, 'on_trial'::text, 'active'::text, 'paused'::text, 'past_due'::text, 'unpaid'::text, 'cancelled'::text, 'expired'::text])))
);


--
-- Name: TABLE subscriptions; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.subscriptions IS 'User subscription state synchronized with LemonSqueezy';


--
-- Name: COLUMN subscriptions.status; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.subscriptions.status IS 'Subscription status: free, on_trial, active, paused, past_due, unpaid, cancelled, expired';


--
-- Name: COLUMN subscriptions.current_usage; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.subscriptions.current_usage IS 'Current billing period usage tracking';


--
-- Name: COLUMN subscriptions.stripe_customer_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.subscriptions.stripe_customer_id IS 'Stripe Customer ID for payment management';


--
-- Name: COLUMN subscriptions.stripe_subscription_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.subscriptions.stripe_subscription_id IS 'Stripe Subscription ID for active subscription';


--
-- Name: COLUMN subscriptions.stripe_payment_method_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.subscriptions.stripe_payment_method_id IS 'Default Stripe payment method ID';


--
-- Name: user_consents; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_consents (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    consent_type text NOT NULL,
    consent_given boolean DEFAULT true NOT NULL,
    consent_timestamp timestamp with time zone DEFAULT now() NOT NULL,
    ip_address text,
    user_agent text,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: TABLE user_consents; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.user_consents IS 'Immutable audit trail for user consent records (Terms of Service, Privacy Policy) - GDPR/CCPA compliance';


--
-- Name: webhook_events; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.webhook_events (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    fastspring_event_id text,
    event_name text NOT NULL,
    processed boolean DEFAULT false,
    processing_error text,
    payload jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now(),
    processed_at timestamp with time zone,
    stripe_event_id text
);


--
-- Name: TABLE webhook_events; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.webhook_events IS 'LemonSqueezy webhook events for idempotency and audit trail';


--
-- Name: COLUMN webhook_events.processed; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.webhook_events.processed IS 'Whether the webhook event has been successfully processed';


--
-- Name: COLUMN webhook_events.stripe_event_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.webhook_events.stripe_event_id IS 'Stripe webhook event ID for idempotency (prevents duplicate processing)';


--
-- Name: gpu_server_state id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.gpu_server_state ALTER COLUMN id SET DEFAULT nextval('public.gpu_server_state_id_seq'::regclass);


--
-- Name: api_keys api_keys_key_hash_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.api_keys
    ADD CONSTRAINT api_keys_key_hash_key UNIQUE (key_hash);


--
-- Name: api_keys api_keys_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.api_keys
    ADD CONSTRAINT api_keys_pkey PRIMARY KEY (id);


--
-- Name: document_chunks document_chunks_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.document_chunks
    ADD CONSTRAINT document_chunks_pkey PRIMARY KEY (id);


--
-- Name: document_operations_audit_logs document_operations_audit_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.document_operations_audit_logs
    ADD CONSTRAINT document_operations_audit_logs_pkey PRIMARY KEY (id);


--
-- Name: documents documents_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.documents
    ADD CONSTRAINT documents_pkey PRIMARY KEY (id);


--
-- Name: embedding_jobs embedding_jobs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.embedding_jobs
    ADD CONSTRAINT embedding_jobs_pkey PRIMARY KEY (id);


--
-- Name: extension_downloads extension_downloads_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.extension_downloads
    ADD CONSTRAINT extension_downloads_pkey PRIMARY KEY (id);


--
-- Name: gpu_server_state gpu_server_state_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.gpu_server_state
    ADD CONSTRAINT gpu_server_state_pkey PRIMARY KEY (id);


--
-- Name: import_jobs import_jobs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.import_jobs
    ADD CONSTRAINT import_jobs_pkey PRIMARY KEY (id);


--
-- Name: oauth_access_tokens oauth_access_tokens_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.oauth_access_tokens
    ADD CONSTRAINT oauth_access_tokens_pkey PRIMARY KEY (id);


--
-- Name: oauth_access_tokens oauth_access_tokens_token_hash_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.oauth_access_tokens
    ADD CONSTRAINT oauth_access_tokens_token_hash_key UNIQUE (token_hash);


--
-- Name: oauth_audit_logs oauth_audit_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.oauth_audit_logs
    ADD CONSTRAINT oauth_audit_logs_pkey PRIMARY KEY (id);


--
-- Name: oauth_authorization_codes oauth_authorization_codes_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.oauth_authorization_codes
    ADD CONSTRAINT oauth_authorization_codes_code_key UNIQUE (code);


--
-- Name: oauth_authorization_codes oauth_authorization_codes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.oauth_authorization_codes
    ADD CONSTRAINT oauth_authorization_codes_pkey PRIMARY KEY (id);


--
-- Name: oauth_clients oauth_clients_client_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.oauth_clients
    ADD CONSTRAINT oauth_clients_client_id_key UNIQUE (client_id);


--
-- Name: oauth_clients oauth_clients_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.oauth_clients
    ADD CONSTRAINT oauth_clients_pkey PRIMARY KEY (id);


--
-- Name: oauth_refresh_tokens oauth_refresh_tokens_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.oauth_refresh_tokens
    ADD CONSTRAINT oauth_refresh_tokens_pkey PRIMARY KEY (id);


--
-- Name: oauth_refresh_tokens oauth_refresh_tokens_token_hash_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.oauth_refresh_tokens
    ADD CONSTRAINT oauth_refresh_tokens_token_hash_key UNIQUE (token_hash);


--
-- Name: projects projects_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.projects
    ADD CONSTRAINT projects_pkey PRIMARY KEY (id);


--
-- Name: subscription_plans subscription_plans_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.subscription_plans
    ADD CONSTRAINT subscription_plans_pkey PRIMARY KEY (id);


--
-- Name: subscription_plans subscription_plans_slug_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.subscription_plans
    ADD CONSTRAINT subscription_plans_slug_key UNIQUE (slug);


--
-- Name: subscriptions subscriptions_lemonsqueezy_subscription_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.subscriptions
    ADD CONSTRAINT subscriptions_lemonsqueezy_subscription_id_key UNIQUE (fastspring_subscription_id);


--
-- Name: subscriptions subscriptions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.subscriptions
    ADD CONSTRAINT subscriptions_pkey PRIMARY KEY (id);


--
-- Name: subscriptions subscriptions_stripe_customer_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.subscriptions
    ADD CONSTRAINT subscriptions_stripe_customer_id_key UNIQUE (stripe_customer_id);


--
-- Name: subscriptions subscriptions_stripe_subscription_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.subscriptions
    ADD CONSTRAINT subscriptions_stripe_subscription_id_key UNIQUE (stripe_subscription_id);


--
-- Name: subscriptions subscriptions_user_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.subscriptions
    ADD CONSTRAINT subscriptions_user_id_key UNIQUE (user_id);


--
-- Name: user_consents user_consents_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_consents
    ADD CONSTRAINT user_consents_pkey PRIMARY KEY (id);


--
-- Name: webhook_events webhook_events_lemonsqueezy_event_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.webhook_events
    ADD CONSTRAINT webhook_events_lemonsqueezy_event_id_key UNIQUE (fastspring_event_id);


--
-- Name: webhook_events webhook_events_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.webhook_events
    ADD CONSTRAINT webhook_events_pkey PRIMARY KEY (id);


--
-- Name: webhook_events webhook_events_stripe_event_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.webhook_events
    ADD CONSTRAINT webhook_events_stripe_event_id_key UNIQUE (stripe_event_id);


--
-- Name: document_chunks_document_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX document_chunks_document_id_idx ON public.document_chunks USING btree (document_id);


--
-- Name: documents_project_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX documents_project_id_idx ON public.documents USING btree (project_id);


--
-- Name: idx_api_keys_key_hash; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_api_keys_key_hash ON public.api_keys USING btree (key_hash);


--
-- Name: idx_api_keys_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_api_keys_user_id ON public.api_keys USING btree (user_id);


--
-- Name: idx_doc_audit_created_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_doc_audit_created_at ON public.document_operations_audit_logs USING btree (created_at DESC);


--
-- Name: idx_doc_audit_document_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_doc_audit_document_id ON public.document_operations_audit_logs USING btree (document_id);


--
-- Name: idx_doc_audit_event_type; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_doc_audit_event_type ON public.document_operations_audit_logs USING btree (event_type);


--
-- Name: idx_doc_audit_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_doc_audit_user_id ON public.document_operations_audit_logs USING btree (user_id);


--
-- Name: idx_document_chunks_content_tsv; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_document_chunks_content_tsv ON public.document_chunks USING gin (content_tsv);


--
-- Name: idx_document_chunks_embedding; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_document_chunks_embedding ON public.document_chunks USING hnsw (embedding public.vector_cosine_ops) WITH (m='16', ef_construction='64');


--
-- Name: idx_document_chunks_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_document_chunks_user_id ON public.document_chunks USING btree (user_id);


--
-- Name: idx_documents_doc_category; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_documents_doc_category ON public.documents USING btree (doc_category) WHERE (doc_category IS NOT NULL);


--
-- Name: idx_documents_document_summary_tsv; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_documents_document_summary_tsv ON public.documents USING gin (document_summary_tsv);


--
-- Name: idx_documents_metadata_gin; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_documents_metadata_gin ON public.documents USING gin (metadata);


--
-- Name: idx_documents_metadata_source; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_documents_metadata_source ON public.documents USING btree (((metadata ->> 'source'::text)));


--
-- Name: idx_documents_project_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_documents_project_id ON public.documents USING btree (project_id);


--
-- Name: idx_documents_summary_embedding; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_documents_summary_embedding ON public.documents USING hnsw (summary_embedding public.vector_cosine_ops) WITH (m='16', ef_construction='64');


--
-- Name: idx_documents_title_author_tsv; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_documents_title_author_tsv ON public.documents USING gin (title_author_tsv);


--
-- Name: idx_documents_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_documents_user_id ON public.documents USING btree (user_id);


--
-- Name: idx_downloads_user; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_downloads_user ON public.extension_downloads USING btree (user_id);


--
-- Name: idx_embedding_jobs_retry; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_embedding_jobs_retry ON public.embedding_jobs USING btree (next_retry_at) WHERE ((status = 'failed'::text) AND (attempts < 3));


--
-- Name: idx_embedding_jobs_status_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_embedding_jobs_status_created ON public.embedding_jobs USING btree (status, created_at) WHERE (status = ANY (ARRAY['pending'::text, 'processing'::text]));


--
-- Name: idx_embedding_jobs_target_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_embedding_jobs_target_status ON public.embedding_jobs USING btree (target, status, created_at) WHERE (status = ANY (ARRAY['pending'::text, 'processing'::text, 'failed'::text]));


--
-- Name: INDEX idx_embedding_jobs_target_status; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON INDEX public.idx_embedding_jobs_target_status IS 'Optimizes worker polling queries filtering by target and status';


--
-- Name: idx_embedding_jobs_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_embedding_jobs_user_id ON public.embedding_jobs USING btree (user_id, created_at DESC);


--
-- Name: idx_gpu_server_state_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_gpu_server_state_status ON public.gpu_server_state USING btree (status);


--
-- Name: idx_import_jobs_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_import_jobs_status ON public.import_jobs USING btree (status) WHERE (status = ANY (ARRAY['pending'::text, 'processing'::text]));


--
-- Name: idx_import_jobs_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_import_jobs_user_id ON public.import_jobs USING btree (user_id, created_at DESC);


--
-- Name: idx_oauth_access_tokens_expires_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_oauth_access_tokens_expires_at ON public.oauth_access_tokens USING btree (expires_at);


--
-- Name: idx_oauth_access_tokens_hash; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_oauth_access_tokens_hash ON public.oauth_access_tokens USING btree (token_hash);


--
-- Name: idx_oauth_audit_client_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_oauth_audit_client_id ON public.oauth_audit_logs USING btree (client_id);


--
-- Name: idx_oauth_audit_created_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_oauth_audit_created_at ON public.oauth_audit_logs USING btree (created_at);


--
-- Name: idx_oauth_audit_event_type; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_oauth_audit_event_type ON public.oauth_audit_logs USING btree (event_type);


--
-- Name: idx_oauth_audit_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_oauth_audit_user_id ON public.oauth_audit_logs USING btree (user_id);


--
-- Name: idx_oauth_auth_codes_code; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_oauth_auth_codes_code ON public.oauth_authorization_codes USING btree (code);


--
-- Name: idx_oauth_auth_codes_expires_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_oauth_auth_codes_expires_at ON public.oauth_authorization_codes USING btree (expires_at);


--
-- Name: idx_oauth_refresh_tokens_access_token_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_oauth_refresh_tokens_access_token_id ON public.oauth_refresh_tokens USING btree (access_token_id);


--
-- Name: idx_oauth_refresh_tokens_expires_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_oauth_refresh_tokens_expires_at ON public.oauth_refresh_tokens USING btree (expires_at);


--
-- Name: idx_oauth_refresh_tokens_hash; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_oauth_refresh_tokens_hash ON public.oauth_refresh_tokens USING btree (token_hash);


--
-- Name: idx_projects_created_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_projects_created_at ON public.projects USING btree (created_at);


--
-- Name: idx_projects_user_name_unique; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX idx_projects_user_name_unique ON public.projects USING btree (user_id, name);


--
-- Name: idx_subscription_plans_slug; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_subscription_plans_slug ON public.subscription_plans USING btree (slug);


--
-- Name: idx_subscriptions_ls_subscription_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_subscriptions_ls_subscription_id ON public.subscriptions USING btree (fastspring_subscription_id);


--
-- Name: idx_subscriptions_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_subscriptions_status ON public.subscriptions USING btree (status);


--
-- Name: idx_subscriptions_stripe_customer_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_subscriptions_stripe_customer_id ON public.subscriptions USING btree (stripe_customer_id);


--
-- Name: idx_subscriptions_stripe_subscription_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_subscriptions_stripe_subscription_id ON public.subscriptions USING btree (stripe_subscription_id);


--
-- Name: idx_subscriptions_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_subscriptions_user_id ON public.subscriptions USING btree (user_id);


--
-- Name: idx_user_consents_type; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_user_consents_type ON public.user_consents USING btree (consent_type);


--
-- Name: idx_user_consents_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_user_consents_user_id ON public.user_consents USING btree (user_id);


--
-- Name: idx_user_zotero_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX idx_user_zotero_key ON public.documents USING btree (user_id, zotero_key) WHERE (zotero_key IS NOT NULL);


--
-- Name: INDEX idx_user_zotero_key; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON INDEX public.idx_user_zotero_key IS 'Ensures no duplicate Zotero items per user, allows NULL for non-Zotero documents';


--
-- Name: idx_webhook_events_event_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_webhook_events_event_id ON public.webhook_events USING btree (fastspring_event_id);


--
-- Name: idx_webhook_events_event_name; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_webhook_events_event_name ON public.webhook_events USING btree (event_name);


--
-- Name: idx_webhook_events_processed; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_webhook_events_processed ON public.webhook_events USING btree (processed);


--
-- Name: idx_webhook_events_stripe_event_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_webhook_events_stripe_event_id ON public.webhook_events USING btree (stripe_event_id);


--
-- Name: projects_user_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX projects_user_id_idx ON public.projects USING btree (user_id);


--
-- Name: document_chunks tsvector_update_trigger; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER tsvector_update_trigger BEFORE INSERT OR UPDATE OF content ON public.document_chunks FOR EACH ROW EXECUTE FUNCTION public.document_chunks_content_tsv_trigger();


--
-- Name: projects update_projects_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER update_projects_updated_at BEFORE UPDATE ON public.projects FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: subscription_plans update_subscription_plans_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER update_subscription_plans_updated_at BEFORE UPDATE ON public.subscription_plans FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: subscriptions update_subscriptions_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER update_subscriptions_updated_at BEFORE UPDATE ON public.subscriptions FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: api_keys api_keys_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.api_keys
    ADD CONSTRAINT api_keys_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: document_chunks document_chunks_document_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.document_chunks
    ADD CONSTRAINT document_chunks_document_id_fkey FOREIGN KEY (document_id) REFERENCES public.documents(id) ON DELETE CASCADE;


--
-- Name: document_chunks document_chunks_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.document_chunks
    ADD CONSTRAINT document_chunks_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: document_operations_audit_logs document_operations_audit_logs_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.document_operations_audit_logs
    ADD CONSTRAINT document_operations_audit_logs_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: documents documents_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.documents
    ADD CONSTRAINT documents_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE CASCADE;


--
-- Name: documents documents_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.documents
    ADD CONSTRAINT documents_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: embedding_jobs embedding_jobs_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.embedding_jobs
    ADD CONSTRAINT embedding_jobs_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: extension_downloads extension_downloads_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.extension_downloads
    ADD CONSTRAINT extension_downloads_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id);


--
-- Name: oauth_authorization_codes fk_client; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.oauth_authorization_codes
    ADD CONSTRAINT fk_client FOREIGN KEY (client_id) REFERENCES public.oauth_clients(client_id) ON DELETE CASCADE;


--
-- Name: oauth_access_tokens fk_client_access; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.oauth_access_tokens
    ADD CONSTRAINT fk_client_access FOREIGN KEY (client_id) REFERENCES public.oauth_clients(client_id) ON DELETE CASCADE;


--
-- Name: oauth_refresh_tokens fk_client_refresh; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.oauth_refresh_tokens
    ADD CONSTRAINT fk_client_refresh FOREIGN KEY (client_id) REFERENCES public.oauth_clients(client_id) ON DELETE CASCADE;


--
-- Name: import_jobs import_jobs_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.import_jobs
    ADD CONSTRAINT import_jobs_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE CASCADE;


--
-- Name: import_jobs import_jobs_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.import_jobs
    ADD CONSTRAINT import_jobs_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: oauth_access_tokens oauth_access_tokens_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.oauth_access_tokens
    ADD CONSTRAINT oauth_access_tokens_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: oauth_audit_logs oauth_audit_logs_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.oauth_audit_logs
    ADD CONSTRAINT oauth_audit_logs_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: oauth_authorization_codes oauth_authorization_codes_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.oauth_authorization_codes
    ADD CONSTRAINT oauth_authorization_codes_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: oauth_refresh_tokens oauth_refresh_tokens_access_token_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.oauth_refresh_tokens
    ADD CONSTRAINT oauth_refresh_tokens_access_token_id_fkey FOREIGN KEY (access_token_id) REFERENCES public.oauth_access_tokens(id) ON DELETE CASCADE;


--
-- Name: oauth_refresh_tokens oauth_refresh_tokens_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.oauth_refresh_tokens
    ADD CONSTRAINT oauth_refresh_tokens_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: projects projects_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.projects
    ADD CONSTRAINT projects_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: subscriptions subscriptions_plan_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.subscriptions
    ADD CONSTRAINT subscriptions_plan_id_fkey FOREIGN KEY (plan_id) REFERENCES public.subscription_plans(id) ON DELETE SET NULL;


--
-- Name: subscriptions subscriptions_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.subscriptions
    ADD CONSTRAINT subscriptions_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: user_consents user_consents_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_consents
    ADD CONSTRAINT user_consents_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: subscription_plans Anyone can view active subscription plans; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Anyone can view active subscription plans" ON public.subscription_plans FOR SELECT TO authenticated USING ((is_active = true));


--
-- Name: subscriptions Service role can manage all subscriptions; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Service role can manage all subscriptions" ON public.subscriptions TO service_role USING (true) WITH CHECK (true);


--
-- Name: subscription_plans Service role can manage subscription plans; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Service role can manage subscription plans" ON public.subscription_plans TO service_role USING (true) WITH CHECK (true);


--
-- Name: webhook_events Service role can manage webhook events; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Service role can manage webhook events" ON public.webhook_events TO service_role USING (true) WITH CHECK (true);


--
-- Name: api_keys Users can create own API keys; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can create own API keys" ON public.api_keys FOR INSERT WITH CHECK ((auth.uid() = user_id));


--
-- Name: subscriptions Users can create their own subscription; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can create their own subscription" ON public.subscriptions FOR INSERT TO authenticated WITH CHECK ((auth.uid() = user_id));


--
-- Name: api_keys Users can delete own API keys; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can delete own API keys" ON public.api_keys FOR DELETE USING ((auth.uid() = user_id));


--
-- Name: import_jobs Users can insert their own import jobs; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can insert their own import jobs" ON public.import_jobs FOR INSERT WITH CHECK ((auth.uid() = user_id));


--
-- Name: import_jobs Users can update their own import jobs; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can update their own import jobs" ON public.import_jobs FOR UPDATE USING ((auth.uid() = user_id));


--
-- Name: api_keys Users can view own API keys; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can view own API keys" ON public.api_keys FOR SELECT USING ((auth.uid() = user_id));


--
-- Name: user_consents Users can view own consents; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can view own consents" ON public.user_consents FOR SELECT USING ((auth.uid() = user_id));


--
-- Name: extension_downloads Users can view their own downloads; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can view their own downloads" ON public.extension_downloads FOR SELECT USING ((auth.uid() = user_id));


--
-- Name: embedding_jobs Users can view their own embedding jobs; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can view their own embedding jobs" ON public.embedding_jobs FOR SELECT USING ((auth.uid() = user_id));


--
-- Name: import_jobs Users can view their own import jobs; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can view their own import jobs" ON public.import_jobs FOR SELECT USING ((auth.uid() = user_id));


--
-- Name: subscriptions Users can view their own subscription; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can view their own subscription" ON public.subscriptions FOR SELECT TO authenticated USING ((auth.uid() = user_id));


--
-- Name: api_keys; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.api_keys ENABLE ROW LEVEL SECURITY;

--
-- Name: document_chunks; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.document_chunks ENABLE ROW LEVEL SECURITY;

--
-- Name: documents; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;

--
-- Name: embedding_jobs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.embedding_jobs ENABLE ROW LEVEL SECURITY;

--
-- Name: extension_downloads; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.extension_downloads ENABLE ROW LEVEL SECURITY;

--
-- Name: import_jobs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.import_jobs ENABLE ROW LEVEL SECURITY;

--
-- Name: oauth_clients; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.oauth_clients ENABLE ROW LEVEL SECURITY;

--
-- Name: oauth_clients oauth_clients_public_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY oauth_clients_public_read ON public.oauth_clients FOR SELECT USING (true);


--
-- Name: projects; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;

--
-- Name: projects projects_delete_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY projects_delete_policy ON public.projects FOR DELETE USING ((user_id = auth.uid()));


--
-- Name: projects projects_insert_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY projects_insert_policy ON public.projects FOR INSERT WITH CHECK ((user_id = auth.uid()));


--
-- Name: projects projects_select_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY projects_select_policy ON public.projects FOR SELECT USING ((user_id = auth.uid()));


--
-- Name: projects projects_update_policy; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY projects_update_policy ON public.projects FOR UPDATE USING ((user_id = auth.uid())) WITH CHECK ((user_id = auth.uid()));


--
-- Name: subscription_plans; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.subscription_plans ENABLE ROW LEVEL SECURITY;

--
-- Name: subscriptions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;

--
-- Name: user_consents; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.user_consents ENABLE ROW LEVEL SECURITY;

--
-- Name: document_chunks users_delete_own_chunks; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY users_delete_own_chunks ON public.document_chunks FOR DELETE TO authenticated USING ((user_id = auth.uid()));


--
-- Name: documents users_delete_own_documents; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY users_delete_own_documents ON public.documents FOR DELETE TO authenticated USING ((user_id = auth.uid()));


--
-- Name: document_chunks users_insert_own_chunks; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY users_insert_own_chunks ON public.document_chunks FOR INSERT TO authenticated WITH CHECK ((user_id = auth.uid()));


--
-- Name: documents users_insert_own_documents; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY users_insert_own_documents ON public.documents FOR INSERT TO authenticated WITH CHECK ((user_id = auth.uid()));


--
-- Name: document_chunks users_select_own_chunks; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY users_select_own_chunks ON public.document_chunks FOR SELECT TO authenticated USING ((user_id = auth.uid()));


--
-- Name: documents users_select_own_documents; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY users_select_own_documents ON public.documents FOR SELECT TO authenticated USING ((user_id = auth.uid()));


--
-- Name: document_chunks users_update_own_chunks; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY users_update_own_chunks ON public.document_chunks FOR UPDATE TO authenticated USING ((user_id = auth.uid())) WITH CHECK ((user_id = auth.uid()));


--
-- Name: documents users_update_own_documents; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY users_update_own_documents ON public.documents FOR UPDATE TO authenticated USING ((user_id = auth.uid())) WITH CHECK ((user_id = auth.uid()));


--
-- Name: webhook_events; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.webhook_events ENABLE ROW LEVEL SECURITY;

--
-- Name: SCHEMA public; Type: ACL; Schema: -; Owner: -
--

GRANT USAGE ON SCHEMA public TO postgres;
GRANT USAGE ON SCHEMA public TO anon;
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT USAGE ON SCHEMA public TO service_role;


--
-- Name: FUNCTION bulk_update_chunk_embeddings(p_chunk_ids uuid[], p_embeddings jsonb, p_user_id uuid); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION public.bulk_update_chunk_embeddings(p_chunk_ids uuid[], p_embeddings jsonb, p_user_id uuid) TO anon;
GRANT ALL ON FUNCTION public.bulk_update_chunk_embeddings(p_chunk_ids uuid[], p_embeddings jsonb, p_user_id uuid) TO authenticated;
GRANT ALL ON FUNCTION public.bulk_update_chunk_embeddings(p_chunk_ids uuid[], p_embeddings jsonb, p_user_id uuid) TO service_role;


--
-- Name: FUNCTION clean_expired_oauth_tokens(); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION public.clean_expired_oauth_tokens() TO anon;
GRANT ALL ON FUNCTION public.clean_expired_oauth_tokens() TO authenticated;
GRANT ALL ON FUNCTION public.clean_expired_oauth_tokens() TO service_role;


--
-- Name: FUNCTION clean_old_document_audit_logs(); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION public.clean_old_document_audit_logs() TO anon;
GRANT ALL ON FUNCTION public.clean_old_document_audit_logs() TO authenticated;
GRANT ALL ON FUNCTION public.clean_old_document_audit_logs() TO service_role;


--
-- Name: FUNCTION clean_old_embedding_jobs(); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION public.clean_old_embedding_jobs() TO anon;
GRANT ALL ON FUNCTION public.clean_old_embedding_jobs() TO authenticated;
GRANT ALL ON FUNCTION public.clean_old_embedding_jobs() TO service_role;


--
-- Name: FUNCTION clean_old_oauth_audit_logs(); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION public.clean_old_oauth_audit_logs() TO anon;
GRANT ALL ON FUNCTION public.clean_old_oauth_audit_logs() TO authenticated;
GRANT ALL ON FUNCTION public.clean_old_oauth_audit_logs() TO service_role;


--
-- Name: FUNCTION cleanup_expired_sessions(); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION public.cleanup_expired_sessions() TO anon;
GRANT ALL ON FUNCTION public.cleanup_expired_sessions() TO authenticated;
GRANT ALL ON FUNCTION public.cleanup_expired_sessions() TO service_role;


--
-- Name: FUNCTION create_free_subscription_on_email_confirmation(); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION public.create_free_subscription_on_email_confirmation() TO anon;
GRANT ALL ON FUNCTION public.create_free_subscription_on_email_confirmation() TO authenticated;
GRANT ALL ON FUNCTION public.create_free_subscription_on_email_confirmation() TO service_role;


--
-- Name: FUNCTION document_chunks_content_tsv_trigger(); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION public.document_chunks_content_tsv_trigger() TO anon;
GRANT ALL ON FUNCTION public.document_chunks_content_tsv_trigger() TO authenticated;
GRANT ALL ON FUNCTION public.document_chunks_content_tsv_trigger() TO service_role;


--
-- Name: FUNCTION get_next_embedding_job(target_filter text); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION public.get_next_embedding_job(target_filter text) TO anon;
GRANT ALL ON FUNCTION public.get_next_embedding_job(target_filter text) TO authenticated;
GRANT ALL ON FUNCTION public.get_next_embedding_job(target_filter text) TO service_role;


--
-- Name: FUNCTION get_nextauth_user_id(); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION public.get_nextauth_user_id() TO anon;
GRANT ALL ON FUNCTION public.get_nextauth_user_id() TO authenticated;
GRANT ALL ON FUNCTION public.get_nextauth_user_id() TO service_role;


--
-- Name: FUNCTION hybrid_document_search(query_embedding public.vector, user_id_param uuid, similarity_threshold double precision, match_count integer, project_ids_param uuid[], date_range_param jsonb, explicit_doc_reference text); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION public.hybrid_document_search(query_embedding public.vector, user_id_param uuid, similarity_threshold double precision, match_count integer, project_ids_param uuid[], date_range_param jsonb, explicit_doc_reference text) TO anon;
GRANT ALL ON FUNCTION public.hybrid_document_search(query_embedding public.vector, user_id_param uuid, similarity_threshold double precision, match_count integer, project_ids_param uuid[], date_range_param jsonb, explicit_doc_reference text) TO authenticated;
GRANT ALL ON FUNCTION public.hybrid_document_search(query_embedding public.vector, user_id_param uuid, similarity_threshold double precision, match_count integer, project_ids_param uuid[], date_range_param jsonb, explicit_doc_reference text) TO service_role;


--
-- Name: FUNCTION hybrid_search(query_text text, query_embedding public.vector, user_id_param uuid, similarity_threshold double precision, keyword_limit integer, match_count integer, project_ids_param uuid[], date_range_param jsonb, document_ids_filter uuid[], keyword_query text, basket_guarantee boolean); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION public.hybrid_search(query_text text, query_embedding public.vector, user_id_param uuid, similarity_threshold double precision, keyword_limit integer, match_count integer, project_ids_param uuid[], date_range_param jsonb, document_ids_filter uuid[], keyword_query text, basket_guarantee boolean) TO anon;
GRANT ALL ON FUNCTION public.hybrid_search(query_text text, query_embedding public.vector, user_id_param uuid, similarity_threshold double precision, keyword_limit integer, match_count integer, project_ids_param uuid[], date_range_param jsonb, document_ids_filter uuid[], keyword_query text, basket_guarantee boolean) TO authenticated;
GRANT ALL ON FUNCTION public.hybrid_search(query_text text, query_embedding public.vector, user_id_param uuid, similarity_threshold double precision, keyword_limit integer, match_count integer, project_ids_param uuid[], date_range_param jsonb, document_ids_filter uuid[], keyword_query text, basket_guarantee boolean) TO service_role;


--
-- Name: FUNCTION hybrid_search_backup(query_text text, query_embedding public.vector, user_id_param uuid, similarity_threshold double precision, keyword_limit integer, match_count integer, project_ids_param uuid[]); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION public.hybrid_search_backup(query_text text, query_embedding public.vector, user_id_param uuid, similarity_threshold double precision, keyword_limit integer, match_count integer, project_ids_param uuid[]) TO anon;
GRANT ALL ON FUNCTION public.hybrid_search_backup(query_text text, query_embedding public.vector, user_id_param uuid, similarity_threshold double precision, keyword_limit integer, match_count integer, project_ids_param uuid[]) TO authenticated;
GRANT ALL ON FUNCTION public.hybrid_search_backup(query_text text, query_embedding public.vector, user_id_param uuid, similarity_threshold double precision, keyword_limit integer, match_count integer, project_ids_param uuid[]) TO service_role;


--
-- Name: FUNCTION hybrid_search_backup_20062026(query_text text, query_embedding public.vector, user_id_param uuid, similarity_threshold double precision, keyword_limit integer, match_count integer, project_ids_param uuid[], date_range_param jsonb); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION public.hybrid_search_backup_20062026(query_text text, query_embedding public.vector, user_id_param uuid, similarity_threshold double precision, keyword_limit integer, match_count integer, project_ids_param uuid[], date_range_param jsonb) TO anon;
GRANT ALL ON FUNCTION public.hybrid_search_backup_20062026(query_text text, query_embedding public.vector, user_id_param uuid, similarity_threshold double precision, keyword_limit integer, match_count integer, project_ids_param uuid[], date_range_param jsonb) TO authenticated;
GRANT ALL ON FUNCTION public.hybrid_search_backup_20062026(query_text text, query_embedding public.vector, user_id_param uuid, similarity_threshold double precision, keyword_limit integer, match_count integer, project_ids_param uuid[], date_range_param jsonb) TO service_role;


--
-- Name: FUNCTION insert_oauth_access_token(p_token text, p_client_id text, p_user_id uuid); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION public.insert_oauth_access_token(p_token text, p_client_id text, p_user_id uuid) TO anon;
GRANT ALL ON FUNCTION public.insert_oauth_access_token(p_token text, p_client_id text, p_user_id uuid) TO authenticated;
GRANT ALL ON FUNCTION public.insert_oauth_access_token(p_token text, p_client_id text, p_user_id uuid) TO service_role;


--
-- Name: FUNCTION insert_oauth_refresh_token(p_token text, p_access_token_id uuid, p_client_id text, p_user_id uuid); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION public.insert_oauth_refresh_token(p_token text, p_access_token_id uuid, p_client_id text, p_user_id uuid) TO anon;
GRANT ALL ON FUNCTION public.insert_oauth_refresh_token(p_token text, p_access_token_id uuid, p_client_id text, p_user_id uuid) TO authenticated;
GRANT ALL ON FUNCTION public.insert_oauth_refresh_token(p_token text, p_access_token_id uuid, p_client_id text, p_user_id uuid) TO service_role;


--
-- Name: FUNCTION is_current_user(check_user_id uuid); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION public.is_current_user(check_user_id uuid) TO anon;
GRANT ALL ON FUNCTION public.is_current_user(check_user_id uuid) TO authenticated;
GRANT ALL ON FUNCTION public.is_current_user(check_user_id uuid) TO service_role;


--
-- Name: FUNCTION merge_document_metadata(doc_id uuid, new_metadata jsonb); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION public.merge_document_metadata(doc_id uuid, new_metadata jsonb) TO anon;
GRANT ALL ON FUNCTION public.merge_document_metadata(doc_id uuid, new_metadata jsonb) TO authenticated;
GRANT ALL ON FUNCTION public.merge_document_metadata(doc_id uuid, new_metadata jsonb) TO service_role;


--
-- Name: FUNCTION similarity_search(query_embedding public.vector, user_id_param uuid, similarity_threshold double precision, match_count integer, project_ids_param uuid[], document_ids_filter uuid[], date_range_param jsonb); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION public.similarity_search(query_embedding public.vector, user_id_param uuid, similarity_threshold double precision, match_count integer, project_ids_param uuid[], document_ids_filter uuid[], date_range_param jsonb) TO anon;
GRANT ALL ON FUNCTION public.similarity_search(query_embedding public.vector, user_id_param uuid, similarity_threshold double precision, match_count integer, project_ids_param uuid[], document_ids_filter uuid[], date_range_param jsonb) TO authenticated;
GRANT ALL ON FUNCTION public.similarity_search(query_embedding public.vector, user_id_param uuid, similarity_threshold double precision, match_count integer, project_ids_param uuid[], document_ids_filter uuid[], date_range_param jsonb) TO service_role;


--
-- Name: FUNCTION summary_similarity_search(query_embedding public.vector, user_id_param uuid, similarity_threshold double precision, match_count integer, project_ids_param uuid[], date_range_param jsonb); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION public.summary_similarity_search(query_embedding public.vector, user_id_param uuid, similarity_threshold double precision, match_count integer, project_ids_param uuid[], date_range_param jsonb) TO anon;
GRANT ALL ON FUNCTION public.summary_similarity_search(query_embedding public.vector, user_id_param uuid, similarity_threshold double precision, match_count integer, project_ids_param uuid[], date_range_param jsonb) TO authenticated;
GRANT ALL ON FUNCTION public.summary_similarity_search(query_embedding public.vector, user_id_param uuid, similarity_threshold double precision, match_count integer, project_ids_param uuid[], date_range_param jsonb) TO service_role;


--
-- Name: FUNCTION update_updated_at_column(); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION public.update_updated_at_column() TO anon;
GRANT ALL ON FUNCTION public.update_updated_at_column() TO authenticated;
GRANT ALL ON FUNCTION public.update_updated_at_column() TO service_role;


--
-- Name: FUNCTION validate_oauth_access_token(p_token text); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION public.validate_oauth_access_token(p_token text) TO anon;
GRANT ALL ON FUNCTION public.validate_oauth_access_token(p_token text) TO authenticated;
GRANT ALL ON FUNCTION public.validate_oauth_access_token(p_token text) TO service_role;


--
-- Name: FUNCTION validate_oauth_client(p_client_id text, p_client_secret text); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION public.validate_oauth_client(p_client_id text, p_client_secret text) TO anon;
GRANT ALL ON FUNCTION public.validate_oauth_client(p_client_id text, p_client_secret text) TO authenticated;
GRANT ALL ON FUNCTION public.validate_oauth_client(p_client_id text, p_client_secret text) TO service_role;


--
-- Name: FUNCTION validate_oauth_refresh_token(p_token text); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION public.validate_oauth_refresh_token(p_token text) TO anon;
GRANT ALL ON FUNCTION public.validate_oauth_refresh_token(p_token text) TO authenticated;
GRANT ALL ON FUNCTION public.validate_oauth_refresh_token(p_token text) TO service_role;


--
-- Name: TABLE api_keys; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.api_keys TO anon;
GRANT ALL ON TABLE public.api_keys TO authenticated;
GRANT ALL ON TABLE public.api_keys TO service_role;


--
-- Name: TABLE document_chunks; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.document_chunks TO anon;
GRANT ALL ON TABLE public.document_chunks TO authenticated;
GRANT ALL ON TABLE public.document_chunks TO service_role;


--
-- Name: TABLE document_operations_audit_logs; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.document_operations_audit_logs TO anon;
GRANT ALL ON TABLE public.document_operations_audit_logs TO authenticated;
GRANT ALL ON TABLE public.document_operations_audit_logs TO service_role;


--
-- Name: TABLE documents; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.documents TO anon;
GRANT ALL ON TABLE public.documents TO authenticated;
GRANT ALL ON TABLE public.documents TO service_role;


--
-- Name: TABLE embedding_jobs; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.embedding_jobs TO anon;
GRANT ALL ON TABLE public.embedding_jobs TO authenticated;
GRANT ALL ON TABLE public.embedding_jobs TO service_role;


--
-- Name: TABLE extension_downloads; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.extension_downloads TO anon;
GRANT ALL ON TABLE public.extension_downloads TO authenticated;
GRANT ALL ON TABLE public.extension_downloads TO service_role;


--
-- Name: TABLE gpu_server_state; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.gpu_server_state TO anon;
GRANT ALL ON TABLE public.gpu_server_state TO authenticated;
GRANT ALL ON TABLE public.gpu_server_state TO service_role;


--
-- Name: SEQUENCE gpu_server_state_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON SEQUENCE public.gpu_server_state_id_seq TO anon;
GRANT ALL ON SEQUENCE public.gpu_server_state_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.gpu_server_state_id_seq TO service_role;


--
-- Name: TABLE import_jobs; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.import_jobs TO anon;
GRANT ALL ON TABLE public.import_jobs TO authenticated;
GRANT ALL ON TABLE public.import_jobs TO service_role;


--
-- Name: TABLE oauth_access_tokens; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.oauth_access_tokens TO anon;
GRANT ALL ON TABLE public.oauth_access_tokens TO authenticated;
GRANT ALL ON TABLE public.oauth_access_tokens TO service_role;


--
-- Name: TABLE oauth_audit_logs; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.oauth_audit_logs TO anon;
GRANT ALL ON TABLE public.oauth_audit_logs TO authenticated;
GRANT ALL ON TABLE public.oauth_audit_logs TO service_role;


--
-- Name: TABLE oauth_authorization_codes; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.oauth_authorization_codes TO anon;
GRANT ALL ON TABLE public.oauth_authorization_codes TO authenticated;
GRANT ALL ON TABLE public.oauth_authorization_codes TO service_role;


--
-- Name: TABLE oauth_clients; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.oauth_clients TO anon;
GRANT ALL ON TABLE public.oauth_clients TO authenticated;
GRANT ALL ON TABLE public.oauth_clients TO service_role;


--
-- Name: TABLE oauth_refresh_tokens; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.oauth_refresh_tokens TO anon;
GRANT ALL ON TABLE public.oauth_refresh_tokens TO authenticated;
GRANT ALL ON TABLE public.oauth_refresh_tokens TO service_role;


--
-- Name: TABLE projects; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.projects TO anon;
GRANT ALL ON TABLE public.projects TO authenticated;
GRANT ALL ON TABLE public.projects TO service_role;


--
-- Name: TABLE subscription_plans; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.subscription_plans TO anon;
GRANT ALL ON TABLE public.subscription_plans TO authenticated;
GRANT ALL ON TABLE public.subscription_plans TO service_role;


--
-- Name: TABLE subscriptions; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.subscriptions TO anon;
GRANT ALL ON TABLE public.subscriptions TO authenticated;
GRANT ALL ON TABLE public.subscriptions TO service_role;


--
-- Name: TABLE user_consents; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.user_consents TO anon;
GRANT ALL ON TABLE public.user_consents TO authenticated;
GRANT ALL ON TABLE public.user_consents TO service_role;


--
-- Name: TABLE webhook_events; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.webhook_events TO anon;
GRANT ALL ON TABLE public.webhook_events TO authenticated;
GRANT ALL ON TABLE public.webhook_events TO service_role;


--
-- Name: DEFAULT PRIVILEGES FOR SEQUENCES; Type: DEFAULT ACL; Schema: public; Owner: -
--

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON SEQUENCES TO postgres;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON SEQUENCES TO anon;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON SEQUENCES TO authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON SEQUENCES TO service_role;


--
-- Name: DEFAULT PRIVILEGES FOR SEQUENCES; Type: DEFAULT ACL; Schema: public; Owner: -
--

ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON SEQUENCES TO postgres;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON SEQUENCES TO anon;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON SEQUENCES TO authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON SEQUENCES TO service_role;


--
-- Name: DEFAULT PRIVILEGES FOR FUNCTIONS; Type: DEFAULT ACL; Schema: public; Owner: -
--

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON FUNCTIONS TO postgres;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON FUNCTIONS TO anon;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON FUNCTIONS TO authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON FUNCTIONS TO service_role;


--
-- Name: DEFAULT PRIVILEGES FOR FUNCTIONS; Type: DEFAULT ACL; Schema: public; Owner: -
--

ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON FUNCTIONS TO postgres;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON FUNCTIONS TO anon;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON FUNCTIONS TO authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON FUNCTIONS TO service_role;


--
-- Name: DEFAULT PRIVILEGES FOR TABLES; Type: DEFAULT ACL; Schema: public; Owner: -
--

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON TABLES TO postgres;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON TABLES TO anon;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON TABLES TO authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON TABLES TO service_role;


--
-- Name: DEFAULT PRIVILEGES FOR TABLES; Type: DEFAULT ACL; Schema: public; Owner: -
--

ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON TABLES TO postgres;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON TABLES TO anon;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON TABLES TO authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON TABLES TO service_role;


--
-- PostgreSQL database dump complete
--

\unrestrict onKsQj0rMW2odXetOAhvEIkbBOmJtOSSxynb2G0dhkXFk63UQnR0JuxZJvjIjbR
