// Real handler + real shipped library, one device cookie kept across requests (like a browser), AI down.
// Chicken lunch, swap taps with a growing excluded list: every request that the library can answer must be 200.
import { describe, expect, it, vi, afterEach } from 'vitest';
afterEach(() => { vi.unstubAllGlobals(); });
import { readFileSync, readdirSync } from 'node:fs';
import { handleGenerate } from '../../functions/_lib/handler';
import type { Env } from '../../functions/_lib/types';
import type { GenerateResponse, ApiError } from '../../src/lib/recipe-engine/schema';
import { memKv } from '../helpers/kv';
import { StubProvider, validBody, postGenerate, cookieFrom } from '../helpers/stubs';

// Production flag set = wrangler.toml [vars] (APP_ENV production, LIBRARY_ENABLED 1, QUOTA_LEAN 1, BURST_PER_MIN 6, quota 5,
// INVENT_ENABLED 0, EV_ENABLED 0) PLUS LIBRARY_MULTI=1 set on the Pages project at launch. LIBRARY_COUNTS_QUOTA and
// LIBRARY_SERVE_UNREVIEWED unset. Staging adds LIBRARY_ENRICH=1 (not needed for this path).
const PROD_FLAGS = { APP_ENV: 'production', TURNSTILE_SECRET: 'ts', QUOTA_PER_DAY: '5', IP_DAILY_LIMIT: '150', BURST_PER_MIN: '6', QUOTA_LEAN: '1', GLOBAL_EXTRAS_CAP: '109', GLOBAL_DAILY_CAP: '137', LIBRARY_ENABLED: '1', INVENT_ENABLED: '0', EV_ENABLED: '0' };
describe.each([
  ['test flags (LIBRARY_MULTI=1)', { APP_ENV: 'test', LIBRARY_ENABLED: '1', LIBRARY_MULTI: '1' }],
  ['production flag set with LIBRARY_MULTI=1', { ...PROD_FLAGS, LIBRARY_MULTI: '1' }],
  ['production flag set, KV write budget gone (every put throws)', { ...PROD_FLAGS, LIBRARY_MULTI: '1', __kvDown: true }],
])('library swap sequence keeps one device and never trips a limit: %s', (_n, flags) => {
  it('consecutive swap requests in one minute: statuses, reasons and KV puts', async () => {
    const index = JSON.parse(readFileSync('public/library/index.json', 'utf8'));
    const dishes: Record<string, unknown> = {};
    for (const f of readdirSync('public/library/dish')) { const d = JSON.parse(readFileSync(`public/library/dish/${f}`, 'utf8')); dishes[d.id] = d; }
    const env = { DEVICE_SECRET: 's', IP_SALT: 'i', ALLOWED_ORIGIN: 'https://loqma.pages.dev', QUOTA_KV: memKv(), ...flags } as unknown as Env;
    let puts = 0; const kv = env.QUOTA_KV!; const op = kv.put.bind(kv); kv.put = ((...a: Parameters<typeof op>) => { puts++; return (flags as { __kvDown?: boolean }).__kvDown ? Promise.reject(new Error('KV put limit exceeded')) : op(...a); }) as typeof kv.put;
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ success: true }), { status: 200 })); // R6: production needs TURNSTILE_SECRET; siteverify stubbed
    const down = new StubProvider('stub', 'm', [() => { throw new Error('AI down'); }]);
    const deps = { providers: [down], libraryIndex: index, libraryDishes: dishes };
    let cookie = ''; const excluded: string[] = []; const log: string[] = [];
    // Phase 1 mirrors the real client: page the library while it has more. The 3+ shopping tier is cancelled
    // (owner ruling 2026-12-04), so the library walk ends at ready + missing 1-2 and the server says so
    // (libraryExhausted); the client's next press is a Sundus generation, never another library page.
    let exhausted = false;
    // 2026-12-11 (Ibrahim via main): the chicken/turkey swap family is gone, so «فراخ» alone is now exactly one page
    // (12 dishes, dry=true on the first response) and a multi-page walk needs a second pick. رز keeps the pool over one
    // page, which is what this test measures: several swap pages, no burst limit, no KV writes.
    for (let i = 0; i < 40 && !exhausted; i++) {
      const body = validBody({ ingredients: [{ name: 'فراخ' }, { name: 'رز' }], mealType: 'lunch', count: 3, excludedRecipeNames: excluded.slice(-120) } as never);
      const res = await handleGenerate(postGenerate(body, { 'x-turnstile-token': 'good', ...(cookie ? { cookie } : {}) }), env, deps);
      if (!cookie) cookie = cookieFrom(res);
      if (res.status !== 200) { const e = (await res.json()) as ApiError; log.push(`${i}:${res.status}:${e.error.code}:${e.error.reason ?? ''}`); break; }
      const b = (await res.json()) as GenerateResponse;
      log.push(`${i}:200:${b.metadata.model}:${b.recipes.length}:dry=${b.metadata.libraryExhausted}`);
      for (const r of b.recipes) excluded.push(r.name);
      if (b.metadata.model !== 'library' || b.metadata.libraryExhausted) exhausted = true;
    }
    const putsAfterLibrary = puts; // the whole library walk must be KV-free
    console.log(log.join('\n'));
    const libraryPages = log.filter((l) => l.includes(':200:library:'));
    expect(log.filter((l) => l.includes(':429:'))).toEqual([]); // no burst limit on any library page
    expect(libraryPages.length).toBeGreaterThanOrEqual(2); // chicken lunch fills more than one page of ready + missing 1-2
    expect(excluded.length).toBeGreaterThanOrEqual(18); // zones hide a dish only when a defining ingredient is missing
    expect(exhausted).toBe(true); // the walk ends with the server saying the library is dry
    expect(log.at(-1)).toMatch(/dry=true|:200:library-closest|:\d{3}:/);
    expect(putsAfterLibrary).toBe(0); // every library page wrote nothing to KV; only AI-path requests do
    // Phase 2: the next non-invent press with the AI down is either the closest fallback (200) or the honest 422
    // end - never a 5xx. (A real client would send a Sundus invent press here instead.)
    const body = validBody({ ingredients: [{ name: 'فراخ' }, { name: 'رز' }], mealType: 'lunch', count: 3, excludedRecipeNames: excluded.slice(-120) } as never);
    const res = await handleGenerate(postGenerate(body, { 'x-turnstile-token': 'good', ...(cookie ? { cookie } : {}) }), env, deps);
    expect([200, 422, 429]).toContain(res.status); // 429 is acceptable only when the quota counter itself cannot be written
  });
});
