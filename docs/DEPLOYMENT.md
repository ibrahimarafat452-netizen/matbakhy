# Deployment — Loqma (لُقمة) on Cloudflare Pages

One Cloudflare Pages project serves the static app (`dist/`) and the API (`functions/`,
the Pages Functions convention). Everything is free-tier.

## 0. What you need first (one-time, from the owner)

See the checklist that accompanies this doc. In short: a Cloudflare account, one KV
namespace, a Turnstile site, and one API key per AI provider. Each secret arrives through
a vault link — never in chat.

## 1. Create the Pages project + KV namespace

```sh
npx wrangler login
npx wrangler pages project create loqma --production-branch main
npx wrangler kv namespace create STATE            # production
npx wrangler kv namespace create STATE --preview  # preview
```

Put the two namespace IDs into `wrangler.toml` under `[[kv_namespaces]]`
(`id` and `preview_id`). Without the binding the API still works, but quota, rate
limits, and the provider circuit breaker fall back to per-isolate memory — weaker.

## 2. Set secrets (production)

```sh
npx wrangler pages secret put GEMINI_API_KEY   --project-name loqma
npx wrangler pages secret put GROQ_API_KEY     --project-name loqma   # fallback 1
npx wrangler pages secret put WORKERSAI_ID     --project-name loqma   # fallback 2 (account ID)
npx wrangler pages secret put WORKERSAI_TOKEN  --project-name loqma   # fallback 2 (API token)
npx wrangler pages secret put TURNSTILE_SECRET --project-name loqma
npx wrangler pages secret put DEVICE_SECRET    --project-name loqma   # random 32+ chars
npx wrangler pages secret put IP_SALT          --project-name loqma   # random 32+ chars
```

Providers with no key are skipped; with none set, the mock provider serves (test only).
The failover order and defaults live in `functions/_lib/providers.ts`.

## 3. Turnstile (anti-abuse challenge)

1. Cloudflare dashboard → Turnstile → Add site → hostname = your Pages domain →
   mode "Managed". You get a **site key** (public) and a **secret key**.
2. Secret key → `TURNSTILE_SECRET` (above). The server verifies every generate request
   when it is set, and answers `CHALLENGE_REQUIRED` (403) on failure.
3. Site key → build-time variable `VITE_TURNSTILE_SITE_KEY` (Pages project settings →
   Environment variables → Production). The client renders the widget only when this is
   set, attaches a fresh single-use token per attempt, and retries once on
   `CHALLENGE_REQUIRED` with a new challenge. Unset = challenge off (local dev default).

## 4. Build and deploy

```sh
npm ci
VITE_TURNSTILE_SITE_KEY=<site-key> npm run build   # tsc + vite + service-worker generation
npx wrangler pages deploy dist --project-name loqma
```

Or connect the repo in the Pages dashboard: build command
`VITE_TURNSTILE_SITE_KEY=<site-key> npm run build`, output directory `dist`.
Security headers ship via `public/_headers` (CSP includes the Turnstile origin).

## 5. Verify after deploy

```sh
curl -s https://<your-pages-domain>/api/health            # { ok: true, ... }
node scripts/smoke-ai.mjs                                  # real-provider smoke, needs keys
```

Open the site, generate once, reload, go offline: the shell, favorites, and cook mode
keep working; a new generation shows the honest offline state (covered by
`tests/e2e/pwa.spec.ts`).

## 6. Local development

```sh
npm install
npm run dev                 # UI + API on the mock provider, no keys needed
npm test                    # unit + integration (mock)
npm run test:e2e            # Playwright against a production build (mock)
```

Real providers locally: copy `.dev.vars.example` to `.dev.vars`, fill keys, then
`npx wrangler pages dev dist -- npm run build` (or set the vars in your shell for the
Vite dev middleware).

## 7. Troubleshooting

| Symptom | Likely cause |
| --- | --- |
| `AI_UNAVAILABLE` on every request | no provider key set, or every provider's breaker is parked (re-probes ~2h) |
| `RATE_LIMITED` with `reason` | quota hit: `DEVICE_DAILY` (5/day per device), `IP_DAILY`, `GLOBAL_DAILY`, or `BURST`; reset at midnight Africa/Cairo |
| `CHALLENGE_REQUIRED` | Turnstile on, token missing/expired/failed — client retries once automatically |
| Quota resets when isolates restart | KV binding `STATE` missing — set the namespace IDs in `wrangler.toml` |
| Widget does not render | `VITE_TURNSTILE_SITE_KEY` missing at build time, or CSP blocks (check `_headers`) |
