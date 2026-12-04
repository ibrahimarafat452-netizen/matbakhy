// AUDIT 950460f - flow with LIBRARY_MULTI=1 (as wrangler.toml [vars] now ships), chain-level halal, burst gate on library path.
import { describe, expect, it, beforeEach } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { handleGenerate } from '../../functions/_lib/handler';
import { mockValidRecipes } from '../../functions/_lib/mock';
import { haramText } from '../../functions/_lib/enrich';
import { memKv } from '../helpers/kv';
import { StubProvider, validBody, postGenerate, cookieFrom } from '../helpers/stubs';
import type { Env } from '../../functions/_lib/types';
import type { GenerateRequest } from '../../src/lib/recipe-engine/schema';
import { resetIpBurst } from '../../functions/_lib/quota';
beforeEach(() => { resetIpBurst(); });

const INDEX = JSON.parse(readFileSync('public/library/index.json', 'utf8'));
const DISHES: Record<string, unknown> = Object.fromEntries(readdirSync('public/library/dish').map((f) => [f.replace(/\.json$/, ''), JSON.parse(readFileSync(`public/library/dish/${f}`, 'utf8'))]));
const mk = (o: Record<string, string> = {}): Env => ({ APP_ENV: 'test', DEVICE_SECRET: 's', IP_SALT: 'i', ALLOWED_ORIGIN: 'https://loqma.pages.dev', QUOTA_KV: memKv(), LIBRARY_ENABLED: '1', ...o }) as Env;
const ai = (mut?: (r: any) => any) => new StubProvider('stub', 'm', [(i) => ({ recipes: mockValidRecipes(i.request, i.count).map((r) => (mut ? mut(r) : r)) })]);
const rec = (ing: string) => mockValidRecipes({ ...validBody(), ingredients: [{ name: ing }] } as unknown as GenerateRequest, 1)[0]!;
const hook = (id: string, name: string, ing: string) => ({ id, name, recipe: rec(ing), reviewed: true, source: 'pipeline', addedAt: '2026-12-02T00:00:00Z' });

describe('F1 chain-level halal on AI output (finding H2)', () => {
  it('haramText() now exists and sees tips, optionalAdditions, notes', () => {
    const r: any = rec('فراخ'); r.tips = ['ضيف نبيذ']; expect(haramText(r)).toContain('نبيذ');
  });
  it.each([['tips', (r: any) => ({ ...r, tips: ['ضيف شوية نبيذ أحمر للصوص'] })], ['optionalAdditions', (r: any) => ({ ...r, optionalAdditions: ['لحم خنزير'] })],
           ['ingredient note', (r: any) => ({ ...r, ingredients: r.ingredients.map((i: any, n: number) => (n === 0 ? { ...i, note: 'بيرة' } : i)) })]])
  ('AI dish with a haram term only in %s must be rejected and never saved', async (_n, mut) => {
    const kv = memKv(); const e = mk({ QUOTA_KV: kv as any }); const p = ai(mut);
    const r = await handleGenerate(postGenerate(validBody({ ingredients: [{ name: 'جمبري' }, { name: 'شوفان' }], count: 1 })), e, { providers: [p], libraryIndex: [] });
    const saved = await kv.get('lib:index');
    console.log('AUDIT haram-in-field', _n, 'status', r.status, 'saved index', saved ? 'YES' : 'no');
    expect(r.status).not.toBe(200); expect(saved).toBeNull();
  });
});

