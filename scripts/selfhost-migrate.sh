#!/bin/sh
# awRAG.io — Migrations-Runner fuer den Self-Host-Stack.
#
#   docker compose -f compose.selfhost.yaml run --rm migrate
#
# Modell: EIN Basis-Schema (supabase/migrations/20260101_base_schema.sql, ein
# pg_dump der Produktionsdatenbank) plus die Migrationen, die danach dazukamen.
# supabase/selfhost/baseline-manifest.txt listet die Dateien, die in diesem
# Baseline aufgehen: sie werden gebucht, aber nicht angewendet. Sonst entstehen
# Funktions-Ueberladungen (hybrid_search mit 8, 9 und 10 Argumenten), die
# PostgREST nicht mehr aufloest und Stage 1 lautlos ausfallen laesst.
#
# Eigenschaften:
#   - Buchfuehrung in public.schema_migrations, zweiter Lauf ist ein No-op
#   - bricht beim ersten Fehler ab (psql -v ON_ERROR_STOP=1, je Datei eine Transaktion)
#   - ueberspringt *_backup_*.sql (Rollback-Snapshots, keine Schema-Aenderung)
#   - verweigert eine bestehende, nicht gebuchte Datenbank (kein Blind-Replay in Prod)
#   - prueft am Ende, dass jede der App-RPCs genau eine Signatur hat
#
# Aufruf ohne Compose (Host mit psql):
#   PGHOST=127.0.0.1 PGPORT=5432 PGUSER=postgres PGPASSWORD=… \
#   MIGRATIONS_DIR=supabase/migrations BASELINE_MANIFEST=supabase/selfhost/baseline-manifest.txt \
#   sh scripts/selfhost-migrate.sh

set -eu

MIGRATIONS_DIR="${MIGRATIONS_DIR:-/migrations}"
BASELINE_MANIFEST="${BASELINE_MANIFEST:-/manifest/baseline-manifest.txt}"
PSQL="${PSQL:-psql}"

if [ ! -d "$MIGRATIONS_DIR" ]; then
  echo "FEHLER: Migrationsverzeichnis '$MIGRATIONS_DIR' existiert nicht." >&2
  exit 1
fi
if [ ! -f "$BASELINE_MANIFEST" ]; then
  echo "FEHLER: Baseline-Manifest '$BASELINE_MANIFEST' existiert nicht." >&2
  exit 1
fi

psql_q() {
  "$PSQL" -q -v ON_ERROR_STOP=1 -At -c "$1"
}

echo "==> warte auf Datenbank"
i=0
until psql_q "select 1" >/dev/null 2>&1; do
  i=$((i + 1))
  if [ "$i" -gt 60 ]; then
    echo "FEHLER: Datenbank nicht erreichbar (60 Versuche)." >&2
    exit 1
  fi
  sleep 2
done

echo "==> Grundlagen (idempotent)"
# pgvector: die Migrationen schreiben public.vector(768), deshalb Schema public
# (Produktionsstand). pgcrypto dagegen in extensions: die RPCs rufen crypt() und
# gen_salt() unqualifiziert, dafuer sorgt PGRST_DB_EXTRA_SEARCH_PATH.
psql_q "create extension if not exists vector"
psql_q "create extension if not exists pgcrypto with schema extensions"

# GoTrue ersetzt auth.uid()/role()/email() beim Start und braucht dafuer
# Eigentumsrecht. Das Image legt sie als Benutzer `postgres` an (Symptom sonst:
# "must be owner of function uid", Auth-Container in der Neustartschleife).
psql_q "do \$\$
declare r record;
begin
  for r in select p.oid::regprocedure::text as sig from pg_proc p
           join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'auth'
  loop
    execute format('alter function %s owner to supabase_auth_admin', r.sig);
  end loop;
end \$\$"

# Storage-API setzt pro Anfrage die Rolle aus dem JWT (SET ROLE authenticated ...).
# Dafuer braucht supabase_storage_admin die Mitgliedschaften; das Image legt sie
# nicht an, der Produktionsstack hat sie.
#
# Achtung: im supabase/postgres-Image ist `postgres` NICHT Superuser (usesuper=f),
# Superuser ist `supabase_admin`. Die beiden Rollen sind "reserved roles", ihre
# Mitgliedschaften darf nur der Superuser aendern — mit `postgres` bricht der Lauf
# ab mit: "supabase_storage_admin" is a reserved role, only superusers can modify it.
psql_super() {
  "$PSQL" -q -v ON_ERROR_STOP=1 -At -U supabase_admin -d "${PGDATABASE:-postgres}" -c "$1"
}
psql_super "grant anon to supabase_storage_admin"
psql_super "grant authenticated to supabase_storage_admin"
psql_super "grant service_role to supabase_storage_admin"

