#!/usr/bin/env bash
# One-command production release for matbakhy. Run from the repo root on a clean, committed tree:
#   CLOUDFLARE_API_TOKEN=... CLOUDFLARE_ACCOUNT_ID=... scripts/release-production.sh
# Why a script: `wrangler pages deploy` REPLACES the project's plain-text env with wrangler.toml [vars], and the repo
# toml carries the preview KV id and none of the library/dish flags. This builds with the production flags, deploys with
# a temporary copy of the toml (production KV id + flags), restores the toml, then verifies the live version.json carries
# this commit and prints the API probe as a warning (main 2026-12-06).
# Secrets (GEMINI/GROQ/OPENROUTER/CF_AI/TURNSTILE/DEVICE_SECRET/IP_SALT/VAPID) live in the Pages project and survive
# deploys. NEVER PATCH the project env with values read back from the API: secrets come back redacted and would be wiped.
set -euo pipefail
: "${CLOUDFLARE_API_TOKEN:?set CLOUDFLARE_API_TOKEN}" "${CLOUDFLARE_ACCOUNT_ID:?set CLOUDFLARE_ACCOUNT_ID}"
# DISH_AI=1 turns the AI dish-by-name path on. It is a SERVER gate only (DISH_AI_ENABLED); the client reads /api/health at runtime,
# so no build flag is involved and flipping it needs no rebuild. Off for launch (library only) until the quality gates are proven.
DISH_AI=${DISH_AI:-0}
PROD_KV=0eab7d0ddb9445c89ef5b01cd60f0d89
PREVIEW_KV=862793666a31490a84f7cd01bce89962
[ -z "$(git status --porcelain --untracked-files=no)" ] || { echo "tree has uncommitted changes"; exit 1; }
SHA=$(git rev-parse --short HEAD)
npm test --silent
npx tsc --noEmit
# main 2026-12-06: the results screen shipped dead with React #185 (an effect loop) while 1019 unit tests passed, because
# no unit test mounts a screen in a browser. The ux2 specs are the ones that actually render the stove and its cards, so
# they gate the release now. Needs Chrome (channel 'chrome') on the machine running this; it builds its own server.
npx playwright test -c playwright.ui.config.ts --project=ux2
VITE_RATING=1 VITE_OPENING_SCENE=1 VITE_FAGENY=1 VITE_STOVE_SCENE=1 VITE_DAFTAR=1 VITE_WORLD=1 VITE_UX2=1 VITE_EV=1 VITE_DISH_SEARCH=1 \
  VITE_TURNSTILE_SITE_KEY=0x4AAAAAAGbRmw_4IzQm6qad npx vite build
# the same two steps `npm run build` runs after vite: static first paint and the service worker (offline + push)
node scripts/prerender.mjs
node scripts/build-sw.mjs
[ -f dist/sw.js ] || { echo 'dist/sw.js missing'; exit 1; }
trap 'git checkout -- wrangler.toml' EXIT
sed -i "s/$PREVIEW_KV/$PROD_KV/; /^\[vars\]/a LIBRARY_MULTI = \"1\"\nLIBRARY_ENRICH = \"1\"\nLIBRARY_SERVE_UNREVIEWED = \"1\"\nLIBRARY_INTAKE = \"1\"\nDISH_AI_ENABLED = \"$DISH_AI\"" wrangler.toml
printf '{"commit":"%s","built":"%s"}\n' "$SHA" "$(date -u +%FT%TZ)" > dist/version.json
npx wrangler pages deploy dist --project-name matbakhy --branch main --commit-hash "$SHA"
# What proves the release landed is the deployed version.json carrying this commit. The API probe below is a WARNING,
# never a failure: while Cloudflare is in a fail-open window (Pages Functions requests count against the Workers Free
# plan's 100,000/day and, once spent, the Function is bypassed and the static site answers /api/* - main 2026-12-06),
# /api/health returns the app's 404 page. A script that exits non-zero after a successful deploy is worse than no check.
# The CDN edge keeps serving the previous version.json for a minute or two after a deploy (2026-12-07: a correct release
# printed FAIL on the first read and the script stopped), so this polls with a cache-buster and only fails when the
# deployed commit really is wrong after three minutes. An unanswered edge is not a wrong commit either.
live=""
for attempt in $(seq 1 18); do
  got=$(curl -fsS --max-time 10 "https://matbakhy.pages.dev/version.json?release=$SHA&try=$attempt" || true)
  case "$got" in
    *"\"commit\":\"$SHA\""*) live=$got; echo "live version.json: $got (check $attempt)"; break ;;
    *) sleep 10 ;;
  esac
done
if [ -z "$live" ]; then
  last=$(curl -fsS --max-time 10 "https://matbakhy.pages.dev/version.json?release=final" || true)
  echo "FAIL: live version.json does not carry $SHA after 3 minutes of polling (got: ${last:-no answer})"; exit 1
fi
if health=$(curl -fsS --max-time 10 https://matbakhy.pages.dev/api/health 2>/dev/null); then
  echo "api health: $health"
else
  echo "WARN: /api/health did not answer - check for a fail-open window (Workers daily limit) or a Functions problem. The release itself is verified by version.json above."
fi
echo "released $SHA. Add a line to RELEASES.md. Rollback: Cloudflare dashboard > Pages > matbakhy > Deployments > pick the previous one > Rollback."
