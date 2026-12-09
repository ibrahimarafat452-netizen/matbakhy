# Combined daily KV write budget (free tier: 1,000 writes/day per account)

Run `node scripts/kv-budget.mjs` for the table. Writes per action are measured by
`tests/integration/kv-budget.measure.test.ts` (lean mode, global cap on, library on).

## Writes per user action (measured)
| Action | Writes |
|---|---|
| AI generation, first of the day for a device | 3 (device, ip, global) |
| AI generation, later the same day | 2 (device, global) |
| Library intake (LIBRARY_INTAKE=1, on in production since 2026-12-04) | + 2 per generation: ONE batch key holding every new dish + ONE index write (was 1 per dish + 1 index). First-of-day 3-dish generation 5, later 4 |
| Library serve (no AI) | 0 |
| Rating note / problem report | 3 (entry, device counter, ip counter) + global flush every 5 units |
| Usage beacon | 1 until EV_DAILY_WRITE_CAP |
| Push subscribe (new) | 2 (subscription, device counter) + global flush; repeat call 0 |
| Push send (cron) | 0 (reads only) |
| Push unsubscribe | 1 delete (separate delete quota) |

## The number used in production (measured 2026-12-08)

Two kinds of number are in this file and they are not the same thing:

- **measured on the real counter** = Cloudflare's own KV write count for the namespace
  `0eab7d0ddb9445c89ef5b01cd60f0d89` (GraphQL `kvOperationsAdaptiveGroups`, one-minute buckets), taken around a probe that
  ran each path on staging. This is what the account is billed and capped on.
- **instrumented** = the in-process counting wrapper in `tests/integration/kv-writes.measure.test.ts`. It sees the puts the
  code makes, including ones a real counter would show a minute later. Use it only where the real counter cannot reach the
  path (a successful provider generation needs a provider, and staging has none: `dishAI: false`, `providers: []`).

| action | real counter | instrumented |
| --- | --- | --- |
| cold load (10 in one minute) | **0** | 0 |
| reload (10 in one minute) | **0** | 0 |
| library serve (one generation answered from the library) | **1** before the 2026-12-08 fix, **0** after (the top5 rotation is written once per fridge and day now) | 0 |
| «غيّرهم» on a library round | **0** | 0 |
| malformed body / validation failure (10 in one minute) | **0** | 0 |
| provider generation, success | not reachable on staging | 5 (device, ip, global, lib:batch, lib:index); 3 when intake is skipped |
| provider generation, provider failure | not reachable on staging | 9 |
| failed challenge (wrong or missing token) | **0** after the 2026-12-08 fix (403, no counter key, no reserve) | 0 |
| rating note / problem report | not measured | 3 each |
| push subscribe | not measured | 5 (subscription, three pt: keys, device counter) - the old 2 in this file was wrong |
| usage beacon | not measured | 1 per accepted event until `EV_DAILY_WRITE_CAP` |

How the real-counter run was made (repeatable): `python3 .livecheck/kv-writes.py` prints the write count per UTC minute;
the probe `.livecheck/probe-kv3.mjs` runs ten library generations, each in a fresh browser context so nothing is replayed
from the client cache, and logs the minute it ran. Ten generations in 15:29-15:30Z showed 11 writes; ten cold loads and ten
reloads in 15:11Z showed none; five generations plus five swaps plus twenty rejected bodies in 15:12Z showed 5 writes, all
five of them the generations.

## The day at the cap

Cap 110 (was 137), newcomer reserve 88 (0.8 x 110). Provider generation = 5 writes, measured instrumented and confirmed by
the counter on the paths it can reach.

| | writes |
| --- | --- |
| 110 provider generations x 5 | 550 |
| fixed daily overhead (notes ~100, push ~90, misc ~20; this file's old estimate) | ~210 |
| library serves | 0 after the 2026-12-08 fix (1 each before it, and they were never counted by the cap) |
| **total** | **~760 of 1,000**, headroom ~240 |

At the old cap of 137 the same arithmetic was 685 + 210 = ~895, headroom ~105. The two things that eat the headroom are a
failed generation (9 writes each, and it does not count against the cap) and the usage beacon (`EV_ENABLED`), which writes
1 per event up to its own cap.

`wrangler.toml` carries `EV_ENABLED = "1"` and `scripts/deploy-staging.sh` no longer flips it (it replaces the string
`EV_ENABLED = "0"`, which the file no longer contains). `scripts/release-production.sh` does not touch it either, so a
production release from this tree ships with the beacon ON unless the Pages project overrides the var. The 110 cap above
assumes the beacon is OFF; with it on, its writes come out of the same 1,000.

## Gates (functions/_lib/gate.ts)
Per-IP cap per class (memory, written at count 1 and at the cap) plus a global cap per class per Cairo day
(read every call, flushed every 5 units). Defaults: feedback FB_DAILY_CAP=60 units (30 entries), FB_IP_CAP=6;
push PUSH_SUB_DAILY_CAP=40 (code default in `functions/_lib/gate.ts:21`; `wrangler.toml` does not set it, so 40 is what production runs), PUSH_SUB_IP_CAP=3. Push subscribes count per device id, 30 changes a day
(PUSH_SUB_DEVICE_CAP), because Egyptian carriers NAT thousands of people behind one address; an identical repeat costs
nothing and never touches the gate. A recycled isolate can lose a few counts: the 15% reserve covers it. When the push
account cap trips, the endpoint logs one push_cap_tripped line with the Cairo day, the trip count and how many devices
changed a time that day.

## Plan
Pool 850 (15% kept free). Fixed use: feedback ~100, push subscribe ~90, events up to EV_DAILY_WRITE_CAP, misc ~20.
The rest is for AI generations at 4.7 to 6.9 writes each. See the script for the full grid:
- EV cap 300 (today), 3 new dishes stored per generation: AI cap 49.
- EV cap 100, 3 dishes: 77. EV cap 100, 1 dish per generation: 114.
- 200 does not fit on the free KV plan in any row. It needs paid Workers KV, or moving counters and library writes to D1.

## Measured writes (2026-12-08, staging, KV put/delete counter wrapper)

Every number below is a counted KV write from the instrumented run, not an estimate. This replaces the
earlier "2.2 writes per generation" figure, which was wrong.

| action | writes |
| --- | --- |
| cold load (index + tags fetch) | 0 |
| reload | 0 |
| generation answered from the library | 0 |
| «غيّرهم» on a library round | 0 |
| provider generation, success | 5 (4 when the intake index write is skipped, 3 when intake rejects the batch) |
| provider generation, full provider failure | 9 |
| generation rejected at validation | 0 |
| generation rejected at the challenge | 8 (7 with the token already warm) |

So a real provider generation costs about 4.9 writes on average, and a failed one costs 9. The old 2.2
figure understated the daily drain by more than half, which is why the 137 global cap looked safe.

Two limits that matter more than the cap itself:

- The free 1,000 writes/day is per Cloudflare **account**, not per namespace. A second namespace saves
  zero writes; it only stops staging counters polluting production counters.
- `q:g:<day>` is a single hot key and KV allows one write per second per key. Two generations in the same
  second make the second one fail as unmetered.
- The day key rolls at Cairo midnight (+2) while Cloudflare's budget resets at 00:00 UTC, so the first two
  hours of a Cairo day can fail after a heavy day.
