-- GoTrue laeuft als supabase_auth_admin und ersetzt beim Start auth.uid(),
-- auth.role() und auth.email() per CREATE OR REPLACE. Das Image legt diese drei
-- Funktionen als Benutzer `postgres` an; ohne Owner-Wechsel scheitert der
-- GoTrue-Start mit "must be owner of function uid (SQLSTATE 42501)" und der
-- Container startet in einer Endlosschleife.
--
-- Zielzustand ist der Produktionsstand: Schema auth gehoert supabase_admin,
-- Tabellen und Funktionen darin supabase_auth_admin.
--
-- Laeuft nur bei leerem PGDATA. Fuer bestehende Volumes setzt der
-- Migrations-Runner dieselbe Anweisung (scripts/selfhost-migrate.sh).

do $$
declare
  r record;
begin
  for r in
    select p.oid::regprocedure::text as sig
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'auth'
  loop
    execute format('alter function %s owner to supabase_auth_admin', r.sig);
  end loop;
end $$;

do $$
declare
  r record;
begin
  for r in
    select c.oid::regclass::text as rel
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'auth' and c.relkind in ('r', 'S')
  loop
    execute format('alter table %s owner to supabase_auth_admin', r.rel);
  end loop;
end $$;

-- Storage-API verbindet sich als supabase_storage_admin und setzt pro Anfrage
-- `SET ROLE anon|authenticated|service_role` (Rolle aus dem JWT). Ohne diese
-- Mitgliedschaften antwortet jeder Upload mit
-- "permission denied to set role \"authenticated\"". Im Produktionsstack sind
-- sie vorhanden; das Image allein legt sie nicht an.
grant anon to supabase_storage_admin;
grant authenticated to supabase_storage_admin;
grant service_role to supabase_storage_admin;
