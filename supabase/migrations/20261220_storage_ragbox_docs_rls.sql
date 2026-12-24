-- Storage-Zugriff fuer den Bucket `ragbox-docs` auf dem self-hosted Stack.
--
-- Befund 20.12.2026: `storage.objects` hat RLS aktiv, aber **null** Policies
-- (`select count(*) from pg_policies where schemaname='storage'` -> 0). Damit
-- konnte kein Nutzer ein Objekt lesen oder schreiben:
--   - Direkt-Upload der Webapp (FileDropzone -> supabase.storage, Nutzer-JWT)
--     endet mit "new row violates row-level security policy",
--   - der Upload-Processor (gleicher Nutzer-Client) kann die Datei nicht laden
--     ("Failed to download file from storage").
-- Service-Role liest weiterhin (BYPASSRLS), deshalb fiel es nicht auf.
--
-- Diese Migration stellt die uebliche, minimale Owner-Regel her: ein
-- authentifizierter Nutzer darf genau die Objekte unter `<auth.uid()>/...`
-- lesen, schreiben und loeschen. Alles andere bleibt verboten (Default deny);
-- anonyme Zugriffe bleiben verboten.
--
-- Anwenden: scripts/supabase-sql.sh -f supabase/migrations/20261220_storage_ragbox_docs_rls.sql

drop policy if exists "ragbox_docs_select_own" on storage.objects;
drop policy if exists "ragbox_docs_insert_own" on storage.objects;
drop policy if exists "ragbox_docs_update_own" on storage.objects;
drop policy if exists "ragbox_docs_delete_own" on storage.objects;

create policy "ragbox_docs_select_own"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'ragbox-docs'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "ragbox_docs_insert_own"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'ragbox-docs'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "ragbox_docs_update_own"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'ragbox-docs'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'ragbox-docs'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "ragbox_docs_delete_own"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'ragbox-docs'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
