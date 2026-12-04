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

## The number used in production
Production runs with LIBRARY_INTAKE on. An AI generation costs 2.5 KV writes on average without intake (3 first of the day, 2 after) and 4.5 with it (5 first of the day, 4 after: +2 for the batch and the index). 137 generations a day at 4.5 is 617 writes; the fixed use (feedback ~100, push ~90, misc ~20) brings it to ~827 of the 850 pooled writes, so the cap of 137 still fits the free 1,000-writes/day plan. **This holds only with the usage beacon OFF, which is the production setting (`EV_ENABLED = "0"` in `wrangler.toml:51`).** With the beacon on, its own write cap spends the same 850-write pool before generations get any: the numbers in the Plan section below (AI cap 49 at EV 300, 77 at EV 100) are the beacon-on case, and they replace 137, not supplement it. Pick the row that matches the flags actually deployed. The cap is a product decision and stays at 137; the storage shape is what had to change.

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
