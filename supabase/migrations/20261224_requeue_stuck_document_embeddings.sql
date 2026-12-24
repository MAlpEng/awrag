-- Karte t_9fec4a66: Embedding-Ausfall darf Dokumente nicht dauerhaft auf
-- 'processing' lassen.
--
-- Befund (24.12.2026): faellt der Embedding-Service aus (Neustart, Modell-Laden
-- 60-90 s), verbrennen die Jobs ihre drei Versuche in ~30 s (Backoff 5 s/25 s)
-- und enden als 'failed' mit attempts=3. Der Retry-Index
-- `idx_embedding_jobs_retry` greift nur bei `status='failed' AND attempts < 3`,
-- also holt sie nie wieder jemand ab. Ebenso bleibt ein Job, dessen Worker
-- mitten im Lauf stirbt, fuer immer auf 'processing'. Ergebnis: das Dokument
-- steht mit vorhandenen Chunks und `embedding is null` dauerhaft auf
-- 'processing' und ist in keiner Suche sichtbar.
--
-- Selbstheilung (genau EINE, dokumentweise): diese Funktion findet solche
-- Dokumente und reiht die fehlenden Embeddings neu ein. Sie wird vom
-- CPU-Worker alle 60 s aufgerufen (scripts/embedding-worker-cpu.ts).
--
-- Sie reparieren damit NICHT die Ursache, sondern den Zustand: ein transienter
-- Fehler (fetch failed/5xx/Timeout) wird nicht als Endzustand akzeptiert,
-- sondern nach p_min_age erneut versucht. Begrenzt auf p_max_requeues
-- Watchdog-Laeufe je Dokument, damit ein dauerhaft kaputtes Dokument (z.B.
-- Chunk-Zahl stimmt nicht) nicht endlos die Queue fuellt.
--
-- Idempotent: es wird nur eingereiht, wenn (a) kein lebender Job fuer das
-- Dokument existiert (status pending/processing) und (b) fuer das Dokument
-- seit p_min_age keine Job-Aktivitaet mehr war.
--
-- Nicht Teil dieser Migration: Routing (GPU), Batch-Grenzen, Chunking,
-- Such-RPCs.

