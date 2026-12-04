# Contract v1.2: one recipe per request

Status: candidate (branch `readiness/candidate`), not on main. Wire schema is unchanged from v1.1:
`count` stays `1 | 3` in `src/contract/schema.ts`. v1.2 changes how the UI uses it.

## Product rules
- One full recipe per request: `count: 1`. The UI no longer asks for 3.
- "اقترح غيرها" (suggest another): a normal `count: 1` request with `excludedRecipeNames` = every recipe name already shown this session (the server accepts at most 20 names; send the latest 20). It is a new generation and **costs one quota unit**.
- The wheel «فاجئني» is fully local. It reads `src/data/dish-library.json` (names + main ingredients only, no steps), makes **no request** and **never touches quota**. A wheel result is never labelled as an AI recipe. If the user wants the full recipe for the dish the wheel picked, that is a normal `count: 1` request (costs one unit) with the dish name as a hint in the UI flow.
- Provider recipes stay honest: no fake or library fallback when the AI chain fails.

## Quota (server, `functions/_lib/quota.ts`)
- One reservation per request regardless of `count`: device 5/day (`QUOTA_PER_DAY`), IP and burst counters, optional global cap.
- Failed generations (`AI_UNAVAILABLE`, `AI_TIMEOUT`, `NO_VALID_RECIPES`) are refunded. Covered by `tests/integration/review-timing.test.ts` ("suggest-another deducts quota"): used 1 after the first recipe, 2 after "suggest another", a failed request is refunded.
- `QuotaInfo { limit, remaining, used, resetAt }` comes back on every response and on 429; the UI shows `remaining`.

## Timing
- `OVERALL_TIMEOUT_MS=15000`. `PROVIDER_TIMEOUT_MS=6000` is the hedge delay: if the first provider has not answered at 6s and a usable fallback exists, the fallback starts too and the first valid answer wins (late answers are never discarded). Failures are reported to provider health (exhausted providers get parked). Counter `m:hedge:<day>` in KV.
- No same-provider retry when a fallback exists; the last usable provider gets one retry.
- Errors are honest and unchanged: `RATE_LIMITED` (+reason), `CHALLENGE_REQUIRED`, `AI_TIMEOUT`, `AI_UNAVAILABLE`, `NO_VALID_RECIPES`.

## Library JSON
`src/data/dish-library.json`: `{ version, purpose, dishes[{ id, name, dishType, mealType, mainIngredients[] }] }`. `dishType` and `mealType` use the contract enums. The dish names and ingredient lists were written by the developer from general knowledge of Egyptian home cooking, not from a licensed source: the owner should skim the list before it ships.

## quota.pressure (v1.2 additive, optional)
`QuotaInfo.pressure?: true` is present only when `GLOBAL_DAILY_CAP` and `GLOBAL_EXTRAS_CAP` are set and shared use has reached the extras cap. It comes on GET /api/quota, on every generate response and on 429. UI plan:
1. `pressure` and `used === 0`: show line 1 («المطبخ زحمة شوية النهارده، بس مكانك محجوز — اطلب وصفتك الأولى وهنحضرها ليك على مهلك.») as a quiet note; generation still works (first-of-day always passes until the global cap).
2. 429 with `reason: DEVICE_DAILY`: line 2 with the number built from `quota.limit`: «الـ${limit} وصفات بتاعة النهارده خلصوا — الساعة 12 بالليل العداد بيرجع من الأول، ومستنيك بكرة بأكلات جديدة.»
3. `AI_UNAVAILABLE` / `AI_TIMEOUT`: line 3 («النار عالية شوية دلوقتي — ادهن الطاسة وارجع بعد شوية، والأكلة هتكون جاهزة.»), already the server retryHint.
Other refusals (GLOBAL_DAILY, BURST, IP_DAILY) keep their own text and must never say the user's own quota ran out.

## What the newcomer reserve can and cannot enforce (release note)
- It is a FINITE reserve, not a guarantee. Counters live in Workers KV, which is eventually consistent and has no atomic increment (read, then write). Under concurrent requests a device or the global counter can overshoot by about the number of requests in flight (a test with 12 parallel requests on one device admitted all 12 in default mode and 6 in lean mode). KV free also allows only 1,000 writes per day, so the caps (proposed 300 global, 180 extras) are set below provider capacity (about 450/day, estimate) to leave margin for that overshoot.
- It can: stop normal users from using more than their daily limit, keep most of the last part of the daily global budget for first-of-day requests, and refuse honestly instead of crashing.
- It cannot: give an exact count, or stop a determined client that fires many parallel requests (each still needs a fresh Turnstile token, which slows that down).
- If counters cannot be read, a request is never treated as first-of-day; it is refused with the service-wide reason (busy, try later), never with the user's own quota message. Failed KV writes are kept in isolate memory so counters do not silently become unlimited.
- D1 (or a Durable Object) would add an atomic conditional increment (UPDATE ... WHERE n < limit), making the limits exact under concurrency and removing the 1,000 writes/day wall. It needs an owner action (token permission or creating the database).

## Per-user daily limit: 5 (owner decision, adjustable)
- `QUOTA_PER_DAY = "5"` in wrangler.toml (code default also 5). All user strings read `quota.limit`, so changing the number needs no UI change.
- Capacity effect (arithmetic on the proposed caps, not a measurement): the global cap of 300 generations/day covers 60 devices at the full 5 (it covered 100 at 3). Real use is lower than the maximum, so more devices fit; the newcomer reserve still protects first-of-day requests. Global 300, extras 180 and IP caps are unchanged. KV writes per generation are unchanged, so the 1,000 writes/day budget is hit at the same number of generations, not devices.