echo "==> Buchfuehrung"
psql_q "create table if not exists public.schema_migrations (
  filename    text primary key,
  checksum    text not null,
  applied_at  timestamptz not null default now()
)"

# Schutz: eine Datenbank, die schon ein awRAG-Schema hat, aber keine Buchfuehrung,
# stammt aus der Zeit vor diesem Runner (z. B. die Produktion). Dort darf nichts
# nachgespielt werden.
existing=$(psql_q "select count(*) from pg_tables where schemaname='public' and tablename='documents'")
recorded=$(psql_q "select count(*) from public.schema_migrations")
if [ "$existing" = "1" ] && [ "$recorded" = "0" ]; then
  echo "FEHLER: public.documents existiert, aber public.schema_migrations ist leer." >&2
  echo "        Das sieht nach einer bestehenden, nicht gebuchten Datenbank aus." >&2
  echo "        Nichts angewendet. Fuer einen Neuaufbau das Daten-Volume leeren." >&2
  exit 1
fi

applied=0
baselined=0
skipped=0
changed=0

# Sortierte Liste; nur echte Schema-Migrationen.
for file in $(ls "$MIGRATIONS_DIR"/*.sql 2>/dev/null | sort); do
  base=$(basename "$file")

  case "$base" in
    *_backup_*)
      echo "    skip     $base (Rollback-Snapshot)"
      skipped=$((skipped + 1))
      continue
      ;;
  esac

  sum=$(sha256sum "$file" | cut -d' ' -f1)
  recorded_sum=$(psql_q "select checksum from public.schema_migrations where filename = '$base'" || true)

  if [ -n "$recorded_sum" ]; then
    if [ "$recorded_sum" != "$sum" ]; then
      echo "    WARN     $base ist gebucht, Datei weicht ab (Pruefsumme)." >&2
      changed=$((changed + 1))
    else
      echo "    ok       $base"
    fi
    skipped=$((skipped + 1))
    continue
  fi

  if grep -qx "$base" "$BASELINE_MANIFEST"; then
    echo "    baseline $base (im Basis-Schema enthalten)"
    psql_q "insert into public.schema_migrations (filename, checksum) values ('$base', '$sum')"
    baselined=$((baselined + 1))
    continue
  fi

  echo "    apply    $base"
  # Eine Datei = eine Transaktion: halb angewendete Migrationen gibt es nicht.
  "$PSQL" -q -v ON_ERROR_STOP=1 --single-transaction -f "$file" > /dev/null
  psql_q "insert into public.schema_migrations (filename, checksum) values ('$base', '$sum')"
  applied=$((applied + 1))
done

echo "==> Signatur-Pruefung (genau eine Ueberladung je App-RPC)"
overloads=$(psql_q "select coalesce(string_agg(proname || '=' || n, ', '), '') from (
  select p.proname, count(*) as n
  from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
  where ns.nspname = 'public'
    and p.proname in ('hybrid_search','hybrid_document_search','similarity_search','summary_similarity_search')
  group by p.proname having count(*) > 1) s")
if [ -n "$overloads" ]; then
  echo "FEHLER: mehrdeutige RPCs gefunden: $overloads" >&2
  echo "        PostgREST kann sie nicht aufloesen (Stage 1 faellt dann lautlos aus)." >&2
  exit 1
fi
echo "    ok"

echo "==> fertig: $applied angewendet, $baselined als Baseline gebucht, $skipped uebersprungen, $changed mit abweichender Pruefsumme"

# PostgREST haelt einen Schema-Cache. Ohne dieses Signal antwortet REST nach der
# Migration weiter mit "Could not find the table 'public.projects' in the schema
# cache", bis der Dienst neu startet.
psql_q "notify pgrst, 'reload schema'" >/dev/null 2>&1 || true

psql_q "select 'dokumente=' || count(*) from public.documents" || true
