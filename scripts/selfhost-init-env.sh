#!/bin/sh
# awRAG.io — erzeugt .env fuer den Self-Host-Stack.
#
#   ./scripts/selfhost-init-env.sh
#
# Schreibt Zufalls-Secrets (Postgres, JWT, Embedding) und leitet daraus die
# beiden oeffentlichen JWTs ab. Ohne diese Ableitung passt die Signatur von
# GoTrue nicht zur Pruefung in PostgREST, und jede Anmeldung scheitert mit 401.
#
# Vorhandene .env wird NICHT ueberschrieben (ausser --force). Die JWT-Werte
# werden nur beim ersten Lauf erzeugt; ein spaeterer Wechsel von JWT_SECRET
# macht alle bestehenden Sitzungen ungueltig.

set -eu

cd "$(dirname "$0")/.."

ENV_FILE=.env
EXAMPLE=.env.example

if [ "${1:-}" != "--force" ] && [ -f "$ENV_FILE" ]; then
  echo "$ENV_FILE existiert bereits. Abbruch (--force ueberschreibt)." >&2
  exit 1
fi

command -v openssl >/dev/null 2>&1 || { echo "openssl fehlt." >&2; exit 1; }

rand_b64() { openssl rand -base64 "$1" | tr -d '\n' | tr '/+' '_-' | tr -d '='; }
rand_hex() { openssl rand -hex "$1"; }

b64url() {
  openssl base64 -A | tr '+/' '-_' | tr -d '='
}

# sign_jwt <payload-json> -> vollstaendiges JWT (HS256, JWT_SECRET)
sign_jwt() {
  payload=$1
  header='{"alg":"HS256","typ":"JWT"}'
  h=$(printf '%s' "$header" | b64url)
  p=$(printf '%s' "$payload" | b64url)
  sig=$(printf '%s.%s' "$h" "$p" | openssl dgst -sha256 -hmac "$JWT_SECRET" -binary | b64url)
  printf '%s.%s.%s' "$h" "$p" "$sig"
}

POSTGRES_PASSWORD=$(rand_b64 32)
# GoTrue verlangt mindestens 32 Zeichen; 48 Byte base64 sind sicher darueber.
JWT_SECRET=$(rand_b64 48)
EMBEDDING_API_KEY=$(rand_hex 24)

# iat/exp bewusst weit in der Zukunft: die beiden Schluessel sind statisch.
NOW=1766000000
EXP=2081000000
ANON_KEY=$(sign_jwt "{\"iss\":\"supabase\",\"ref\":\"selfhost\",\"role\":\"anon\",\"iat\":$NOW,\"exp\":$EXP}")
SERVICE_KEY=$(sign_jwt "{\"iss\":\"supabase\",\"ref\":\"selfhost\",\"role\":\"service_role\",\"iat\":$NOW,\"exp\":$EXP}")

cp "$EXAMPLE" "$ENV_FILE"

# Werte setzen, ohne die Datei per Hand zu editieren (sed -i portabel halten).
set_key() {
  key=$1
  value=$2
  tmp=$(mktemp)
  KEY="$key" VALUE="$value" awk '
    BEGIN { k = ENVIRON["KEY"]; v = ENVIRON["VALUE"]; done = 0 }
    index($0, k "=") == 1 && !done { print k "=" v; done = 1; next }
    { print }
    END { if (!done) print k "=" v }
  ' "$ENV_FILE" > "$tmp"
  mv "$tmp" "$ENV_FILE"
}

set_key POSTGRES_PASSWORD "$POSTGRES_PASSWORD"
set_key JWT_SECRET "$JWT_SECRET"
set_key SUPABASE_ANON_KEY "$ANON_KEY"
set_key NEXT_PUBLIC_SUPABASE_ANON_KEY "$ANON_KEY"
set_key SUPABASE_SERVICE_ROLE_KEY "$SERVICE_KEY"
set_key EMBEDDING_API_KEY "$EMBEDDING_API_KEY"

chmod 600 "$ENV_FILE"

cat <<EOF
$ENV_FILE geschrieben (Rechte 600).

Enthalten: Postgres-Passwort, JWT_SECRET, ANON- und SERVICE_ROLE-Key, Embedding-Token.
Noch offen (selbst eintragen): AI_SERVICE_URL / AI_SERVICE_KEY / AI_MODEL_ID
(OpenAI-kompatibler Endpunkt, BYO-Key).

Naechster Schritt:
  docker compose -f compose.selfhost.yaml up -d --build
EOF