describe('F2 LIBRARY_MULTI=1 flow (staging file ships this flag in the shared [vars] block)', () => {
  it('wrangler.toml [vars] sets LIBRARY_MULTI="1" in the same block as APP_ENV="production"', () => {
    const t = readFileSync('wrangler.toml', 'utf8'); const vars = t.split('[vars]')[1]!.split(/\n\[/)[0]!;
    console.log('AUDIT MULTI in production vars:', /^LIBRARY_MULTI\s*=\s*"1"/m.test(vars), '| APP_ENV production:', /^APP_ENV\s*=\s*"production"/m.test(vars));
    expect(/^LIBRARY_MULTI\s*=\s*"1"/m.test(vars)).toBe(false); // desired until the owner approves: FAILS = it ships to production
  });
  it('strong match: library answers, AI is never called', async () => {
    const p = ai(); const e = mk({ LIBRARY_MULTI: '1' });
    const r = await handleGenerate(postGenerate(validBody({ ingredients: [{ name: 'فراخ' }], count: 1 })), e, { providers: [p], libraryIndex: [{ id: 'x1', name: 'فراخ مشوية', coreIds: ['chicken'], reviewed: true, hasContent: true, dishType: 'grill', mealTypes: ['lunch'] }], libraryDishes: { x1: hook('x1', 'فراخ مشوية', 'فراخ') } });
    expect(r.status).toBe(200); expect(p.calls).toBe(0);
  });
  it('near miss (secondary missing) is served before any AI call', async () => {
    // fixture name no longer says «بالكريمة»: an ingredient named in the title is defining (scoring.ts isDefining/inTitle), so missing it hides the dish by the zone rule (owner 2026-12-04). The cream here is a true secondary.
    const p = ai(); const e = mk({ LIBRARY_MULTI: '1' });
    const r = await handleGenerate(postGenerate(validBody({ ingredients: [{ name: 'فراخ' }, { name: 'رز' }], count: 1 })), e, { providers: [p], libraryIndex: [{ id: 'n1', name: 'فراخ بالرز', coreIds: ['chicken', 'rice', 'cream'], reviewed: true, hasContent: true, dishType: 'rice', mealTypes: ['lunch'] }], libraryDishes: { n1: hook('n1', 'فراخ بالرز', 'فراخ') } });
    expect(r.status).toBe(200); expect(p.calls).toBe(0);
  });
  it('library has nothing at all -> AI is called and costs one quota unit (design: AI only when the library is empty)', async () => {
    const p = ai(); const e = mk({ LIBRARY_MULTI: '1' });
    const r = await handleGenerate(postGenerate(validBody({ ingredients: [{ name: 'جمبري' }, { name: 'شوفان' }], count: 1 })), e, { providers: [p], libraryIndex: [] });
    console.log('AUDIT MULTI empty library status', r.status, 'ai calls', p.calls); expect(r.status).toBe(200); expect(p.calls).toBeGreaterThan(0);
  });
  it('real index, 12 typical fridges: every one is answered by the library, AI never called', async () => {
    const fr = [['فراخ', 'رز'], ['لحمة', 'بصل'], ['بيض', 'طماطم'], ['سمك', 'ليمون'], ['كوسة', 'لحمة'], ['بطاطس', 'فراخ'], ['عدس', 'رز'], ['فول'], ['مكرونة', 'طماطم'], ['باذنجان', 'طماطم'], ['جمبري', 'رز'], ['كبدة', 'بصل']];
    const miss: string[] = [];
    for (const f of fr) { const p = ai(); const r = await handleGenerate(postGenerate(validBody({ ingredients: f.map((name) => ({ name })), count: 3 })), mk({ LIBRARY_MULTI: '1', QUOTA_KV: memKv() as any }), { providers: [p], libraryIndex: INDEX, libraryDishes: DISHES });
      const b: any = r.status === 200 ? await r.json() : null; if (r.status !== 200 || p.calls > 0 || !b.recipes.length) miss.push(`${f.join('+')}:${r.status}`); }
    console.log('AUDIT fridges not answered by the library:', miss); expect(miss).toEqual([]);
  });
  it('MULTI + library empty + quota exhausted -> typed error, not a hang', async () => {
    const e = mk({ LIBRARY_MULTI: '1', QUOTA_PER_DAY: '1', BURST_PER_MIN: '99' }); let ck = ''; let last = 0;
    for (let i = 0; i < 2; i++) { const r = await handleGenerate(postGenerate(validBody({ ingredients: [{ name: 'جمبري' }, { name: 'شوفان' }], count: 1 }), ck ? { cookie: ck } : {}), e, { providers: [ai()], libraryIndex: [] }); if (!ck) ck = cookieFrom(r); last = r.status; }
    expect(last).toBe(429);
  });
});

describe('F3 burst gate on the library path (finding H4)', () => {
  const lib = { libraryIndex: [{ id: 'x1', name: 'فراخ مشوية', coreIds: ['chicken'], reviewed: true, hasContent: true, dishType: 'grill', mealTypes: ['lunch'] }] as any, libraryDishes: { x1: hook('x1', 'فراخ مشوية', 'فراخ') } };
  // Stale expectation fixed 2026-12-04: the library burst cap is 5x the AI burst (quota.ts libraryBurstGate, 30/min by
  // default) so a cook tapping «غيّرهم» is never rate-limited. The gate is real; the old test used the AI cap.
  it('same device (cookie kept): past the library burst cap in a minute -> 429 BURST', async () => {
    const e = mk({ QUOTA_LEAN: '1', BURST_PER_MIN: '1' }); let ck = ''; const st: number[] = [];
    for (let i = 0; i < 8; i++) { const r = await handleGenerate(postGenerate(validBody({ ingredients: [{ name: 'فراخ' }], count: 1 }), ck ? { cookie: ck } : {}), e, { providers: [ai()], ...lib }); if (!ck) ck = cookieFrom(r); st.push(r.status); }
    console.log('AUDIT same-cookie library statuses', st.join(',')); expect(st.filter((x) => x === 429).length).toBeGreaterThan(0);
  });
  it('FINDING: cookie-less client (new device each call) is not limited on the library path: 60 of 60 served', async () => {
    const e = mk({ QUOTA_LEAN: '1' }); let n = 0;
    for (let i = 0; i < 60; i++) if ((await handleGenerate(postGenerate(validBody({ ingredients: [{ name: 'فراخ' }], count: 1 })), e, { providers: [ai()], ...lib })).status === 200) n++;
    console.log('AUDIT cookie-less library serves of 60:', n); expect(n).toBeLessThan(60); // desired: per-IP limit on this path; FAILS
  });
});
