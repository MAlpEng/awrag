-- ============================================================================
-- Backfill content_tsv: simple || german fuer alle Bestandszeilen
-- ============================================================================
-- Date: 2026-12-14
-- Task: t_c1cc3dc2 — Bestand (Stand 13.12.2026: 16.702 Zeilen in
--       public.document_chunks) auf die bilinguale Vektorform bringen, die der
--       neue Trigger ab 20261214_content_tsv_bilingual.sql fuer neue Zeilen
--       schreibt.
--
-- >>> REIHENFOLGE (zwingend) <<<
--   Diese Migration MUSS NACH 20261214_content_tsv_bilingual.sql laufen.
--   Grund: der Backfill setzt content_tsv per direkter Zuweisung. Ist der alte
--   simple-Trigger noch aktiv, schreibt jede spaetere Zeilen-Aenderung (und ein
--   erneutes Anwenden/Re-Run) wieder den simple-Vektor und macht den Backfill
--   still zunichte.
--
--   Reihenfolge insgesamt:
--     1. 20261214_content_tsv_bilingual.sql          (Trigger)
--     2. 20261214_backfill_content_tsv_bilingual.sql (diese Datei)
--     3. 20261214_title_author_tsv_bilingual.sql
--     4. 20261214_search_functions_bilingual.sql
--
--   Ersetzt inhaltlich 20261213_backfill_content_tsv_bilingual.sql (gleiche
--   Formel, gleiche Batch-Groesse); die 20261213er Dateien bleiben als
--   Historie im Repo und werden NICHT mehr angewendet.
--
-- Design:
--   - Direkte Zuweisung, keine Abhaengigkeit vom Trigger (der feuert nur bei
--     INSERT/UPDATE OF content; wir setzen die Spalte selbst).
--   - Batches a 1000 Zeilen ueber eine stabile ID-Liste (order by id
--     limit/offset): kein UPDATE ueber die ganze Tabelle in einem Statement,
--     also kurze Locks, begrenzter WAL-Anfall pro Schritt.
--   - 17 Batches (b = 0..16) decken 17.000 Zeilen ab >= 16.702 Bestandszeilen.
--     Kommen spaeter Zeilen dazu, greift der neue Trigger beim Schreiben.
--   - context_prefix wird mitgenommen; bei Bestandszeilen ist er NULL, das
--     Ergebnis ist also rein content-basiert — identisch zur Formel in
--     Migration 1.
--
-- What is NOT changed:
--   - Kein Index-Drop, kein VACUUM FULL, kein Tabellen-Neuaufbau
--   - document_summary_tsv, title_author_tsv, Suchfunktionen: eigene Migrationen
--
-- APPLY-HINWEIS (verifiziert 13.12.2026): als Ganzes ueber
-- scripts/supabase-sql.sh (Supabase Management API) laeuft dieser DO-Block NICHT
-- durch — die API bricht die Anfrage nach 2 Minuten mit 57014
-- (statement timeout) ab und rollt alles zurueck. Der Block wurde deshalb
-- Batch fuer Batch angewendet (17 einzelne UPDATE-Aufrufe, 4-38 s je Batch,
-- zusammen ~3:36 min). Wer neu aufsetzt: entweder per psql einspielen oder
-- dieselben 17 UPDATE-Statements einzeln absetzen.
-- ============================================================================

do $$
declare b int;
begin
  for b in 0..16 loop
    update public.document_chunks c
       set content_tsv =
             to_tsvector('simple', coalesce(c.context_prefix,'') || ' ' || coalesce(c.content,''))
          || to_tsvector('german', coalesce(c.context_prefix,'') || ' ' || coalesce(c.content,''))
     where c.id in (
       select id from public.document_chunks order by id limit 1000 offset b * 1000
     );
  end loop;
end $$;
