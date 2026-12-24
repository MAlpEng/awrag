#!/usr/bin/env bash
# Supabase-Zugriff fuer dieses Repo: SQL direkt gegen den self-hosted Postgres
# (api.awrag.io, Stack in /opt/supabase-awrag). Bewusst KEIN MCP-Server und
# keine Management-API (die gibt es nur im Cloud-Projekt; dort laeuft jetzt
# nichts mehr).
#
#   scripts/supabase-sql.sh "select count(*) from documents"
#   scripts/supabase-sql.sh -f supabase/migrations/20260101_foo.sql
#   echo "select 1" | scripts/supabase-sql.sh
#
# Voraussetzungen: SSH-Key auf den Host, dort laeuft der Stack (docker).
#   AWRAG_DB_SSH        Default ubuntu-2cpu-8gb-fi-hel2
#   AWRAG_DB_CONTAINER  Default supabase-awrag-db-1
#   AWRAG_DB_USER       Default postgres
#   AWRAG_DB_NAME       Default postgres
#
# Rueckgabe: psql-Textausgabe auf stdout; Exit 1 bei psql-Fehler
# (ON_ERROR_STOP) oder SSH-/docker-Fehler.
set -euo pipefail

# Optionen aus .env.local laden, falls nicht in der Umgebung gesetzt.
if [ -f "$(dirname "$0")/../.env.local" ]; then
  while IFS='=' read -r k v; do
    case "$k" in
      AWRAG_DB_SSH|AWRAG_DB_CONTAINER|AWRAG_DB_USER|AWRAG_DB_NAME)
        [ -n "${!k:-}" ] || export "$k=$v" ;;
    esac
  done < "$(dirname "$0")/../.env.local"
fi

SSH_HOST="${AWRAG_DB_SSH:-ubuntu-2cpu-8gb-fi-hel2}"
DB_CONTAINER="${AWRAG_DB_CONTAINER:-supabase-awrag-db-1}"
DB_USER="${AWRAG_DB_USER:-postgres}"
DB_NAME="${AWRAG_DB_NAME:-postgres}"

if [ "${1:-}" = "-f" ]; then
  [ -r "${2:-}" ] || { echo "Datei nicht lesbar: ${2:-<fehlt>}" >&2; exit 2; }
  SQL="$(cat "$2")"
elif [ $# -gt 0 ]; then
  SQL="$*"
else
  SQL="$(cat)"
fi

printf '%s\n' "$SQL" | ssh "$SSH_HOST" \
  "docker exec -i '$DB_CONTAINER' psql -X -q -v ON_ERROR_STOP=1 -U '$DB_USER' -d '$DB_NAME' -P pager=off -f -"
