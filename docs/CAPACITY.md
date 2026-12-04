# Free-tier capacity table and global cap

Marks: **M** = measured by us (real call or test, 2026-12-01), **D** = documented (official URL), **U** = unknown (counts as 0).

| Resource | Limit | Mark | Source |
|---|---|---|---|
| Workers KV writes (different keys) | 1,000/day | D (and observed) | https://developers.cloudflare.com/kv/platform/limits/ |
| Workers KV reads | 100,000/day | D | same |
| KV writes per generation | 5.2 default, 6.2 with global cap on, 1.4 lean | M (tests/integration/kv-writes.measure.test.ts, mock KV) | this repo |
| Workers/Pages Functions requests | 100,000/day shared | D | https://developers.cloudflare.com/workers/platform/limits/ , https://developers.cloudflare.com/pages/functions/pricing/ |
| Cron triggers per account | 5 (monitor uses 1) | D | workers limits page above |
| Workers AI free allocation | 10,000 neurons/day | D | https://developers.cloudflare.com/workers-ai/platform/pricing/ |
| Workers AI neurons per call (gpt-oss-20b, count=1) | avg 48.54 (42.7 to 53.5, 5 calls) | M (API returns `usage.neurons`) | live probe |
| Workers AI tokens per call | about 1,350 in + 670 to 1,040 out | M | live probe |
| Groq gpt-oss-20b | 30 RPM, 1,000 RPD, 8,000 TPM, 200,000 TPD | D | https://console.groq.com/docs/rate-limits ; RPD 1000 and TPM 8000 also seen in response headers (M) |
| Groq tokens per call | avg 3,131 (3,207 and 3,055) | M | live probe |
| Groq effect | 8,000 TPM allows about 2.5 calls/minute; a 3rd call within a minute returned 429 | M | live probe |
| OpenRouter free (:free, under $10 credits) | 20 RPM, 50 RPD | D | https://openrouter.ai/docs/api-reference/limits ; success rate about 1 in 3 to 1 in 7 (upstream 429s) (M) |
| Gemini free | per-model RPD, resets midnight Pacific | D (no number we can rely on) | https://ai.google.dev/gemini-api/docs/rate-limits ; our key returned 429 on every call today (M) |
| Turnstile | no daily number recorded | U | https://developers.cloudflare.com/turnstile/ |
| Provider calls per delivered generation | 1.9 (19 calls for 10 generations, 4 failed calls, rest hedge/cancelled) | M (10-run chain batch) | live probe |
| Chain latency, count=1, 10 runs | all 10 valid; 3.95, 4.96, 5.65, 5.74, 5.84, 6.03, 6.67, 10.27, 11.52, 14.0 s (median about 5.9 s) | M | live probe |

## Global cap formula (owner decision)
GLOBAL_CAP = min( floor(0.8 x sum_p min(RPD, token budget / tokens per call, neuron budget / neurons per call) / calls per generation / 1.3), floor(0.8 x 1000 / KV writes per generation) ).
- Groq 20b: min(1000, 200000/3131 = 63.9) = 63. Groq 120b: 200000/3240 = 61. Workers AI: 10000/46.5 = 215. Gemini 3.8-flash: 20 RPD (429 body). Gemini 3.1-flash-lite: 200 (lower bound). OpenRouter: 0.
- Provider sum 559 = Groq 20b 63 + Groq 120b 61 + Workers AI 215 + Gemini 3.8-flash 20 + Gemini 3.1-flash-lite 200 (lower bound, measured, true limit unknown) + OpenRouter 0. Provider bound: floor(0.8 x 559 / 2.5 / 1.3) = **137**. KV bound: floor(800 / 6.2) = **129**.
- **GLOBAL_CAP = 129**, bound by KV writes (1,000/day free). Calls per generation 2.5 is the worst measured (25 calls / 10 generations); a later healthy-pool batch gave 1.2 (5 runs). Not counted: compact prompt, library/cache (0), Z.ai, Gemma, flash-lite 3.5 (rejected by the designer). Without the new pools the cap was 87 (sum 269, 1.9 calls). `node scripts/cap.mjs` reproduces it.
- With 5 generations per device, 129 covers about 25 devices at full use; real use is lower. Compact prompt, cache and library are counted 0 until measured on the real chain.
- Caveats: Groq prompt caching gives NO rate-limit discount on gpt-oss-120b (measured, 5 spaced calls, headers read each time). The lite RPD is a lower bound only. Provider health parking needs KV state; it is unit-tested but the live probe does not persist it, so the live batch cannot prove fewer calls from parking.

## G2 chain runs (2026-12-02, 30 real count=1 calls per provider, spaced, chain mode)

| Metric | Workers AI (gpt-oss-20b) | gemini-3.1-flash-lite |
|---|---|---|
| Final valid single-recipe | 29/30 = 96.7% (M) | 29/30 = 96.7% (M) |
| First-attempt valid | 20/30 = 66.7% (M) | 28/30 = 93.3% (M) |
| Latency p50 / p90 / max | 6.9s / 13.1s / 16.7s (M) | 2.6s / 9.3s / 28.1s (M) |
| Valid within the 15s production budget | 27/30 = 90.0% (M, recount) | 27/30 = 90.0% (M, recount) |
| 429s seen | 0 | 0 |
| Neurons/tokens | 1,887 neurons over 41 calls, avg 46.0; about 1,425 in + 490-810 out tokens (M) | n/a |
| Both final failures | transient (rerun of the same sets passed); one was "output did not match the envelope schema" (M) | same |

