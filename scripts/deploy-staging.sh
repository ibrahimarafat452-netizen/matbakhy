#!/usr/bin/env bash
# Matbakhy staging deploy (matbakhy-staging). Refuses to deploy with production bindings:
# staging must never write the production KV, must be APP_ENV=staging, and must not require Turnstile.
# Prereq: CLOUDFLARE_API_TOKEN in the environment (vault). Usage: bash scripts/deploy-staging.sh <commit-hash>
set -euo pipefail
cd "$(dirname "$0")/.."
HASH="${1:-$(git rev-parse --short HEAD)}"
: "${CLOUDFLARE_API_TOKEN:?set CLOUDFLARE_API_TOKEN in the environment (from the vault, not typed into chat)}"
export CLOUDFLARE_ACCOUNT_ID="d6a3743e50da5ad2035ca05fbd449d4e"
PROD_KV="862793666a31490a84f7cd01bce89962"
STAGING_KV="0eab7d0ddb9445c89ef5b01cd60f0d89"

cp wrangler.toml /tmp/wrangler.toml.staging-bak
restore() { cp /tmp/wrangler.toml.staging-bak wrangler.toml; }
trap restore EXIT

python3 - <<PY
s = open('wrangler.toml').read()
s = s.replace('APP_ENV = "production"', 'APP_ENV = "staging"')
s = s.replace('INVENT_ENABLED = "0"', 'INVENT_ENABLED = "1"')
s = s.replace('EV_ENABLED = "0"', 'EV_ENABLED = "1"')
import os
s = s.replace('[vars]', '[vars]\nLIBRARY_ENRICH = "1"\nLIBRARY_MULTI = "1"  # multi-dish results (UX2): staging first, production unset = OFF\n# AI enrichment (meal fit, variety, no repeats, invention deny list): staging first, production unset = OFF', 1)
if os.environ.get('STAGING_LIVE_AI') != '1': s = s.replace('[vars]', '[vars]\nAI_PROVIDERS = "mock"  # staging default: explicit mock; STAGING_LIVE_AI=1 deploys with the real chain', 1)  # staging tests invent mode; production stays dark until the owner approves
s = s.replace('ALLOWED_ORIGIN = "https://matbakhy.pages.dev"', 'ALLOWED_ORIGIN = "https://matbakhy-staging.pages.dev"')
s = s.replace('TURNSTILE_SITEKEY = "0x4AAAAAAGbRmw_4IzQm6qad"', '# TURNSTILE_SITEKEY intentionally unset on staging')
s = s.replace('id = "$PROD_KV"', 'id = "$STAGING_KV"').replace('preview_id = "a20fc6fb0eef4dfe976f8fbb0b817706"', 'preview_id = "$STAGING_KV"')
open('wrangler.toml', 'w').write(s)
PY

# Refuse a staging deploy with production bindings (reviewer/owner rule after the 2026-12-02 overlap).
grep -q 'APP_ENV = "staging"' wrangler.toml || { echo "REFUSE: APP_ENV is not staging"; exit 1; }
grep -q "$STAGING_KV" wrangler.toml || { echo "REFUSE: staging KV binding missing"; exit 1; }
grep -q "$PROD_KV" wrangler.toml && { echo "REFUSE: production KV id in staging config"; exit 1; }
grep -q '^TURNSTILE_SITEKEY' wrangler.toml && { echo "REFUSE: Turnstile sitekey set for staging"; exit 1; }

VITE_RATING=1 VITE_OPENING_SCENE=1 VITE_FAGENY=1 VITE_STOVE_SCENE=1 VITE_DAFTAR=1 VITE_WORLD=1 VITE_UX2=1 VITE_EV=1 VITE_DISH_SEARCH=1 npm run build # VITE_RATING on per main 8:10; VITE_OPENING_SCENE on for the fridge direction (owner rejected the static scene 7:52, fridge is the designer replacement per main 7:56); VITE_STOVE_SCENE on for the unified-world stove scene (main 8:44)
# main 2026-12-05: staging reports its own commit, the way production does (release-production.sh writes the same file).
# Without it staging had no way to say which build it was serving.
printf '{"commit":"%s","built":"%s","env":"staging"}\n' "$HASH" "$(date -u +%FT%TZ)" > dist/version.json
npx wrangler pages deploy dist --project-name matbakhy-staging --branch main --commit-hash "$HASH" --commit-message "staging $HASH"
sleep 8; echo "PREFLIGHT /api/health: $(curl -s https://matbakhy-staging.pages.dev/api/health)"
echo "STAGING DEPLOYED: $HASH (verify: curl -s https://matbakhy-staging.pages.dev/api/quota)"
