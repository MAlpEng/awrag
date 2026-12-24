#!/usr/bin/env bash
# ai-env-provision.sh - die vier AI_*-Variablen in die App-Env uebernehmen.
#
# Auf dem App-Host als root ausfuehren (Karte 2/8, docs/specs/edge-functions-abbau.md §4 D4):
#
#   sudo /var/www/awrag.io/scripts/ai-env-provision.sh          # uebernehmen
#   sudo /var/www/awrag.io/scripts/ai-env-provision.sh --check  # nur pruefen
#
# Warum: `ragbox-query-understand` lief bisher als Edge Function und bekam
# AI_SERVICE_URL/KEY/MODEL_ID/PROVIDER aus /opt/supabase-awrag/.env.functions.
# Seit Karte 2 laeuft das Query-Verstaendnis im Next.js-Prozess; ohne die
# Variablen in der App-Env faellt die Suchroute auf die Roh-Query zurueck
# (Log: `query-understand failed, using raw query`).
#
# Eigenschaften: idempotent (bricht ab, sobald eine AI_*-Variable existiert),
# legt vorher ein Backup an, gibt NIE Werte aus (nur Variablennamen und
# Pruefsummen-Praefixe), setzt Besitzer und Rechte wie zuvor (600).
set -euo pipefail

APP_ENV="${AWRAG_APP_ENV:-/var/www/awrag.io/.env.production.local}"
SRC_ENV="${AWRAG_FUNCTIONS_ENV:-/opt/supabase-awrag/.env.functions}"
OWNER="${AWRAG_ENV_OWNER:-deploy-sites:deploy-sites}"
KEYS='AI_(SERVICE_URL|SERVICE_KEY|MODEL_ID|PROVIDER)'
MODE="apply"
[ "${1:-}" = "--check" ] && MODE="check"

fail() { echo "FEHLER: $*" >&2; exit 1; }

[ "$(id -u)" -eq 0 ] || fail "als root ausfuehren (sudo)"
[ -r "$APP_ENV" ] || fail "App-Env nicht lesbar: $APP_ENV"
[ -r "$SRC_ENV" ] || fail "Functions-Env nicht lesbar: $SRC_ENV"

present_app=$(grep -cE "^AI_" "$APP_ENV" || true)
src_lines=$(grep -E "^${KEYS}=" "$SRC_ENV" | wc -l)

echo "App-Env:        $APP_ENV ($present_app AI_*-Variablen vorhanden)"
echo "Quelle:         $SRC_ENV ($src_lines passende Variablen)"
[ "$src_lines" -eq 4 ] || fail "erwartet 4 Variablen in $SRC_ENV, gefunden $src_lines"

if [ "$present_app" -gt 0 ]; then
  echo
  echo "Bereits gesetzt (keine Aenderung):"
  grep -oE "^AI_[A-Z0-9_]+" "$APP_ENV" | sed 's/^/  /'
  # Werte einzeln vergleichen, ohne sie auszugeben.
  rc=0
  for k in AI_SERVICE_URL AI_SERVICE_KEY AI_MODEL_ID AI_PROVIDER; do
    a=$(grep -E "^${k}=" "$APP_ENV" | head -1 | sha256sum | cut -c1-12)
    b=$(grep -E "^${k}=" "$SRC_ENV" | head -1 | sha256sum | cut -c1-12)
    if [ -n "$b" ] && [ "$a" != "$b" ]; then
      echo "  ABWEICHUNG: $k unterscheidet sich von der Quelle"
      rc=1
    fi
  done
  [ "$rc" -eq 0 ] && echo "  Werte stimmen mit der Quelle ueberein"
  exit "$rc"
fi

if [ "$MODE" = "check" ]; then
  echo
  echo "--check: die vier Variablen fehlen, nichts geaendert."
  exit 1
fi

backup="${APP_ENV}.bak.$(date -u +%Y%m%dT%H%M%SZ)"
cp -a "$APP_ENV" "$backup"
echo "Backup:         $backup"

tmp=$(mktemp)
grep -E "^${KEYS}=" "$SRC_ENV" > "$tmp"
[ "$(wc -l < "$tmp")" -eq 4 ] || { rm -f "$tmp"; fail "Extraktion unvollstaendig"; }
printf '\n' >> "$APP_ENV"
cat "$tmp" >> "$APP_ENV"
rm -f "$tmp"

chown "$OWNER" "$APP_ENV"
chmod 600 "$APP_ENV"

echo
echo "Gesetzt:"
grep -oE "^AI_[A-Z0-9_]+" "$APP_ENV" | sed 's/^/  /'
ls -l "$APP_ENV"
echo
echo "Naechster Schritt: sudo deploy-sites awrag && pm2 restart awrag --update-env"
