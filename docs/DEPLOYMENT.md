# Deployment — Matbakhy (مطبخي) on Cloudflare Pages

One Cloudflare Pages project serves the static app (`dist/`) and the API (`functions/`,
the Pages Functions convention). Everything is free-tier. Deploys run through Wrangler
with an API token (drag-and-drop does not deploy Functions).

## 0. What you need first (one-time, from the owner, via vault links — never in chat)

| Item | Used for |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | Wrangler auth (token with **Pages:Edit**, **KV:Edit** on the account) |
| — | The vault item «Cloudflare Pages deploy API token» was deleted on 2026-12-14 (Cloudflare answered **Authentication error 10000** on it). Matbakhy deploys use **`CLOUDFLARE_API_TOKEN`** and nothing else. |
| `CLOUDFLARE_ACCOUNT_ID` | Wrangler auth (asked in chat, not secret) |
| `GEMINI_API_KEY` | AI provider 1 (Google AI Studio; new keys are authorization keys, sent as `x-goog-api-key` header — already supported) |
| `GROQ_API_KEY` | AI fallback 1 |
| `CF_ACCOUNT_ID` + `CF_AI_TOKEN` | AI fallback 2 (account ID + token with Workers AI read) |
| `TURNSTILE_SECRET` | anti-abuse challenge (server side) |
| Turnstile **site key** | public, build-time var `VITE_TURNSTILE_SITE_KEY` (asked in chat) |

Also generated locally at deploy time (no owner input, never printed): `DEVICE_SECRET`,
`IP_SALT` — random 64 hex chars each (the lead's "DEVICE_COOKIE_SECRET"/"IP_HASH_SALT";
the code names are `DEVICE_SECRET`/`IP_SALT`).

The scripted path does all of it: `bash scripts/deploy-prod.sh` (project create with
fallback names, KV namespaces, secrets, preview then production deploy, HTTP smoke).
The manual commands below document the same steps.

Export the auth vars in every shell that runs Wrangler:

```sh
export CLOUDFLARE_API_TOKEN=<token>
export CLOUDFLARE_ACCOUNT_ID=<account-id>
```

## 1. Create the Pages project + KV namespace

```sh
npx wrangler pages project create matbakhy --production-branch main   # alt names: matbakhy-app, matbakhy-eg
npx wrangler kv namespace create QUOTA_KV          # production
npx wrangler kv namespace create QUOTA_KV_PREVIEW  # preview
```

Put the two namespace IDs into `wrangler.toml` under `[[kv_namespaces]]`
(`id` and `preview_id`). Without the binding the API still works, but quota, rate
limits, and the provider circuit breaker fall back to per-isolate memory — weaker.

