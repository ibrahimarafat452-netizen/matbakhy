// AUDIT - LAYER 3: backend KV / quota / rate limits / intake / chain integration. No push backend exists in functions/ (checked).
import { describe, expect, it, beforeEach } from 'vitest';
import { reserve, quotaInfo } from '../../functions/_lib/quota';
import { handleGenerate } from '../../functions/_lib/handler';
import { intakeLibrary, loadLibraryIndex, matchLibrary } from '../../functions/_lib/library';
import { haramHit } from '../../functions/_lib/enrich';
import { mockValidRecipes } from '../../functions/_lib/mock';
import { buildContext } from '../../src/lib/recipe-engine/validate';
import { ProviderError } from '../../functions/_lib/errors';
import { memKv } from '../helpers/kv';
import { StubProvider, validBody, postGenerate, cookieFrom } from '../helpers/stubs';
import type { Env, KV } from '../../functions/_lib/types';
import type { GenerateRequest } from '../../src/lib/recipe-engine/schema';
import { resetIpBurst } from '../../functions/_lib/quota';
beforeEach(() => { resetIpBurst(); });

const mk = (o: Record<string, string> = {}): Env => ({ APP_ENV: 'test', DEVICE_SECRET: 'sec', IP_SALT: 'salt', ALLOWED_ORIGIN: 'https://loqma.pages.dev', QUOTA_KV: memKv(), ...o }) as Env;
const ok = () => new StubProvider('stub', 'm', [(i) => ({ recipes: mockValidRecipes(i.request, i.count) })]);
const counting = (): KV & { puts: number; log: string[] } => { const k = memKv(); const o: any = { ...k, puts: 0, log: [] as string[], put: async (key: string, v: string, opts?: any) => { o.puts++; o.log.push(key); return k.put(key, v, opts); } }; return o; };
const NOW = Date.UTC(2026, 11, 3, 12, 0, 0);

describe('B1 reserve(): device / IP / burst / global caps', () => {
  it('device cap: 5 reservations pass, the 6th is refused with reason device', async () => {
    const e = mk(); const kv = e.QUOTA_KV; const out = [];
    for (let i = 0; i < 6; i++) out.push(await reserve(kv, 'dev1', 'ip1', { ...e, BURST_PER_MIN: '100' } as Env, NOW + i));
    expect(out.slice(0, 5).every((r) => r.ok)).toBe(true); expect(out[5]!.ok).toBe(false); expect(out[5]!.reason).toBe('device');
  });
  it('burst cap: 7th request inside a minute is refused (default 6/min), non-lean KV mode', async () => {
    const e = mk({ QUOTA_PER_DAY: '50' }); const res = [];
    for (let i = 0; i < 7; i++) res.push(await reserve(e.QUOTA_KV, 'dev2', 'ip2', e, NOW + i));
    expect(res[6]!.ok).toBe(false); expect(res[6]!.reason).toBe('burst');
  });
  it('IP cap: new devices from one IP stop at IP_DAILY_LIMIT', async () => {
    const e = mk({ IP_DAILY_LIMIT: '3' }); const r = [];
    for (let i = 0; i < 5; i++) r.push(await reserve(e.QUOTA_KV, `d${i}`, 'same-ip', e, NOW + i * 70_000));
    expect(r.map((x) => x.ok)).toEqual([true, true, true, false, false]); expect(r[3]!.reason).toBe('ip');
  });
  it('global cap: refused with reason global after GLOBAL_DAILY_CAP', async () => {
    const e = mk({ GLOBAL_DAILY_CAP: '2' }); const r = [];
    for (let i = 0; i < 3; i++) r.push(await reserve(e.QUOTA_KV, `g${i}`, `ip${i}`, e, NOW + i));
    expect(r.map((x) => x.ok)).toEqual([true, true, false]); expect(r[2]!.reason).toBe('global');
  });
  it('newcomer reserve: past extras cap only first-of-day requests pass', async () => {
    const e = mk({ GLOBAL_DAILY_CAP: '10', GLOBAL_EXTRAS_CAP: '2', BURST_PER_MIN: '99' });
    await reserve(e.QUOTA_KV, 'a', 'i1', e, NOW); await reserve(e.QUOTA_KV, 'a', 'i1', e, NOW + 1);
    const second = await reserve(e.QUOTA_KV, 'a', 'i1', e, NOW + 2); const newcomer = await reserve(e.QUOTA_KV, 'b', 'i2', e, NOW + 3);
    expect(second.ok).toBe(false); expect(newcomer.ok).toBe(true);
  });
  it('quota resets on the next Cairo day', async () => {
    const e = mk({ BURST_PER_MIN: '100' }); for (let i = 0; i < 5; i++) await reserve(e.QUOTA_KV, 'r', 'ip', e, NOW + i);
    expect((await reserve(e.QUOTA_KV, 'r', 'ip', e, NOW + 10)).ok).toBe(false);
    expect((await reserve(e.QUOTA_KV, 'r', 'ip', e, NOW + 26 * 3600_000)).ok).toBe(true);
  });
  it('refund is idempotent: refunding twice releases one unit', async () => {
    const e = mk(); const r = await reserve(e.QUOTA_KV, 'f', 'ip', e, NOW); await r.refund(); await r.refund();
    expect((await quotaInfo(e.QUOTA_KV, 'f', e, NOW)).used).toBe(0);
  });
  it('lean mode: burst is per-isolate memory and KV writes per first generation <= 3, per later one <= 2', async () => {
    const kv = counting(); const e = { ...mk({ QUOTA_LEAN: '1', GLOBAL_DAILY_CAP: '100' }), QUOTA_KV: kv } as Env;
    await reserve(kv, 'lean', 'ip', e, NOW); const first = kv.puts; await reserve(kv, 'lean', 'ip', e, NOW + 1_000);
    console.log('AUDIT lean KV writes first/second:', first, kv.puts - first); expect(first).toBeLessThanOrEqual(3); expect(kv.puts - first).toBeLessThanOrEqual(2);
  });
});