Chain order (owner decision stands): Workers AI primary, 3.1-lite last fallback only (designer verdict; its free daily limit is unknown = 0 in the cap). The numbers above would support lite as primary (faster p50, higher first-attempt validity) if the owner later clears it: at Workers AI p50 6.9s above the 6s per-provider cut, roughly half of requests hedge, doubling provider calls on those; lite RPM headroom for that is unmeasured (U).
Hedge behavior (M, 2-provider live chain, 4s hedge point): hedge fired on schedule, fallback won at 6.1s with a valid recipe; a primary that answered first but failed schema previously left the racing fallback marked used and the request failed with budget left - fixed (aborted loser no longer counts as raced-and-failed; unit test in tests/unit/chain-compact.test.ts).

## Over-serve (E1) and the served cap (2026-12-02, owner decision: option a)

Measured on the real staging platform (Workers KV as configured, 10 parallel count=1 requests from one fresh device): ALL 10 served and the device counter moved 0 to 1 (last writer wins), so the raw KV reserve over-serves by at least 2x and under-counts. The burst counter raced the same way.

Fix (free-only, in 98c98ec): a synchronous in-isolate reservation plus a post-increment KV re-check that refuses and refunds before generation when a cross-isolate race overshoots. Wasted provider calls from over-cap races: 0 (refusal happens before the chain); one extra KV read per generation (100k reads/day free, negligible); refund releases the in-isolate slot. Unit tests: tests/unit/quota-race.test.ts.

RE-MEASURED on the real platform after the fix: the first 10-parallel burst still served 10/10 and the second served 9/10 (19 served against a 5/day cap; KV counter read 2). Cloudflare spreads one device's parallel requests over several isolates, and KV last-writer-wins hides the overshoot from the re-check. The guard caps REPEAT bursts per isolate, so abuse converges to about 5 served per isolate per day (about 3 isolates seen in the probe), but served is NOT exact. Pending owner decision: reconcile-and-debt (unique reservation keys + a KV-list reconciliation after the settle window, charging over-serves against later days; KV list is 1,000/day free, eventually consistent about 60s) is the only free primitive that makes the daily served total real; alternative is accepting per-isolate bounds as abuse-only.

Capacity math impact: provider-call margin stays (retries/hedges: worst measured 2.5 calls per generation, healthy 1.2). GLOBAL_CAP = 129 unchanged (KV-write bound); under reconcile-and-debt the global counter gets the same treatment.

## Burst factor and safe public capacity (owner decision 2026-12-02: no reconcile-and-debt)

Decision: keep serial-exact quota; parallel bursts are an abuse-only edge, bounded per isolate (about 5 served per isolate per day). Reconcile-and-debt was rejected (moving parts, KV list quota, punishes honest users for platform races).

Measured burst factor (M, real staging): 19 served against a 5/day cap in two 10-parallel bursts = 3.8x. The same race under-counts the global counter, so a burst-heavy day multiplies actual provider spend by up to 3.8x what the global counter shows.

Turnstile on production (M code + D platform): every generate request must carry a token and our code verifies each one with siteverify (functions/_lib/handler.ts verifyTurnstile, no caching or reuse); Cloudflare validates a token once only, and tokens expire after 300s. A 10-way scripted burst therefore needs 10 fresh widget solves, which makes bursts impractical in production; the 3.8x factor is a ceiling for a bypassed/disabled challenge, not the expected case.

Sizing with the burst factor (M, node scripts/cap.mjs): GLOBAL_CAP (counter) = 129; burst-safe GLOBAL_DAILY_CAP = floor(129 / 3.8) = **33** (hard stop; the newcomer reserve must sit BELOW it, e.g. floor(33 x 0.8) = 26) if the owner wants burst-proof capacity. Safe public capacity at that setting: 33 counted generations/day (about 6 devices at full use), worst-case burst actual about 125, inside the KV-write/provider budget. Tradeoff for the owner: honest serial days trip the cap at 33 actual generations. With Turnstile enforced, keeping GLOBAL_DAILY_CAP at the measured bound and relying on the challenge is the alternative; the owner picks at release sign-off.

Correction (2026-12-02): an earlier draft of this section and of docs/RELEASE-EVIDENCE.md wrote the caps pair as "129/180" (and burst-safe "33/47"), mapping 129 -> GLOBAL_DAILY_CAP and 180 -> GLOBAL_EXTRAS_CAP. That mapping is inverted: the newcomer reserve (GLOBAL_EXTRAS_CAP) only engages BELOW the hard stop (functions/_lib/quota.ts: reserve refuses non-newcomers when g >= extrasCap; the hard stop refuses everyone when g >= globalCap, so a reserve above the hard cap never fires). 180 was the reserve from the retired 300/day plan.

## SHIPPED caps (owner decision 2026-12-02, "لو أفضل تمام"): lean ON + Turnstile + hard cap at the provider bound

QUOTA_LEAN = 1 (3 KV writes/first generation of the day, 2 after; measured average 2.2 on a 5/day device). With lean the KV bound rises to floor(800 / 2.2) = **363** and the PROVIDER bound binds: GLOBAL_DAILY_CAP = **137**, GLOBAL_EXTRAS_CAP = **109** (floor(137 x 0.8), reserve below the hard stop so it engages). Reproduce: node scripts/cap.mjs (GLOBAL_CAP_LEAN). Owner-facing effect: about 137 generations/day (about 27 devices at full 5/day use) vs 129 before, and KV-write headroom for the write-metrics counter. Not counted (still 0 until measured): compact prompt, cache/library, Z.ai, Gemma, OpenRouter.
