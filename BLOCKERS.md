# BLOCKERS and remaining issues

Everything below needs the owner or a human action. Work continues against the mock provider until then.

## 1. Credentials needed (via vault links, arranged by main)
- [ ] `GEMINI_API_KEY` — Google AI Studio key, restricted to the Gemini API (unrestricted keys are rejected since 2026-06-19, https://discuss.ai.google.dev/t/188396).
- [ ] `GROQ_API_KEY` — console.groq.com free key.
- [ ] `CF_ACCOUNT_ID` + `CF_AI_TOKEN` — Cloudflare account ID + API token with Workers AI permission.
- [ ] `TURNSTILE_SECRET` — Cloudflare Turnstile secret key (Managed site on the app hostname).
- [ ] `TURNSTILE_SITE_KEY` — same site; public by design, chat is fine. Needed at build time as `VITE_TURNSTILE_SITE_KEY`.
- `DEVICE_SECRET` and `IP_SALT` are random values generated at deploy time — NOT needed from him.

## 2. Cloudflare account
- [ ] Cloudflare account + `CLOUDFLARE_API_TOKEN` (Pages + KV edit) and `CLOUDFLARE_ACCOUNT_ID` (chat is fine). Pages project `matbakhy`; deploy via Wrangler API token (see docs/DEPLOYMENT.md, drag-and-drop does not deploy Functions).
- [ ] KV namespace `STATE` (production + preview); paste the IDs into `wrangler.toml` `[[kv_namespaces]]`. Without it, quota/rate-limit/breaker state is per-isolate memory only (weaker).
- [ ] Optional: Cloudflare Rate Limiting rule as the stricter IP limiter (the KV limiter is best-effort and non-atomic by design).
- [ ] Domain decision: `matbakhy.pages.dev` (default) or custom — sets `ALLOWED_ORIGIN` and the Turnstile hostname.

## 3. Licences
- [ ] Never accept model licences (e.g. Meta Llama) on the owner's accounts. Defaults are non-Llama (`gpt-oss` on Groq and Workers AI); a 5016 "licence not accepted" error parks the provider as CONFIG and must surface here, not be auto-accepted.

## 4. Product decisions awaiting the owner
- [x] **App name**: confirmed 2026-12-01 — مطبخي / Matbakhy, in `src/app/config.ts` only. Logo/icons can now use the name (designer).
- [ ] **Launch/indexing**: `index.html` ships `noindex,nofollow` on purpose pre-launch; it alone caps Lighthouse SEO at 0.63. Remove the meta tag when he approves going live.
- [x] **Privacy**: decided 2026-12-01 — NO privacy page and no user-facing notice about providers; no false claims anywhere. Technical practice (quota cookie, hashed IP) stays, unadvertised.
- [ ] `GLOBAL_DAILY_CAP`: the owner's rule was "AUTO = real chain capacity". No explicit cap is set; the chain's own exhaustion handles capacity. Set a number if a hard global ceiling is wanted.
- [ ] Older-apps design-direction pick (separate workstream).

## 5. Measured performance notes
- Phase 7 numbers (old UI, IBM Plex Sans Arabic, CLS ~0.25) are SUPERSEDED: the final UI is loqma-ui (Alexandria, self-hosted). Performance is re-measured on the integrated build at the Phase 8 reviewer gate.
- [ ] Accessibility 1.0, Best Practices 1.0, SEO 0.63 (only `is-crawlable` fails — the deliberate noindex above).
- [ ] Lighthouse PWA: Google removed the PWA category in 12+. Score 1.0 measured with lighthouse@11.7.1 (last version carrying it); offline behavior is covered more strongly by `tests/e2e/pwa.spec.ts` against a killed server.

## 6. Unverified until live smoke (`npm run smoke:ai` with real keys)
- [ ] Free-tier access to `gemini-3.8-flash` (2.5 models are restricted to existing users; free-tier RPD for 3.8-flash unchecked).
- [ ] Gemini `generateContent` structured-output request shape (responseMimeType + responseJsonSchema).
- [ ] Groq `openai/gpt-oss-20b` free-tier availability and its `json_schema` response_format shape.
- [ ] Workers AI OpenAI-compatible endpoint shape and error codes (error fixtures are hand-written from docs).
- [ ] Wrangler's bundling of tsconfig `@/` paths inside functions (imports use relative paths where practical; verify on first deploy).

## 7. Design decisions that were deliberate (recorded so they are not re-litigated)
- Turnstile is verified-when-configured: no `TURNSTILE_SECRET` -> server skips the check (dev default); no `VITE_TURNSTILE_SITE_KEY` -> client sends no token. Both must be set in production.
- The service worker does not control the very first page load (no `clients.claim()`, so `controllerchange` fires only on real updates).
- KV is eventually consistent / non-atomic by design; the concurrency overshoot bound is test-documented.
- CSP keeps `style-src 'unsafe-inline'` (React inline styles / Vite). Revisit with nonces.
- Photo set lives in the separate loqma-ui project; merged in Phase 8, not in this repo.
- **The three known defects below stay as they are.** Ibrahim saw all three on 2026-12-15 (via main, 7:14 PM) and decided to leave them: (a) «ناقصك» on a dish when the spread is a full meal, (b) the voice script on the map screen, (c) the rating dialog that can ask again. Recorded here so nobody reopens them on their own; a fix needs a fresh word from him.