describe('B2 KV failure behaviour', () => {
  const brokenGet = (): KV => ({ ...memKv(), get: async () => { throw new Error('kv down'); } });
  const brokenPut = (): KV => ({ ...memKv(), put: async () => { throw new Error('kv quota'); } });
  it('unreadable counters -> refused as global (busy), never as a free first-of-day request', async () => {
    const e = mk(); const r = await reserve(brokenGet(), 'x', 'ip', e, NOW); expect(r.ok).toBe(false); expect(r.reason).toBe('global');
  });
  it('write failures (daily KV write limit hit): counters fall back to memory, cap still enforced', async () => {
    const e = mk({ BURST_PER_MIN: '100' }); const kv = brokenPut(); const r = [];
    for (let i = 0; i < 6; i++) r.push(await reserve(kv, 'wf', 'ip', e, NOW + i));
    expect(r.filter((x) => x.ok).length).toBeLessThanOrEqual(5);
  });
  it('handler: KV reads failing + library strong match -> still serves the dish (library path does not need KV writes)', async () => {
    const e = { ...mk({ LIBRARY_ENABLED: '1' }), QUOTA_KV: brokenGet() } as Env;
    const rec = mockValidRecipes({ ...validBody(), ingredients: [{ name: 'فراخ' }] } as unknown as GenerateRequest, 1)[0]!;
    const r = await handleGenerate(postGenerate(validBody({ ingredients: [{ name: 'فراخ' }], count: 1 })), e, { providers: [ok()], libraryIndex: [{ id: 'x1', name: 'فراخ مشوية', coreIds: ['chicken'], reviewed: true, hasContent: true, dishType: 'grill', mealTypes: ['lunch'] }], libraryDishes: { x1: { id: 'x1', name: 'فراخ مشوية', recipe: rec, reviewed: true, source: 'pipeline', addedAt: '2026-12-02T00:00:00Z' } } });
    console.log('AUDIT KV-read-down + strong match status', r.status); expect(r.status).toBe(200);
  });
  it('handler: KV down + no library match -> typed error (429 global/busy or 503), never 500', async () => {
    const e = { ...mk(), QUOTA_KV: brokenGet() } as Env; const r = await handleGenerate(postGenerate(validBody({ count: 1 })), e, { providers: [ok()] });
    console.log('AUDIT KV-read-down + AI path status', r.status); expect([429, 503]).toContain(r.status);
  });
  it('handler: KV down + no strong match + library near-miss exists -> closest dishes (desired: user always gets a dish)', async () => {
    const e = { ...mk({ LIBRARY_ENABLED: '1' }), QUOTA_KV: brokenGet() } as Env;
    const rec = mockValidRecipes({ ...validBody(), ingredients: [{ name: 'فراخ' }] } as unknown as GenerateRequest, 1)[0]!;
    const idx = [{ id: 'n1', name: 'فراخ بالرز', coreIds: ['chicken', 'rice', 'okra'], reviewed: true, hasContent: true, dishType: 'stew', mealTypes: ['lunch'] }];
    const r = await handleGenerate(postGenerate(validBody({ ingredients: [{ name: 'فراخ' }, { name: 'رز' }], count: 1 })), e, { providers: [ok()], libraryIndex: idx as any, libraryDishes: { n1: { id: 'n1', name: 'فراخ بالرز', recipe: rec, reviewed: true, source: 'pipeline', addedAt: '2026-12-02T00:00:00Z' } } });
    console.log('AUDIT KV down + near-miss status', r.status); expect(r.status).toBe(200);
  });
});

