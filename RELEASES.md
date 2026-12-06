# Releases

Newest first. One line per production deployment: date (Cairo), Pages deployment id, commit, what changed.
Run `scripts/release-production.sh`; never `wrangler pages deploy` by hand.

## Traps (each one has already cost an outage or a wipe)
1. `wrangler pages deploy` replaces the plain-text env with `wrangler.toml [vars]`. The repo toml has the PREVIEW KV id
   and none of LIBRARY_MULTI / LIBRARY_ENRICH / LIBRARY_SERVE_UNREVIEWED / DISH_AI_ENABLED. Only the release script
   fixes that. Dashboard edits to plain-text vars are overwritten by the next deploy.
2. A guard that searches for a flag name can pass on a comment. `wrangler.toml` mentions LIBRARY_MULTI in a comment
   above `[vars]`, so a hand-deploy helper that inserts the flags only `if 'LIBRARY_MULTI' not in file` silently does
   nothing, and the deploy that follows still wipes the project env to a `[vars]` block with no flags. That is how
   production ran single mode for a whole night of deploys on 2026-12-06 while every deploy verified green (recovered
   08:17 by `scripts/release-production.sh`). A check that passes while doing nothing is worse than no check: test the
   edit, not the guard - after injecting, assert the line itself exists (`grep -q '^LIBRARY_MULTI = "1"' wrangler.toml`).
3. Never PATCH the Pages project env with values read back from the API: secrets come back redacted and the PATCH
   wipes them (happened 2026-12-04 21:02, recovered). Secrets: GEMINI_API_KEY, GROQ_API_KEY, OPENROUTER_API_KEY,
   CF_AI_TOKEN, TURNSTILE_SECRET, DEVICE_SECRET, IP_SALT, VAPID_PRIVATE_JWK.
4. No Git integration: a push to `main` changes GitHub only.
5. Production KV is `0eab7d0ddb9445c89ef5b01cd60f0d89`; never point production at the staging project's KV.
6. Dish files in `public/library/dish/` are the source of truth, `index.json` mirrors them (indent 2 per dish file,
   `ensure_ascii=False`). A test pins the reviewed count.

## Log
- 2026-12-06 08:17  Flags restored, released through `scripts/release-production.sh`. Deployment 7e1d782e @ 23c6551.
  The four flags were found unset on the project: every hand `wrangler pages deploy` since the 4 December launch had
  replaced the plain-text env with a `[vars]` block carrying none of them, so production had been running the library
  in single mode (one dish, no near misses, no chip step-down, no paging). Restored: LIBRARY_MULTI=1, LIBRARY_ENRICH=1,
  LIBRARY_SERVE_UNREVIEWED=1, DISH_AI_ENABLED=0. Verified from the Cloudflare API and live: كبدة + صحي+سريع+اقتصادي
  answers 200 with eg-029 and eg-028 (it was 422), رز+لبن answers 200 with the pair and names «healthy», «غيّرهم» pages
  14 dishes to 26 different ones. Same commit also carries the economy cost rule: 30 EGP a portion, economy 352 -> 338.
- 2026-12-04 22:19  Surprise is Egyptian-only. Deployment 586a8795 @ 00249c3. `surprisePool` now draws from dishes tagged مصري/egyptian (359 of the indexed dishes); foreign dishes stay reachable by search. 16 live taps at 390/360 returned Egyptian dishes only. Unit test `tests/unit/surprise-pool.test.ts`. Also: `.github/workflows/deploy.yml` no longer runs on push (it would deploy with the repo toml and overwrite production env); manual `workflow_dispatch` only.
- 2026-12-04 22:10  Library-only launch. Deployment c77f34e6 @ ad3c7bc. DISH_AI_ENABLED=0 and the client built without VITE_DISH_AI, so the «سندس تعملها» button is gone. Turn AI back on with `DISH_AI=1 scripts/release-production.sh` once the dish quality gates are proven. Qualifier note («مفيش عندنا ... من غير جمبري») before opening a dish that lacks a typed ingredient; neutral art for ممبار and non-vegetable stuffed dishes; favicon.ico, 404s for sitemap/.env/package.json; sw cache renamed matbakhy-.
- 2026-12-04 PM  QA 3 fixes: dish-by-name AI (empty-ingredients prompt, empty answer no longer ends the chain), `/cook/<uuid>`
  resolves stored AI dishes, no unrelated library dishes for a named dish, dish budget 14 s, method + language quality
  gates, library-first fuzzy dish match, fridge carried-picks notice, minors. Version 1.0.
