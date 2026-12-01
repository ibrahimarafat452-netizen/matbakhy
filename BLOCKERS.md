# BLOCKERS

Everything below needs the owner or a human action. Work continues against the mock provider until then.

## Credentials needed (via vault links, arranged by main)
- [ ] `GEMINI_API_KEY` — Google AI Studio key, restricted to the Gemini API (unrestricted keys are rejected since 2026-06-19, https://discuss.ai.google.dev/t/188396).
- [ ] `GROQ_API_KEY` — console.groq.com free key.
- [ ] `WORKERSAI_ID` + `WORKERSAI_TOKEN` — Cloudflare account ID + API token with Workers AI permission.
- [ ] `DEVICE_SECRET` — random 32-byte hex (can be generated locally, no account needed).
- [ ] `IP_SALT` — random string.
- [ ] `TURNSTILE_SECRET` (+ site key for the frontend in Phase 4/7) — Cloudflare Turnstile, free.

## Cloudflare account
- [ ] Cloudflare account + Pages project `loqma`; run `wrangler pages deploy` (see wrangler.toml).
- [ ] KV namespace `LOQMA_STATE`; paste the id into wrangler.toml (`[[kv_namespaces]] id`).
- [ ] Optional: Cloudflare Rate Limiting rule as the stricter IP limiter (the KV limiter is best-effort and non-atomic by design).

## Licences
- [ ] Never accept model licences (e.g. Meta Llama) on the owner's accounts. Workers AI defaults to a non-Llama model; a 5016 "licence not accepted" error parks the provider as CONFIG and must surface here, not be auto-accepted.

## Unverified until live smoke (`npm run smoke:ai` with real keys)
- [ ] Free-tier access to `gemini-3.8-flash` (2.5 models are restricted to existing users; free-tier RPD for 3.8-flash unchecked).
- [ ] Gemini `generateContent` structured-output request shape (responseMimeType + responseJsonSchema).
- [ ] Groq `openai/gpt-oss-20b` free-tier availability and its `json_schema` response_format shape.
- [ ] Workers AI OpenAI-compatible endpoint shape and error codes (error fixtures are hand-written from docs).
- [ ] Wrangler's bundling of tsconfig `@/` paths inside functions (imports use relative paths where practical; verify on first deploy).

## Open product decisions (reported, awaiting answers)
- [ ] `GLOBAL_DAILY_CAP`: the owner's rule was "AUTO = real chain capacity". No explicit cap is set; the chain's own exhaustion handles capacity. Set a number if a hard global ceiling is wanted.
- [ ] Privacy text about AI providers: final wording with Ibrahim at the end (Phase 5 settings/privacy screen).
- [ ] CSP keeps `style-src 'unsafe-inline'` (React inline styles / Vite). Revisit with nonces.
