# Matbakhy (مطبخي)

Egyptian-Arabic web app: pick the ingredients you have, get 3 dishes you can actually cook
today. No accounts, no payments, no ads. React + Vite frontend, Cloudflare Pages Functions
API, AI provider chain with automatic failover.

## Quick start (mock, no keys)

```sh
npm install
npm run dev          # UI + API on the built-in mock provider
npm test             # unit + integration
npm run test:e2e     # Playwright against a production build
npm run build        # tsc + vite + service worker generation -> dist/
```

## Real AI providers

Copy `.dev.vars.example` to `.dev.vars` and add keys (Gemini primary; Groq and Workers AI
fallbacks — any subset works, missing providers are skipped). Provider chain, failover
rules, and defaults: `functions/_lib/providers.ts` + `functions/_lib/chain.ts`.
Smoke-test the real chain: `npm run smoke:ai`.

## Release (production)

One command, from a clean committed tree:

```sh
CLOUDFLARE_API_TOKEN=... CLOUDFLARE_ACCOUNT_ID=d6a3743e50da5ad2035ca05fbd449d4e scripts/release-production.sh
```

It runs the tests and tsc, builds with the production flags, deploys with the production KV id and library/dish flags
(a temporary copy of `wrangler.toml`, restored afterwards), and checks `/api/health`. Then add a line to `RELEASES.md`.
The Pages project has NO Git integration: pushing to GitHub does not deploy. Read the traps in `RELEASES.md` first.
Rollback: `ROLLBACK.md` (dashboard > Pages > matbakhy > Deployments > previous deployment > Rollback). Setup details:
`docs/DEPLOYMENT.md`. The version shown in Settings is `src/version.ts`.

## Architecture (map)

- `src/contract/` - the shared API contract (schemas, taxonomy snapshot, storage types). Single source of truth;
  `src/lib/recipe-engine/schema.ts` re-exports it.
- `functions/` - the API (Pages Functions): `api/recipes/generate`, `api/quota`, `api/health`, `_middleware.ts`.
  `_lib/` holds `handler.ts` (the request pipeline), `chain.ts` (provider chain, retries, quality gates),
  `dish-quality.ts` (method and language gates for AI dishes), `library.ts` (library matching and ranking),
  `prompt.ts`, `providers.ts`, `quota.ts` (device/IP/burst/global limits).
- `src/lib/` - client libs: API client (typed errors, Turnstile flow), `library/dishSearch.ts` (offline dish-name search),
  taxonomy, strings, PWA, storage.
- `src/ui/` - screens (`pages/`), components, Arabic copy (`strings/ar.ts`, `components/*/copy.ts`), app store.
- `public/library/` - the dish library: one file per dish in `dish/` is the source of truth, `index.json` mirrors it.
- `scripts/` - build-sw, release-production.sh, live-hash.sh, audits. `ops/scratch/` - old one-off probe and screenshot
  scripts, kept for history, not part of the build.
- `tests/unit`, `tests/integration`, `tests/audit`, `tests/e2e` - vitest and Playwright.

## Hard rules (from the spec)

No accounts, no payments, no nutrition numbers, no health claims, no fake ratings. The AI
API key is server-side only. Raw AI output is never shown (validated + sanitized first).
The mock provider is for development and tests only. The app name lives in exactly one
place: `src/ui/strings/ar.ts` (`app.name`).
