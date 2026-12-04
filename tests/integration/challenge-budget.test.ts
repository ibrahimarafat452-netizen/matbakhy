// Auditor R2 (2026-12-04): a stranger must not be able to burn the shared free KV write budget with rejected challenge
// requests. Before this fix every rejection bumped a KV counter and the client's x-turnstile-diag could invent a new key
// per request. Now the counter is in isolate memory, flushed at most once per 10 minutes, and the diag is bucketed into a
// fixed set. This test sends 500 rejected requests with rotating diag values and counts the writes that reach KV.
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { handleGenerate } from '../../functions/_lib/handler';
import type { Env } from '../../functions/_lib/types';
import { memKv } from '../helpers/kv';
import { validBody, postGenerate } from '../helpers/stubs';

const index = JSON.parse(readFileSync('public/library/index.json', 'utf8'));
const dishes: Record<string, unknown> = {};
for (const f of readdirSync('public/library/dish')) { const d = JSON.parse(readFileSync('public/library/dish/' + f, 'utf8')); dishes[d.id] = d; }

describe('challenge failures never spend the KV write budget', () => {
  // 500 real handler runs; a library answer now loads dish files, so the default 5s no longer covers the loop
  it('500 rejected requests stay in single-digit KV writes', { timeout: 60000 }, async () => {
    const base = memKv();
    let puts = 0;
    const kv = {
      get: (k: string) => base.get(k),
      put: async (k: string, v: string, o?: unknown) => { puts++; return (base.put as unknown as (a: string, b: string, c?: unknown) => Promise<void>)(k, v, o); },
      delete: (k: string) => base.delete(k),
    };
    const env = {
      APP_ENV: 'production', DEVICE_SECRET: 's', IP_SALT: 'i', ALLOWED_ORIGIN: 'https://matbakhy.pages.dev',
      QUOTA_KV: kv, TURNSTILE_SITEKEY: 'k', TURNSTILE_SECRET: 'ts', LIBRARY_ENABLED: '1', LIBRARY_MULTI: '1', DISH_AI_ENABLED: '1',
      BURST_PER_MIN: '100000', IP_DAILY_LIMIT: '100000',
    } as unknown as Env;
    // a request that can only be answered by a provider, so the challenge is what stops it
    const body = validBody({ ingredients: [{ name: 'فاصوليا' }], mealType: 'dinner', count: 3 });
    const codes = ['110200', '110420', '110430', '110500', '110600', '110610', '110620', '110630', 'timeout', 'render', 'unexpected', 'weird'];
    let rejected = 0; let libraryAnswered = 0;
    for (let i = 0; i < 500; i++) {
      const res = await handleGenerate(postGenerate(body, { 'x-turnstile-diag': `${codes[i % codes.length]}-${i}` }), env, { providers: [], libraryIndex: index, libraryDishes: dishes as never });
      // A failed challenge may now end in a library dish instead of a 403 (main 2026-12-04): a phone that cannot mint
      // a token must still be fed. What this test guards is unchanged - a rejected request never spends a KV write,
      // and with no provider there is no other way to answer. Only a 5xx or a provider call would break it.
      if (res.status === 403) rejected++; else if (res.status === 200) libraryAnswered++; else throw new Error(`unexpected status ${res.status}`);
    }
    expect(rejected + libraryAnswered).toBe(500);

    console.log('KV puts for 500 rejected requests:', puts);
    expect(puts).toBeLessThan(10);
  });
});
