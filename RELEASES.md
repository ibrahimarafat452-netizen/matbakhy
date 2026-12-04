# Releases

Newest first. One line per production deployment: date (Cairo), Pages deployment id, commit, what changed.
Run `scripts/release-production.sh`; never `wrangler pages deploy` by hand.

## Traps (each one has already cost an outage or a wipe)
1. `wrangler pages deploy` replaces the plain-text env with `wrangler.toml [vars]`. The repo toml has the PREVIEW KV id
   and none of LIBRARY_MULTI / LIBRARY_ENRICH / LIBRARY_SERVE_UNREVIEWED / DISH_AI_ENABLED. Only the release script
   fixes that. Dashboard edits to plain-text vars are overwritten by the next deploy.
2. Never PATCH the Pages project env with values read back from the API: secrets come back redacted and the PATCH
   wipes them (happened 2026-12-04 21:02, recovered). Secrets: GEMINI_API_KEY, GROQ_API_KEY, OPENROUTER_API_KEY,
   CF_AI_TOKEN, TURNSTILE_SECRET, DEVICE_SECRET, IP_SALT, VAPID_PRIVATE_JWK.
3. No Git integration: a push to `main` changes GitHub only.
4. Production KV is `0eab7d0ddb9445c89ef5b01cd60f0d89`; never point production at the staging project's KV.
5. Dish files in `public/library/dish/` are the source of truth, `index.json` mirrors them (indent 2 per dish file,
   `ensure_ascii=False`). A test pins the reviewed count.

## Log
- 2026-12-04 22:19  Surprise is Egyptian-only. Deployment 586a8795 @ 00249c3. `surprisePool` now draws from dishes tagged مصري/egyptian (359 of the indexed dishes); foreign dishes stay reachable by search. 16 live taps at 390/360 returned Egyptian dishes only. Unit test `tests/unit/surprise-pool.test.ts`. Also: `.github/workflows/deploy.yml` no longer runs on push (it would deploy with the repo toml and overwrite production env); manual `workflow_dispatch` only.
- 2026-12-04 22:10  Library-only launch. Deployment c77f34e6 @ ad3c7bc. DISH_AI_ENABLED=0 and the client built without VITE_DISH_AI, so the «سندس تعملها» button is gone. Turn AI back on with `DISH_AI=1 scripts/release-production.sh` once the dish quality gates are proven. Qualifier note («مفيش عندنا ... من غير جمبري») before opening a dish that lacks a typed ingredient; neutral art for ممبار and non-vegetable stuffed dishes; favicon.ico, 404s for sitemap/.env/package.json; sw cache renamed matbakhy-.
- 2026-12-04 PM  QA 3 fixes: dish-by-name AI (empty-ingredients prompt, empty answer no longer ends the chain), `/cook/<uuid>`
  resolves stored AI dishes, no unrelated library dishes for a named dish, dish budget 14 s, method + language quality
  gates, library-first fuzzy dish match, fridge carried-picks notice, minors. Version 1.0.
- 2026-12-04 21:12  Production launch: merge 3c521f0, deployment 96071387 (rollback target before launch: 24e246c7).
