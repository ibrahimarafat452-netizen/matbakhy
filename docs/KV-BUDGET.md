# Combined daily KV write budget (free tier: 1,000 writes/day per account)

Run `node scripts/kv-budget.mjs` for the table. Writes per action are measured by
`tests/integration/kv-budget.measure.test.ts` (lean mode, global cap on, library on).

## Writes per user action (measured)
| Action | Writes |
|---|---|
| AI generation, first of the day for a device | 3 (device, ip, global) + 1 per new dish + 1 index = about 7 for 3 new dishes (was 9) |
| AI generation, later the same day | 2 + the same dish writes |
| Library serve (no AI) | 0 |
| Rating note / problem report | 3 (entry, device counter, ip counter) + global flush every 5 units |
| Usage beacon | 1 until EV_DAILY_WRITE_CAP |
| Push subscribe (new) | 2 (subscription, ip counter) + global flush; repeat call 0 |
| Push send (cron) | 0 (reads only) |
| Push unsubscribe | 1 delete (separate delete quota) |

## Gates (functions/_lib/gate.ts)
Per-IP cap per class (memory, written at count 1 and at the cap) plus a global cap per class per Cairo day
(read every call, flushed every 5 units). Defaults: feedback FB_DAILY_CAP=60 units (30 entries), FB_IP_CAP=6;
push PUSH_SUB_DAILY_CAP=40, PUSH_SUB_IP_CAP=3. A recycled isolate can lose a few counts: the 15% reserve covers it.

## Plan
Pool 850 (15% kept free). Fixed use: feedback ~100, push subscribe ~90, events up to EV_DAILY_WRITE_CAP, misc ~20.
The rest is for AI generations at 4.7 to 6.9 writes each. See the script for the full grid:
- EV cap 300 (today), 3 new dishes stored per generation: AI cap 49.
- EV cap 100, 3 dishes: 77. EV cap 100, 1 dish per generation: 114.
- 200 does not fit on the free KV plan in any row. It needs paid Workers KV, or moving counters and library writes to D1.
