-- ============================================================================
-- documents.title_author_tsv: simple || german (generierte Spalte neu aufbauen)
-- ============================================================================
-- Date: 2026-12-13 (Datei-Praefix 20261214 gemaess Apply-Reihenfolge der Karte)
-- Task: t_b556a8c1 (aus t_f815b208) — title_author_tsv wird von hybrid_search
--       (Keyword-Leg, GREATEST(ts_rank(content_tsv), ts_rank(title_author_tsv)))
--       und von hybrid_document_search (explicit_doc_reference-Kurzweg) gematcht.
--       Beide Funktionen bekommen bilinguale tsqueries; die Spalte muss deshalb
--       ebenfalls beide Konfigurationen enthalten.
--
-- BESTANDSAUSDRUCK (1:1 aus information_schema.columns.generation_expression,
-- gelesen am 13.12.2026 gegen Prod; 369 Zeilen, 0x null):
--
--   to_tsvector('simple'::regconfig,
--     ((((COALESCE(original_name, ''::text) || ' '::text)
--        || COALESCE(((metadata -> 'normalized'::text) ->> 'title'::text),
--                    ((metadata -> 'raw'::text) ->> 'title'::text), ''::text))
--        || ' '::text)
--       || translate(COALESCE(((metadata -> 'normalized'::text) -> 'authors'::text),
--                             ((metadata -> 'raw'::text) -> 'authors'::text),
--                             '[]'::jsonb)::text, '[]"'::text, '  '::text)))
--
-- Ergaenzt wird ausschliesslich der zweite Term to_tsvector('german', <derselbe
-- Basisausdruck>); die Basisformel selbst ist unveraendert.
--
-- Design:
--   - Eine generierte Spalte laesst sich nicht per ALTER COLUMN umstellen:
--     Spalte droppen und mit derselben Bestandsformel + zweitem
--     to_tsvector('german', ...) neu anlegen (369 Zeilen, Neuschrieb beim ADD).
--   - Wiederholbar: DROP COLUMN IF EXISTS + ADD COLUMN + CREATE INDEX IF NOT
--     EXISTS. Ein zweiter Lauf baut die Spalte erneut auf, ohne Fehler.
--   - Der Drop entfernt idx_documents_title_author_tsv mit; der Index wird
--     danach identisch neu erzeugt (USING gin (title_author_tsv), Indexname aus
--     Bestand uebernommen).
--   - 'simple'::regconfig / 'german'::regconfig explizit typisiert: generierte
--     Spalten erlauben nur immutable Ausdruecke, to_tsvector(regconfig, text)
--     ist immutable (provolatile = 'i'), to_tsvector(text, text) nicht.
--
-- What is NOT changed:
--   - Spaltenname, Typ (tsvector), STORED-Charakter, Indexname
--   - document_summary_tsv bleibt unangetastet (Befund: unbenutzt, eigene Karte)
--   - hybrid_search_backup / hybrid_search_backup_20062026 bleiben unberuehrt
--   - Keine Aenderung an Anwendungs-Code: src/ referenziert title_author_tsv nicht
--
-- Apply-Hinweis (verifiziert am 13.12.2026 gegen Prod):
--   hybrid_search und hybrid_document_search referenzieren die Spalte, sind aber
--   plpgsql -> prosrc ist nur Text, kein harter pg_depend-Eintrag. Der DROP laeuft
--   deshalb durch; einzige Abhaengigkeiten sind der Spalten-Default (pg_attrdef)
--   und der GIN-Index idx_documents_title_author_tsv (faellt mit dem Drop).
--   Zwischen DROP und dem Rewrite der beiden Funktionen sind sie zur Laufzeit
--   kaputt -> diese Datei und 20261214_search_functions_bilingual.sql direkt
--   hintereinander (idealerweise in einer Transaktion) anwenden.
--
-- NICHT in diesem Schritt ausgefuehrt: die DDL laeuft im Apply-Task
-- (scripts/supabase-sql.sh -f ...), Reihenfolge: Trigger, Backfill, diese Datei,
-- dann hybrid_search / hybrid_document_search.
-- ============================================================================

ALTER TABLE public.documents DROP COLUMN IF EXISTS title_author_tsv;

ALTER TABLE public.documents ADD COLUMN title_author_tsv tsvector
  GENERATED ALWAYS AS (
    to_tsvector('simple'::regconfig, ((((COALESCE(original_name, ''::text) || ' '::text) || COALESCE(((metadata -> 'normalized'::text) ->> 'title'::text), ((metadata -> 'raw'::text) ->> 'title'::text), ''::text)) || ' '::text) || translate((COALESCE(((metadata -> 'normalized'::text) -> 'authors'::text), ((metadata -> 'raw'::text) -> 'authors'::text), '[]'::jsonb))::text, '[]"'::text, '  '::text)))
    ||
    to_tsvector('german'::regconfig, ((((COALESCE(original_name, ''::text) || ' '::text) || COALESCE(((metadata -> 'normalized'::text) ->> 'title'::text), ((metadata -> 'raw'::text) ->> 'title'::text), ''::text)) || ' '::text) || translate((COALESCE(((metadata -> 'normalized'::text) -> 'authors'::text), ((metadata -> 'raw'::text) -> 'authors'::text), '[]'::jsonb))::text, '[]"'::text, '  '::text)))
  ) STORED;

CREATE INDEX IF NOT EXISTS idx_documents_title_author_tsv
  ON public.documents USING gin (title_author_tsv);