describe('B3 library serve path is not throttled (finding H4)', () => {
  it('60 library serves from one cookie-less client: all 200, no burst/IP limit applied', async () => {
    const e = mk({ LIBRARY_ENABLED: '1' }); const rec = mockValidRecipes({ ...validBody(), ingredients: [{ name: 'فراخ' }] } as unknown as GenerateRequest, 1)[0]!;
    const hook = { id: 'x1', name: 'فراخ مشوية', recipe: rec, reviewed: true, source: 'pipeline', addedAt: '2026-12-02T00:00:00Z' };
    let served = 0;
    for (let i = 0; i < 60; i++) { const r = await handleGenerate(postGenerate(validBody({ ingredients: [{ name: 'فراخ' }], count: 1 })), e, { providers: [ok()], libraryIndex: [{ id: 'x1', name: 'فراخ مشوية', coreIds: ['chicken'], reviewed: true, hasContent: true, dishType: 'grill', mealTypes: ['lunch'] }], libraryDishes: { x1: hook } }); if (r.status === 200) served++; }
    console.log('AUDIT library serves of 60:', served); expect(served).toBeLessThan(60); // desired: burst-limited; currently FAILS
  });
});

describe('B4 intake (AI -> library save-back)', () => {
  const rec = (name: string, over: Record<string, unknown> = {}) => ({ ...mockValidRecipes({ ...validBody(), ingredients: [{ name: 'فراخ' }, { name: 'رز' }] } as unknown as GenerateRequest, 1)[0]!, name, ...over });
  it('a new dish writes 2 KV keys (dish + index) and starts unreviewed', async () => {
    const kv = counting(); const n = await intakeLibrary(kv, [], [rec('طاجن فراخ جديد') as any], NOW);
    expect(n).toBe(1); expect(kv.puts).toBe(2); const idx = JSON.parse((await kv.get('lib:index'))!) as any[]; expect(idx[0].reviewed).toBe(false);
  });
  it('a duplicate name is not added twice', async () => {
    const kv = counting(); await intakeLibrary(kv, [], [rec('طاجن فراخ') as any], NOW);
    const idx = await loadLibraryIndex({ QUOTA_KV: kv } as Env, []); expect(await intakeLibrary(kv, idx, [rec('طاجن فراخ') as any], NOW)).toBe(0);
  });
  it('FINDING H1: an unreviewed live: dish IS served to other users with SERVE_UNREVIEWED unset', async () => {
    const kv = counting(); await intakeLibrary(kv, [], [rec('طاجن فراخ بالرز السحري') as any], NOW);
    const idx = await loadLibraryIndex({ QUOTA_KV: kv } as Env, []);
    const ctx = buildContext({ ...validBody({ ingredients: [{ name: 'فراخ' }, { name: 'رز' }], mealType: 'any' }) } as unknown as GenerateRequest);
    const hit = matchLibrary(ctx, idx, false); console.log('AUDIT live dish served unreviewed:', hit?.id, 'reviewed=', hit?.reviewed);
    expect(hit).toBeUndefined(); // desired: quarantined until reviewed; currently FAILS
  });
  it('FINDING M1: two different long names with the same first 60 chars collide on one id; the 2nd is lost', async () => {
    const base = 'طاجن فراخ بالرز والخضار المشكلة على الطريقة البيتية القديمة جدا جدا';
    const kv = counting(); const n = await intakeLibrary(kv, [], [rec(base + ' بالجبنة') as any, rec(base + ' بالصلصة') as any], NOW);
    const idx = JSON.parse((await kv.get('lib:index'))!) as any[];
    console.log('AUDIT intake returned added=', n, 'but index entries=', idx.length, '(2nd dish silently overwrote the 1st dish record under the same id)');
    expect(idx.length).toBe(2); // desired 2 distinct entries; FAILS (1): data loss + wrong-dish record
  });
  it('FINDING M2: a dish whose only core ingredient is a junk custom name is stored', async () => {
    const r = rec('طبق غريب'); (r as any).ingredients = (r as any).ingredients.map((i: any, n: number) => ({ ...i, core: n === 0, name: n === 0 ? 'حاجة غريبة' : i.name }));
    const kv = counting(); const n = await intakeLibrary(kv, [], [r as any], NOW); console.log('AUDIT junk-core intake added:', n); expect(n).toBe(0); // desired 0
  });
  it('FINDING H2: halal check misses tips, optionalAdditions and ingredient notes (what chain.ts checks vs not)', () => {
    const fields = (r: any) => [r.name, r.description ?? '', ...r.ingredients.map((i: any) => i.name), ...r.steps.map((s: any) => s.instruction)].join(' ');
    const r: any = rec('أكلة عادية'); r.tips = ['ضيف شوية نبيذ أحمر']; r.optionalAdditions = ['لحم خنزير']; r.ingredients[0].note = 'بيرة';
    console.log('AUDIT haramHit on checked fields:', haramHit(fields(r)), '| on tips/optional/note:', haramHit([...r.tips, ...r.optionalAdditions, r.ingredients[0].note].join(' ')));
    expect(haramHit(fields(r))).toBeFalsy(); expect(haramHit([...r.tips, ...r.optionalAdditions, r.ingredients[0].note].join(' '))).toBeTruthy(); // proves the term list works but chain does not feed these fields
  });
  it('end to end: a generated dish is saved back by the handler (LIBRARY_ENABLED=1, MULTI unset)', async () => {
    const kv = counting(); const e = { ...mk({ LIBRARY_ENABLED: '1' }), QUOTA_KV: kv } as Env;
    const r = await handleGenerate(postGenerate(validBody({ ingredients: [{ name: 'جمبري' }, { name: 'شوفان' }], count: 1 })), e, { providers: [ok()], libraryIndex: [] });
    expect(r.status).toBe(200); console.log('AUDIT keys written by one AI generation:', kv.log.filter((k) => !k.startsWith('q:')).join(','));
  });
});

