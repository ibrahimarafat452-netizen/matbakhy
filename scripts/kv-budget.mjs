// One combined daily KV write budget (free tier: 1,000 writes/day per account). Run: node scripts/kv-budget.mjs
// Inputs are MEASURED by tests/integration/kv-budget.measure.test.ts (lean mode, global cap on, library on).
const FREE = 1000, SAFETY = 0.15;                 // keep 15% free: isolates lose in-memory counts, concurrent races undercount
const pool = Math.floor(FREE * (1 - SAFETY));
const perGen = (newDishes) => {                    // writes per AI generation
  const reserve = 2.3;                             // device + global every time, +ip on a device's first generation (measured 3 first, 2 after; ~5 gens/device -> ~2.3)
  const intake = newDishes > 0 ? newDishes + 1 : 0;// 1 per new dish + ONE index write (was 2 per dish before this patch)
  const overhead = 0.1 * (reserve + intake);       // m:kvw flush (5%), chainlog (5% sample), challenge/hedge counters
  return reserve + intake + overhead;
};
const fixed = (ev) => ({
  feedback: 100,   // FB_DAILY_CAP 60 units = 30 entries x ~3.3 writes (entry, device counter, ip counter, global flush)
  pushSubscribe: 90, // PUSH_SUB_DAILY_CAP 40 subs x ~2.2 (sub, ip counter, global flush)
  events: ev,      // EV_DAILY_WRITE_CAP, one write per beacon until the cap
  misc: 20,        // challenge-failure + other m: counters
  pushCron: 0,     // reads only
});
const rows = [];
for (const ev of [300, 100, 60]) for (const nd of [3, 2, 1]) {
  const f = fixed(ev); const fx = Object.values(f).reduce((a, b) => a + b, 0);
  const cap = Math.floor((pool - fx) / perGen(nd));
  rows.push({ EV_DAILY_WRITE_CAP: ev, 'new dishes stored per AI generation': nd, 'writes per generation': +perGen(nd).toFixed(1), 'fixed writes/day': fx, 'AI cap that fits': cap });
}
console.log(`pool ${pool} of ${FREE} writes/day`); console.table(rows);
