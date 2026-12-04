// Global cap from measured capacity (owner formula). Inputs are the figures in docs/CAPACITY.md; run: node scripts/cap.mjs
const P = { // per provider: [official RPD, token budget/day, tokens per call, neuron budget/day, neurons per call]; null = not applicable
  groq: { rpd: 1000, tpd: 200000, tokensPerCall: 3131 },                // gpt-oss-20b, measured tokens/call
  'groq-gpt-oss-120b': { rpd: 1000, tpd: 200000, tokensPerCall: 3240 }, // own limit pool, measured
  workersai: { neuronsPerDay: 10000, neuronsPerCall: 46.5 },            // measured avg of 10 calls
  gemini: { rpd: 20 },                                                  // gemini-3.8-flash, measured 20 RPD (429 body)
  'gemini-3.1-flash-lite': { rpd: 200 },                                // LOWER BOUND measured (200+ calls, no 429); true daily limit unknown
  openrouter: { unmeasured: true }, // count 0 (1 in 3 to 1 in 7 succeed)
};
const callsPerGeneration = 2.5;   // worst measured: 25 provider calls for 10 delivered generations (13 were instant 429s on dead pools); a later 5-run batch gave 1.2 when pools were healthy
const overshoot = 1.3;            // soft-concurrency margin (minimum)
const kvWritesPerGeneration = 6.2; // measured, default mode with global cap on (5.2 without)
const kvWritesLean = 2.2;          // lean mode: 3 writes first generation of the day, 2 after (5/day device average)
const cap = (x) => Math.floor(x);
const per = Object.entries(P).map(([k, v]) => [k, v.unmeasured ? 0 : Math.min(v.rpd ?? Infinity, v.tpd ? v.tpd / v.tokensPerCall : Infinity, v.neuronsPerDay ? v.neuronsPerDay / v.neuronsPerCall : Infinity)]);
const sum = per.reduce((s, [, n]) => s + cap(n), 0);
const providerBound = cap((0.8 * sum) / callsPerGeneration / overshoot);
const kvBound = cap((0.8 * 1000) / kvWritesPerGeneration);
const burstFactor = 3.8; // measured on the real platform 2026-12-02: 19 served against a 5/day device cap in two 10-parallel bursts (KV counters under-count under races)
const kvBoundLean = cap((0.8 * 1000) / kvWritesLean);
const burstSafeCap = cap(Math.min(providerBound, kvBound) / burstFactor);
const globalCapLean = Math.min(providerBound, kvBoundLean);
console.log(JSON.stringify({ perProviderCalls: Object.fromEntries(per.map(([k, n]) => [k, cap(n)])), sum, providerBound, kvBound, GLOBAL_CAP: Math.min(providerBound, kvBound), burstFactor, GLOBAL_CAP_BURST_SAFE: burstSafeCap, kvWritesLean, kvBoundLean, GLOBAL_CAP_LEAN: globalCapLean, GLOBAL_DAILY_CAP_SHIPPED: globalCapLean, GLOBAL_EXTRAS_CAP_SHIPPED: cap(globalCapLean * 0.8) }));