describe('B5 chain failover and budgets', () => {
  it('EXHAUSTED on the first provider skips straight to the next (no same-provider retry)', async () => {
    const a = new StubProvider('a', 'm', [() => Promise.reject(new ProviderError('EXHAUSTED', 'x'))]); const b = ok();
    const r = await handleGenerate(postGenerate(validBody({ count: 1 })), mk(), { providers: [a, b] }); expect(r.status).toBe(200); expect(a.calls).toBe(1);
  });
  it('max 3 provider attempts per request even if all return invalid recipes', async () => {
    const a = new StubProvider('a', 'm', [() => ({ recipes: [{ bad: true }] })]);
    const r = await handleGenerate(postGenerate(validBody({ count: 1 })), mk(), { providers: [a] }); expect(a.calls).toBeLessThanOrEqual(3); expect(r.status).not.toBe(200);
  });
  it('AI says "not enough" (empty list + reason) -> NO_VALID_RECIPES without retry', async () => {
    const a = new StubProvider('a', 'm', [() => ({ recipes: [], reason: 'المكونات مش كفاية' })]);
    const r = await handleGenerate(postGenerate(validBody({ count: 1 })), mk(), { providers: [a] }); expect(a.calls).toBe(1); expect(r.status).toBe(422);
  });
  it('after a failed generation the user can still be served the library closest dishes (no stranded request)', async () => {
    const e = mk({ LIBRARY_ENABLED: '1' }); const rec = mockValidRecipes({ ...validBody(), ingredients: [{ name: 'فراخ' }] } as unknown as GenerateRequest, 1)[0]!;
    const idx = [{ id: 'n1', name: 'فراخ بالرز', coreIds: ['chicken', 'rice', 'okra'], reviewed: true, hasContent: true, dishType: 'stew', mealTypes: ['lunch'] }];
    const bad = new StubProvider('a', 'm', [() => Promise.reject(new ProviderError('UNAVAILABLE', 'x'))]);
    const r = await handleGenerate(postGenerate(validBody({ ingredients: [{ name: 'فراخ' }, { name: 'رز' }], count: 1 })), e, { providers: [bad], libraryIndex: idx as any, libraryDishes: { n1: { id: 'n1', name: 'فراخ بالرز', recipe: rec, reviewed: true, source: 'pipeline', addedAt: '2026-12-02T00:00:00Z' } } });
    expect(r.status).toBe(200); expect(((await r.json()) as any).metadata.model).toBe('library-closest');
  });
  it('device quota is enforced end to end: 6th AI request from one device -> 429 DEVICE_DAILY (no library)', async () => {
    const e = mk({ BURST_PER_MIN: '100' }); let ck = ''; let last = 0; let reason = '';
    for (let i = 0; i < 6; i++) { const r = await handleGenerate(postGenerate(validBody({ count: 1 }), ck ? { cookie: ck } : {}), e, { providers: [ok()] }); if (!ck) ck = cookieFrom(r); last = r.status; if (r.status === 429) reason = ((await r.json()) as any).error.reason; }
    expect(last).toBe(429); expect(reason).toBe('DEVICE_DAILY');
  });
});