CREATE OR REPLACE FUNCTION public.requeue_stuck_document_embeddings(
  p_min_age_seconds integer DEFAULT 300,
  p_max_requeues integer DEFAULT 5
)
RETURNS TABLE (
  stuck_processing_jobs_killed integer,
  chunks_jobs_created integer,
  summary_jobs_created integer
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
  v_killed integer := 0;
  v_chunks integer := 0;
  v_summary integer := 0;
BEGIN
  -- 1. Jobs, die seit mehr als p_min_age in 'processing' stehen, sind tot:
  -- markJobProcessing() setzt started_at genau einmal, ein lebender Worker
  -- haelt den Job also nie laenger als seine Laufzeit (gemessen < 3 min fuer
  -- 321 Chunks). attempts=3 macht sie endgueltig, damit der Worker sie nicht
  -- ueber den Retry-Index erneut abholt — ueber einen neuen Versuch
  -- entscheidet allein der Watchdog unten.
  UPDATE public.embedding_jobs j
     SET status = 'failed',
         attempts = 3,
         error_message = left(
           coalesce(j.error_message || ' | ', '') ||
           'watchdog: job stuck in processing since ' ||
           to_char(j.started_at, 'YYYY-MM-DD HH24:MI:SS'),
           1000)
   WHERE j.status = 'processing'
     AND j.started_at IS NOT NULL
     AND j.started_at < now() - make_interval(secs => p_min_age_seconds);

  GET DIAGNOSTICS v_killed = ROW_COUNT;

  -- 2. Chunks-Embeddings: Dokument auf 'processing' mit Chunks ohne Vektor,
  -- kein lebender Job, keine Job-Aktivitaet seit p_min_age, Requeue-Budget
  -- nicht erschoepft.
  INSERT INTO public.embedding_jobs (user_id, status, target, payload, attempts)
  SELECT d.user_id,
         'pending',
         'auto',  -- Routing entscheidet der Worker, nicht der Watchdog
         jsonb_build_object(
           'type', 'chunks',
           'document_id', d.id,
           'chunk_ids', (
             SELECT jsonb_agg(c.id ORDER BY c.chunk_index)
               FROM public.document_chunks c
              WHERE c.document_id = d.id
                AND c.embedding IS NULL
           ),
           'metadata', jsonb_build_object(
             'source', 'watchdog_requeue',
             'reason', 'document processing with chunks lacking embeddings',
             'requeue_no', prev.n + 1,
             'filename', d.original_name,
             'chunk_count', (
               SELECT count(*) FROM public.document_chunks c
                WHERE c.document_id = d.id AND c.embedding IS NULL
             )
           )
         ),
         0
    FROM public.documents d
    CROSS JOIN LATERAL (
      SELECT count(*) AS n
        FROM public.embedding_jobs j2
       WHERE j2.payload->>'type' = 'chunks'
         AND j2.payload->>'document_id' = d.id::text
         AND j2.payload->'metadata'->>'source' = 'watchdog_requeue'
    ) prev
   WHERE d.status = 'processing'
     AND prev.n < p_max_requeues
     AND EXISTS (
       SELECT 1 FROM public.document_chunks c
        WHERE c.document_id = d.id AND c.embedding IS NULL
     )
     -- kein lebender Job fuer dieses Dokument
     AND NOT EXISTS (
       SELECT 1 FROM public.embedding_jobs j
        WHERE j.payload->>'document_id' = d.id::text
          AND j.status IN ('pending', 'processing')
     )
     -- seit p_min_age keine Job-Aktivitaet mehr (kein Eingriff in laufende Ingeste)
     AND NOT EXISTS (
       SELECT 1 FROM public.embedding_jobs j
        WHERE j.payload->>'document_id' = d.id::text
          AND coalesce(j.completed_at, j.started_at, j.created_at) > now() - make_interval(secs => p_min_age_seconds)
     );

  GET DIAGNOSTICS v_chunks = ROW_COUNT;

  -- 3. Summary-Embedding: gleiches Muster. Ohne summary_embedding setzt
  -- writeResults() das Dokument nie auf 'completed' (embedding-worker-shared.ts),
  -- also ist ein fehlendes Summary-Embedding derselbe Karteileichen-Fall.
  INSERT INTO public.embedding_jobs (user_id, status, target, payload, attempts)
  SELECT d.user_id,
         'pending',
         'auto',
         jsonb_build_object(
           'type', 'summary',
           'document_id', d.id,
           'texts', jsonb_build_array(d.document_summary),
           'metadata', jsonb_build_object(
             'source', 'watchdog_requeue',
             'reason', 'document processing with missing summary embedding',
             'requeue_no', prev.n + 1,
             'filename', d.original_name
           )
         ),
         0
    FROM public.documents d
    CROSS JOIN LATERAL (
      SELECT count(*) AS n
        FROM public.embedding_jobs j2
       WHERE j2.payload->>'type' = 'summary'
         AND j2.payload->>'document_id' = d.id::text
         AND j2.payload->'metadata'->>'source' = 'watchdog_requeue'
    ) prev
   WHERE d.status = 'processing'
     AND d.summary_embedding IS NULL
     AND d.document_summary IS NOT NULL
     AND length(d.document_summary) > 0
     AND prev.n < p_max_requeues
     AND NOT EXISTS (
       SELECT 1 FROM public.embedding_jobs j
        WHERE j.payload->>'document_id' = d.id::text
          AND j.payload->>'type' = 'summary'
          AND j.status IN ('pending', 'processing')
     )
     AND NOT EXISTS (
       SELECT 1 FROM public.embedding_jobs j
        WHERE j.payload->>'document_id' = d.id::text
          AND j.payload->>'type' = 'summary'
          AND coalesce(j.completed_at, j.started_at, j.created_at) > now() - make_interval(secs => p_min_age_seconds)
     );

  GET DIAGNOSTICS v_summary = ROW_COUNT;

  RETURN QUERY SELECT v_killed, v_chunks, v_summary;
END;
$function$;

COMMENT ON FUNCTION public.requeue_stuck_document_embeddings(integer, integer) IS
  'Karte t_9fec4a66: reiht Embeddings fuer Dokumente neu ein, die auf processing mit fehlenden Vektoren haengen (Ausfall-Selbstheilung, aufgerufen vom CPU-Worker)';

-- Der Watchdog liest Dokumente nach Status und Jobs nach payload->>'document_id';
-- ohne Index ist das ein Seq-Scan alle 60 s. Teilindex auf die Job-Sicht genuegt.
CREATE INDEX IF NOT EXISTS idx_embedding_jobs_document_id
  ON public.embedding_jobs (((payload->>'document_id')));

-- Rechte: aufgerufen wird die Funktion vom Worker mit dem service_role-Key
-- (SECURITY DEFINER, also kein Tabellenzugriff fuer service_role noetig).
GRANT EXECUTE ON FUNCTION public.requeue_stuck_document_embeddings(integer, integer)
  TO service_role;
