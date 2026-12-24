-- Passwoerter der Stack-Rollen auf POSTGRES_PASSWORD setzen, damit PostgREST,
-- GoTrue und Storage sich mit demselben Passwort verbinden koennen.
-- Laeuft nur bei leerem PGDATA (initdb). Nach einem Passwortwechsel im
-- bestehenden Volume: scripts/selfhost-migrate.sh ruft die Anweisungen erneut ab.
\set pgpass `echo "$POSTGRES_PASSWORD"`

ALTER USER authenticator WITH PASSWORD :'pgpass';
ALTER USER pgbouncer WITH PASSWORD :'pgpass';
ALTER USER supabase_auth_admin WITH PASSWORD :'pgpass';
ALTER USER supabase_storage_admin WITH PASSWORD :'pgpass';