Decision record (2026-12-01, accepted by the owner): stay on Pages + KV. KV counters are
non-atomic, so under high concurrency a device can slightly exceed its daily quota (a race
window of one request); the documented upgrade path is Workers + Durable Objects (SQLite
backed, on the free plan: https://developers.cloudflare.com/durable-objects/platform/pricing/).

## 2. Set secrets (production)

```sh
npx wrangler pages secret put GEMINI_API_KEY   --project-name matbakhy
npx wrangler pages secret put GROQ_API_KEY     --project-name matbakhy   # fallback 1
npx wrangler pages secret put CF_ACCOUNT_ID     --project-name matbakhy   # fallback 2 (account ID)
npx wrangler pages secret put CF_AI_TOKEN  --project-name matbakhy   # fallback 2 (API token)
npx wrangler pages secret put TURNSTILE_SECRET --project-name matbakhy
npx wrangler pages secret put DEVICE_SECRET    --project-name matbakhy   # random 32+ chars
npx wrangler pages secret put IP_SALT          --project-name matbakhy   # random 32+ chars
```

Providers with no key are skipped; with none set, the mock provider serves (test only).
The failover order and defaults live in `functions/_lib/providers.ts`.

## 3. Turnstile (anti-abuse challenge)

1. Cloudflare dashboard → Turnstile → Add site → hostname = `matbakhy.pages.dev`
   (plus the custom domain later) → mode "Managed". You get a **site key** (public)
   and a **secret key**.
2. Secret key → `TURNSTILE_SECRET` (above). The server verifies every generate request
   when it is set, and answers `CHALLENGE_REQUIRED` (403) on failure, before any quota
   is consumed.
3. Site key → build-time variable `VITE_TURNSTILE_SITE_KEY` (see build command below).
   The client renders the widget only when this is set, attaches a fresh single-use
   token per attempt, and retries once on `CHALLENGE_REQUIRED` with a new challenge.
   Unset = challenge off (local dev default).

## 4. Build and deploy

```sh
npm ci
VITE_TURNSTILE_SITE_KEY=0x4AAAAAAGbRmw_4IzQm6qad npm run build   # tsc + vite + service-worker generation
npx wrangler pages deploy dist --project-name matbakhy
```

Security headers ship via `public/_headers` (CSP includes the Turnstile origin).

## 5. Verify after deploy

```sh
node scripts/smoke-prod.mjs https://matbakhy.pages.dev   # HTTP smoke on the live deployment
node scripts/smoke-ai.mjs                                 # real-provider key smoke (reads .dev.vars / env)
```

`smoke-prod.mjs` checks: `/api/health` ok, `/api/quota` returns the QuotaInfo shape and
sets the HttpOnly device cookie, a tokenless generate POST is rejected
`CHALLENGE_REQUIRED` 403 (proves the Turnstile gate runs before quota), CORS allows only
the configured origin, CSP present on `/`, and no key material leaks in responses.
It runs no real generation — that is the one manual check: open the site, generate
once, confirm the counter drops 5 → 4, reload, go offline and confirm the shell,
favorites, and cook mode keep working (covered locally by `tests/e2e/pwa.spec.ts`).

## 6. Known limit: quota counters are best-effort (accepted 2026-12-01)

Quota and rate-limit counters live in KV (`functions/_lib/quota.ts`). KV writes are
read-increment-write and NOT atomic, and reads are eventually consistent (~60s global
propagation). Consequences:

- Concurrent same-device requests can both pass the check: a determined user can exceed
  the 5/day cap by a few generations. Bounded by Turnstile, the hashed-IP daily cap
  (60/day), the burst limit (6/min), and the optional `GLOBAL_DAILY_CAP`.
- The quota pill can read stale for seconds right after a generation; it self-heals.
- If the KV binding is missing, limits degrade to per-isolate memory (weaker, still
  non-zero); if KV is down, quota degrades to unlimited rather than blocking users.

Decision (accepted by main, 2026-12-01): keep Pages + KV and accept the race. Upgrade
path if abuse or counter accuracy ever becomes a real issue: move to Workers + Durable
Objects (SQLite-backend DOs are on the Workers Free plan, 100k requests/day included,
which fits this app's volume easily).

## 7. Local development

```sh
npm install
npm run dev                 # UI + API on the mock provider, no keys needed
npm test                    # unit + integration (mock)
npm run test:e2e            # Playwright against a production build (mock)
```

Real providers locally: copy `.dev.vars.example` to `.dev.vars`, fill keys, then
`npx wrangler pages dev dist -- npm run build` (or set the vars in your shell for the
Vite dev middleware).

## 8. Troubleshooting

| Symptom | Likely cause |
| --- | --- |
| `AI_UNAVAILABLE` on every request | no provider key set, or every provider's breaker is parked (re-probes ~2h) |
| `RATE_LIMITED` with `reason` | quota hit: `DEVICE_DAILY` (5/day per device), `IP_DAILY`, `GLOBAL_DAILY`, or `BURST`; reset at midnight Africa/Cairo |
| `CHALLENGE_REQUIRED` | Turnstile on, token missing/expired/failed — client retries once automatically |
| Quota resets when isolates restart | KV binding `QUOTA_KV` missing — set the namespace IDs in `wrangler.toml` |
| Widget does not render | `VITE_TURNSTILE_SITE_KEY` missing at build time, or CSP blocks (check `_headers`) |
| `wrangler` 401/403 | `CLOUDFLARE_API_TOKEN` missing or lacks Pages/KV edit on the account |

## 9. CI/CD (GitHub Actions)

`.github/workflows/deploy.yml` runs on every push and pull request:
typecheck -> lint -> vitest -> secret scan -> e2e (Playwright) -> build, then deploy.
A failing step blocks the deploy; there is no path around the gate.

- Push to `main` deploys **production** (project `matbakhy`, branch `main`).
- Pushes to other branches and pull requests deploy **preview** only, under their branch name.
- Deploys use `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` from GitHub Actions secrets (set via the API, never committed or printed).
- Cloudflare Pages deployments are atomic: visitors keep the previous deployment until the new one is fully promoted, so a deploy never disrupts in-flight users.

### Rollback (one command)

Pages keeps every previous deployment. Two options:

1. One command, goes through CI: `git revert <bad-sha> && git push origin main` — the gate runs and the reverted build deploys.
2. Instant, no CI: Cloudflare dashboard -> Pages -> `matbakhy` -> Deployments -> pick the previous production deployment -> "Rollback to this deployment".

Option 2 leaves the repo unchanged; follow it with option 1 so `main` matches what users see.

## Routing: what a root file changes, and what it does not

Measured on 2026-12-05 across all 100 deployments of this project.

The API has never been served in production. `GET /api/health` has never returned JSON from this
project: on every deployment it returned either the app shell at 200 (deployments without a root
`404.html`) or the 404 page at 404 (deployments with one). `wrangler pages deploy` reports
"Uploading Functions bundle", the Pages API reports the deployment with `uses_functions: true`, and
`wrangler pages functions build` compiles the bundle with the `api/health` route in it, so neither the
build log nor the project metadata tells you the Functions are not being invoked. An explicit
`_routes.json` with `include: ["/*"]` does not change it either.

What a root `404.html` does change is the static fallback's status: with it, an unmatched path is a
404 with that page; without it, an unmatched path is the app shell at 200. Keep the 404 page: a
truthful 404 is a better signal than a 200 that is HTML, and the app's client treats both as "no
server" (7a985c5, 8c8ca30).

Rule: a new file at the site root changes the fallback for every path that is not a static asset, so
deploy it to a throwaway preview branch and check `GET /api/health` there before it ships - including
when Functions are already broken, because the status it returns is the only signal clients get.
