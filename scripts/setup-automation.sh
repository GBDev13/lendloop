#!/usr/bin/env bash
# Sets up the n8n side of LendLoop for local development:
#   1. generates the secrets that do not exist yet
#   2. starts n8n and Mailpit
#   3. uploads the Convex environment (needs `npx convex dev` running for a local deployment)
#   4. creates the n8n credentials and imports and publishes the workflows
# Safe to run again: existing secrets are kept, imports overwrite by id.
set -euo pipefail
cd "$(dirname "$0")/.."

N8N_ENV=n8n/.env
CONVEX_ENV=.env.convex
CONTAINER=lendloop-n8n

read_var() { grep -E "^$2=" "$1" 2>/dev/null | head -1 | cut -d= -f2- || true; }

# Sets KEY in FILE to a fresh random value, unless it already has one.
ensure_secret() {
  local file=$1 key=$2
  if [ -z "$(read_var "$file" "$key")" ]; then
    local value; value=$(openssl rand -hex 32)
    if grep -qE "^$key=" "$file"; then
      local tmp; tmp=$(mktemp)
      sed "s|^$key=.*|$key=$value|" "$file" > "$tmp" && cat "$tmp" > "$file" && rm "$tmp"
    else
      echo "$key=$value" >> "$file"
    fi
    echo "  generated $key"
  fi
}

echo "1/4 Secrets"
[ -f "$N8N_ENV" ] || cp n8n/.env.example "$N8N_ENV"
[ -f "$CONVEX_ENV" ] || cp .env.convex.example "$CONVEX_ENV"
chmod 600 "$N8N_ENV" "$CONVEX_ENV"
ensure_secret "$N8N_ENV" N8N_ENCRYPTION_KEY
ensure_secret "$CONVEX_ENV" N8N_WEBHOOK_SECRET
ensure_secret "$CONVEX_ENV" N8N_API_SECRET

# The issuer is filled in once, in .env.local next to the other Clerk values.
issuer=$(read_var .env.local CLERK_JWT_ISSUER_DOMAIN)
if [ -z "$issuer" ]; then
  echo "CLERK_JWT_ISSUER_DOMAIN is empty in .env.local. Fill it in and run this again." >&2
  exit 1
fi
tmp=$(mktemp)
sed "s|^CLERK_JWT_ISSUER_DOMAIN=.*|CLERK_JWT_ISSUER_DOMAIN=$issuer|" "$CONVEX_ENV" > "$tmp" && cat "$tmp" > "$CONVEX_ENV" && rm "$tmp"

echo "2/4 Starting n8n and Mailpit"
docker compose -f n8n/docker-compose.yml --env-file "$N8N_ENV" up -d
until curl -sf http://127.0.0.1:5678/healthz > /dev/null; do sleep 1; done

echo "3/4 Uploading the Convex environment"
npx convex env set --force --from-file "$CONVEX_ENV"

echo "4/4 n8n credentials and workflows"
# The credentials file holds secrets in clear text, so it lives only in a
# private temp file here and in the container's /tmp for the import.
creds=$(mktemp)
trap 'rm -f "$creds"' EXIT
chmod 600 "$creds"
cat > "$creds" <<JSON
[
  { "id": "lendloopWebhookSig", "name": "LendLoop webhook signing secret", "type": "crypto",
    "data": { "hmacSecret": "$(read_var "$CONVEX_ENV" N8N_WEBHOOK_SECRET)" } },
  { "id": "lendloopConvexApi", "name": "LendLoop Convex API", "type": "httpHeaderAuth",
    "data": { "name": "Authorization", "value": "Bearer $(read_var "$CONVEX_ENV" N8N_API_SECRET)" } },
  { "id": "lendloopSmtp00001", "name": "LendLoop SMTP", "type": "smtp",
    "data": { "user": "", "password": "", "host": "mailpit", "port": 1025, "secure": false, "disableStartTls": true } }
]
JSON
docker cp "$creds" "$CONTAINER:/tmp/lendloop-credentials.json" > /dev/null
docker exec -u root "$CONTAINER" chown node /tmp/lendloop-credentials.json
docker exec -u node "$CONTAINER" n8n import:credentials --input=/tmp/lendloop-credentials.json
docker exec -u node "$CONTAINER" rm /tmp/lendloop-credentials.json

docker exec -u node "$CONTAINER" n8n import:workflow --separate --input=/workflows
# The error handler goes first so the other two can point at a published workflow.
for id in lendloopErrors0001 lendloopNotify0001 lendloopOverdue001; do
  docker exec -u node "$CONTAINER" n8n publish:workflow --id="$id"
done

echo
echo "Done. n8n: http://localhost:5678   Mailpit: http://localhost:8025"