- 2026-12-04 21:12  Production launch: merge 3c521f0, deployment 96071387 (rollback target before launch: 24e246c7).
- 2026-12-05 02:06  Dish descriptions batch 1 of the template rewrite (40 dishes, af-001…ar-022) + the shape gate. Every description is one real Egyptian sentence about the dish built from its own lines and steps; the build template «الاسم، طبق كذا» is gone from the generator (`describeFromLines`). Gate: `tests/unit/description-shape.test.ts`, which also flags name-only stubs and is scoped by `tests/fixtures/description-todo.json` (309 ids left: 221 template + 88 name-only stubs) until the batches finish.
- 2026-12-05 02:04  Deployment 44ec40c6 @ 391db64. QA 1-3: the backdrop outside the dish sheet says «قفل» like the button (no «اقفل الشاشة» left in the bundle); the home dish-search quota line uses the app's one sentence; the quota day is the Cairo day (live resetAt = 00:00 Cairo), and the client now re-asks the server when its resetAt passes, so a tab open across midnight gets its allowance back and the AI button returns. Test `tests/unit/one-voice.test.ts`.
- 2026-12-05 01:58  Deployment 154222f2 @ 1cdd1bb. A meal with nothing ready steps down one meal (ready dishes only, never a dessert), and a dish whose name carries a pick keeps precedence (hm-032 for tomato + cucumber). Honey-sweet pastries and breakfast-only sweet dishes count as desserts, so dinner دقيق+لبن+شوفان no longer returns كريب بالعسل or فطير بالجبنة والعسل. olive_oil is pantry in both taxonomies. Tests in `tests/unit/spread-ready-first.test.ts`.
- 2026-12-05 01:52  @ 3ea4cb2. Flour on عجة is optional, so the false «ناقصك دقيق» is gone (coverage rule: only an essential ingredient blocks).
- 2026-12-05 01:4x  @ 64e973c results survive reload; @ 3ab1dbd stove sheet focus trap, quiet quota line, stove nudge; @ 15dae17 row images, second close button, quota voice, بطاطس chip, SW takeover; @ 4bb29b9 spread leads ready, no dessert at dinner, meal narrowing; @ 9be02a1 focus trap on sheets.
- 2026-12-05 02:16  The first generation asks for three recipes instead of one, so the stove fills up to three pots (a multi-pick dinner came back as a single card while the library held four ready dishes). The spent-quota line is one sentence everywhere (errors.quota, quotaText, the server hint, the results allowance line, the home dish search). Test `tests/unit/one-voice.test.ts`.
- 2026-12-05 02:34  A multi-pick answers every pick: in `multiLibrary`, a pick with no dish left after the meal gate steps to the nearest meal on its own (ready first, a dish whose name carries the pick leading inside its pick). Dinner ملوخية+سجق+بامية used to return one card (eg-030); it now returns ready بامية and ملوخية dishes beside it. Test in `tests/unit/spread-ready-first.test.ts`.
- 2026-12-05 02:42  Multi-pick spread: one best dish per pick first (ready, this meal's tag before a widened one, a dish whose name carries the pick first), then the leftovers, so three pots are not all one vegetable. Cards now carry «فيه: …» naming the picks they hold, and a dish of another meal says «من الغدا». The quota line is a readable chip above the stove art instead of text over it.
- 2026-12-05 02:54  One dish per pick now wins over a second dish of the same pick: the served order keeps the first dish, then lifts the best READY dish of every pick it does not answer (dinner ملوخية+سجق+بامية now has to show سجق). The dish card's meta is one ellipsised line («فيه: … · من الغدا · جديدة من سندس») so the tag can no longer overflow the card, and the mascot bubble is lifted on 360.
- 2026-12-05 02:58  A pick whose only dish is a near miss now takes its place in the first page: the spread falls back to the pick's best dish when it has no ready one, and the first page is served in that order (paging keeps ready-first zones). So dinner ملوخية+سجق+بامية shows a سجق dish with an honest «ناقصك» instead of a second okra dish.
- 2026-12-06 21:36  One release through `scripts/release-production.sh` @ 52b9c4d (gate: vitest 1070 passed, tsc, Playwright ux2 22/22). Item 4 (104px cards, 14px gap, text controls bottom-left/right), items 6 and 10 (wait time from data, 74 dishes, card badge, quick = active + wait), item 3 (Turnstile card on tap, the 25s Loading clock waits while it shows; dormant while dishAI is off), item 5 (all 640 reviewed), items 7, 8, 9, desserts, healthyCondition off the dish pages, quality fixtures and two un-skipped e2e tests.
- 2026-12-07 00:55  One release through `scripts/release-production.sh` @ 146f14c (gate: tsc clean, vitest 1096 passed / 8 skipped, Playwright 25/25). Ibrahim's 2026-12-07 batch: «سريع» is one rule at 35 minutes counting the wait (edc1e9e); «غيرها» stops at the end of the library instead of paging over dishes already seen, and the arrow says «مفيش عاجبك؟ نعمل لك أكلة جديدة» from the start when the pool is dry (8300385); a failed human check now says so on both the dish search and the stove, with one «حاول تاني» that re-sends the same words, a visible wait, and the arrow never disappearing after a failed Sundus round - when the phone library could only offer dishes already on screen, the press reports the check instead of ending the screen with «مفيش غير دول» (146f14c). Tests: `tests/unit/ask-failure.test.ts`, `tests/unit/swap-row.test.ts` (16), `tests/e2e-ui/ux2-challenge.spec.ts` (3).
