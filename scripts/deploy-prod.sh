#!/usr/bin/env bash
# Matbakhy production deploy — the lead's plan, end to end.
# Prereqs:
#   - CLOUDFLARE_API_TOKEN in the environment (vault: "Cloudflare API token", Pages:Edit + KV:Edit + Workers AI).
#   - .dev.vars filled with GEMINI_API_KEY / GROQ_API_KEY / CF_AI_TOKEN / TURNSTILE_SECRET (vault, never printed).
#   - Turnstile widget = Managed mode, hostname matbakhy.pages.dev (Ibrahim confirms in chat).
# Usage: bash scripts/deploy-prod.sh
# The script STOPS before announcing anything: the final URL is reported to the team,
# and nothing is promoted until Ibrahim approves public release.
set -euo pipefail
cd "$(dirname "$0")/.."

: "${CLOUDFLARE_API_TOKEN:?set CLOUDFLARE_API_TOKEN in the environment (from the vault, not typed into chat)}"
CF_ACCOUNT_ID="d6a3743e50da5ad2035ca05fbd449d4e"
TURNSTILE_SITEKEY="0x4AAAAAAGbRmw_4IzQm6qad"
export CLOUDFLARE_ACCOUNT_ID="$CF_ACCOUNT_ID"

echo "==> 0. sanity: secret scan of history must be clean before anything leaves this machine"
bash scripts/secret-scan.sh

# --- 1. Pages project (fallback names in order) ---------------------------------------
PROJECT=""
for name in matbakhy matbakhy-app matbakhy-eg; do
  echo "==> 1. trying pages project: $name"
  if npx wrangler pages project create "$name" --production-branch main; then
    PROJECT="$name"; break
  fi
done
[ -n "$PROJECT" ] || { echo "FAIL: no project name available (matbakhy, matbakhy-app, matbakhy-eg all taken)"; exit 1; }
echo "*** FINAL PROJECT NAME: $PROJECT — report this to the team before anything is announced ***"
# keep toml in sync with the real name
sed -i "s/^name = \".*\"/name = \"$PROJECT\"/" wrangler.toml
sed -i "s|ALLOWED_ORIGIN = \"https://.*\.pages\.dev\"|ALLOWED_ORIGIN = \"https://$PROJECT.pages.dev\"|" wrangler.toml

# --- 2. KV namespaces (quota / rate-limit / breaker state) -----------------------------
echo "==> 2. creating KV namespaces"
PROD_JSON=$(npx wrangler kv namespace create QUOTA_KV 2>&1)
PREV_JSON=$(npx wrangler kv namespace create QUOTA_KV_PREVIEW 2>&1)
PROD_ID=$(echo "$PROD_JSON" | grep -oE 'id = "[a-f0-9]+"' | head -1 | cut -d'"' -f2)
PREV_ID=$(echo "$PREV_JSON" | grep -oE 'id = "[a-f0-9]+"' | head -1 | cut -d'"' -f2)
[ -n "$PROD_ID" ] && [ -n "$PREV_ID" ] || { echo "FAIL: could not parse namespace IDs:"; echo "$PROD_JSON"; echo "$PREV_JSON"; exit 1; }
sed -i "s/id = \"REPLACE_WITH_PRODUCTION_NAMESPACE_ID\"/id = \"$PROD_ID\"/" wrangler.toml
sed -i "s/preview_id = \"REPLACE_WITH_PREVIEW_NAMESPACE_ID\"/preview_id = \"$PREV_ID\"/" wrangler.toml
echo "    QUOTA_KV ids recorded in wrangler.toml (decision: Pages + KV accepted 2026-12-01; race documented, Workers+DO is the upgrade path)"

# --- 3. generated secrets (random, never printed, appended to .dev.vars if missing) ----
gen() { openssl rand -hex 32; }
for v in DEVICE_SECRET IP_SALT; do
  grep -q "^$v=" .dev.vars 2>/dev/null || printf '%s=%s\n' "$v" "$(gen)" >> .dev.vars
done

# --- 4. Pages secrets (values piped from .dev.vars; never echoed) ----------------------
echo "==> 4. putting pages secrets"
put_secret() {
  local key="$1"
  local val
  val=$(grep -E "^${key}=" .dev.vars | head -1 | cut -d= -f2-)
  [ -n "$val" ] || { echo "FAIL: $key missing from .dev.vars"; exit 1; }
  printf '%s' "$val" | npx wrangler pages secret put "$key" --project-name "$PROJECT"
  echo "    $key set"
}
for k in GEMINI_API_KEY GROQ_API_KEY CF_AI_TOKEN TURNSTILE_SECRET DEVICE_SECRET IP_SALT; do
  put_secret "$k"
done

# wrangler pages secret put covers PRODUCTION only. Preview needs the dashboard API
# (found the hard way: a preview deploy without this step ran with NO Turnstile gate).
echo "==> 4b. mirroring secrets into the PREVIEW deployment config via the API"
jq -n --rawfile dv .dev.vars '
  ($dv | split("\n") | map(select(length > 0 and (startswith("#") | not)) | split("=") | {key: .[0], value: (.[1:] | join("="))}) | map({(.key): {type: "secret_text", value: .value}}) | add) as $vars
  | {deployment_configs: {preview: {env_vars: $vars}}}' > /tmp/mbk-preview-cfg.json
curl -s -X PATCH "https://api.cloudflare.com/client/v4/accounts/$CLOUDFLARE_ACCOUNT_ID/pages/projects/$PROJECT" \
  -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" -H "content-type: application/json" \
  --data @/tmp/mbk-preview-cfg.json | grep -o '"success":[^,]*' || true
rm -f /tmp/mbk-preview-cfg.json

# --- 5. build + preview deploy + smoke --------------------------------------------------
echo "==> 5. build"
VITE_TURNSTILE_SITE_KEY="$TURNSTILE_SITEKEY" npm run build

echo "==> 6. preview deploy"
PREVIEW_OUT=$(npx wrangler pages deploy dist --project-name "$PROJECT" --branch preview 2>&1)
echo "$PREVIEW_OUT"
PREVIEW_URL=$(echo "$PREVIEW_OUT" | grep -oE 'https://[a-z0-9.-]+\.pages\.dev' | head -1)
echo "==> 7. smoke preview: $PREVIEW_URL"
node scripts/smoke-prod.mjs "$PREVIEW_URL"

# --- 8. production deploy + smoke --------------------------------------------------------
echo "==> 8. production deploy"
npx wrangler pages deploy dist --project-name "$PROJECT" --branch main
echo "==> 9. smoke production: https://$PROJECT.pages.dev"
node scripts/smoke-prod.mjs "https://$PROJECT.pages.dev"

cat <<EOF

==> DONE. Manual steps that remain (need a human/browser):
  1. Dashboard binding (if the Workers AI binding path was approved): Pages > $PROJECT >
     Settings > Bindings > Add > Workers AI, variable name AI. NOTE: enabling Workers AI
     may show a Meta Llama licence prompt — Ibrahim accepts or declines it himself, never us.
  2. Real-host browser pass (cloud browser): open https://$PROJECT.pages.dev, confirm the
     Turnstile widget renders and passes, run a REAL generation, repeat until the quota
     counter shows 0/5, confirm the quota error state appears in Egyptian Arabic.
  3. Lighthouse on the real URL: npx lighthouse https://$PROJECT.pages.dev --only-categories=performance
  4. DO NOT announce or promote the URL until Ibrahim approves public release.
EOF
