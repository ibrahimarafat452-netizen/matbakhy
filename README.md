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

## Deploy

See `docs/DEPLOYMENT.md` (Cloudflare Pages + KV + Turnstile, step by step).

## Architecture (map)

- `src/contract/` — the shared API contract (schemas, taxonomy snapshot, storage types,
  README + CHANGELOG). Single source of truth; `src/lib/recipe-engine/schema.ts` re-exports it.
- `functions/` — the API (Pages Functions): `api/recipes/generate`, `api/quota`, `api/health`.
  `_lib/` holds validation, sanitization, prompt building, the provider chain + circuit
  breaker, quota/rate limiting (device daily, hashed-IP daily, burst, optional global cap),
  and the mock provider (dev/test only, never presented as real).
- `src/lib/` — client libs: API client (typed errors, Turnstile flow), strings (all user
  text, Egyptian Arabic), taxonomy, PWA (SW registration, update banner, install prompt),
  reportError (thin hook, no vendor).
- `src/pages/`, `src/components/`, `src/features/` — UI. Design is the owner's.
- `scripts/` — build-icons (SVG -> PNG icons), build-sw (service worker), smoke-ai, contrast.
- `tests/unit`, `tests/integration`, `tests/e2e` — vitest + Playwright.

## Hard rules (from the spec)

No accounts, no payments, no nutrition numbers, no health claims, no fake ratings. The AI
API key is server-side only. Raw AI output is never shown (validated + sanitized first).
The mock provider is for development and tests only. The app name lives in exactly one
place: `src/app/config.ts`.
