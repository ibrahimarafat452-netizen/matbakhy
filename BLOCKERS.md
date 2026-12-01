# BLOCKERS and remaining issues

Everything below needs the owner or a human action. Work continues against the mock provider until then.

## 1. Credentials needed (via vault links, arranged by main)
- [ ] `GEMINI_API_KEY` — Google AI Studio key, restricted to the Gemini API (unrestricted keys are rejected since 2026-06-19, https://discuss.ai.google.dev/t/188396).
- [ ] `GROQ_API_KEY` — console.groq.com free key.
- [ ] `WORKERSAI_ID` + `WORKERSAI_TOKEN` — Cloudflare account ID + API token with Workers AI permission.
- [ ] `TURNSTILE_SECRET` — Cloudflare Turnstile secret key (Managed site on the app hostname).
- [ ] `TURNSTILE_SITE_KEY` — same site; public by design, chat is fine. Needed at build time as `VITE_TURNSTILE_SITE_KEY`.
- `DEVICE_SECRET` and `IP_SALT` are random values generated at deploy time — NOT needed from him.

## 2. Cloudflare account
- [ ] Cloudflare account + Pages project `loqma`; deploy with `npx wrangler pages deploy dist --project-name loqma` (see docs/DEPLOYMENT.md).
- [ ] KV namespace `STATE` (production + preview); paste the IDs into `wrangler.toml` `[[kv_namespaces]]`. Without it, quota/rate-limit/breaker state is per-isolate memory only (weaker).
- [ ] Optional: Cloudflare Rate Limiting rule as the stricter IP limiter (the KV limiter is best-effort and non-atomic by design).
- [ ] Domain decision: `loqma.pages.dev` or custom — sets `ALLOWED_ORIGIN` and the Turnstile hostname.

## 3. Licences
- [ ] Never accept model licences (e.g. Meta Llama) on the owner's accounts. Defaults are non-Llama (`gpt-oss` on Groq and Workers AI); a 5016 "licence not accepted" error parks the provider as CONFIG and must surface here, not be auto-accepted.

## 4. Product decisions awaiting the owner
- [ ] **Final app name + logo**: the name lives in `src/app/config.ts` only; "نطبخ إيه" is NOT applied; icons are wordless until he confirms.
- [ ] **Launch/indexing**: `index.html` ships `noindex,nofollow` on purpose pre-launch; it alone caps Lighthouse SEO at 0.63. Remove the meta tag when he approves going live.
- [ ] **Privacy wording**: final text about external AI providers + hashed-IP rate limiting (currently generic and provisional).
- [ ] `GLOBAL_DAILY_CAP`: the owner's rule was "AUTO = real chain capacity". No explicit cap is set; the chain's own exhaustion handles capacity. Set a number if a hard global ceiling is wanted.
- [ ] Older-apps design-direction pick (separate workstream).

## 5. Measured performance notes (Phase 7 Lighthouse, production build via vite preview)
- [ ] **Performance 0.84–0.86** (target 0.90). Measured cause: CLS ~0.25 dominated by the IBM Plex Sans Arabic webfont swap (0.177 on one home section), plus ~300 ms unused-JS opportunity in the 402 KB (126 KB gzip) index chunk. Preview has no compression; Cloudflare Pages serves brotli + HTTP/2, which improves FCP/LCP but not CLS. Follow-ups if the number must move: size-adjust font fallback or `font-display: optional`; further index-chunk splitting.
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
