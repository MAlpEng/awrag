-- ============================================================================
-- content_tsv: Trigger auf simple || german (bilingual), inkl. context_prefix
-- ============================================================================
-- Date: 2026-12-14
-- Task: t_46ef3bea (Kanban) — lexikalischer Zweig hatte keine deutsche Stemming:
--
--   to_tsvector('simple','Pumpen Revisionierung') -> 'pumpen' 'revisionierung'
--   to_tsvector('german','Pumpen Revisionierung') -> 'pump'   'revisionier'
--
-- Der Trigger schreibt kuenftig die Konkatenation beider Konfigurationen, damit
-- "Revisionierung" auch "Revision" trifft und "Pumpen" auch "Pumpe".
--
-- context_prefix (Contextual Retrieval, Migration
-- 20261213_add_context_prefix_to_document_chunks.sql) wird in BEIDEN
-- Konfigurationen mitindextiert.
--
-- Abloesung: diese Datei loest
--   supabase/migrations/20261213_contextual_content_tsv.sql
-- fachlich ab (simple-only, ohne Stemming). Diese alte Datei wird NICHT
-- angewendet und bleibt als Historie im Repo; ebenso wird die erste
-- Bilingual-Variante 20261213_content_tsv_bilingual.sql (german ohne
-- context_prefix) durch diese Datei ersetzt.
--
-- Nur die Funktion, keine Trigger-DDL (Bestands-Drift), keine Aenderung an
-- Bestandszeilen — der Backfill laeuft in eigener Migration.
-- Idempotent: create or replace.
-- ============================================================================

create or replace function public.document_chunks_content_tsv_trigger()
returns trigger language plpgsql as $$
begin
  new.content_tsv :=
      to_tsvector('simple', coalesce(new.context_prefix,'') || ' ' || coalesce(new.content,''))
   || to_tsvector('german', coalesce(new.context_prefix,'') || ' ' || coalesce(new.content,''))
  ;
  return new;
end $$;
