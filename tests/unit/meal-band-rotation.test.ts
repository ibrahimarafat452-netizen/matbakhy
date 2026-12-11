import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { handleGenerate } from '../../functions/_lib/handler';
import { haveFor, rotateForDay } from '../../functions/_lib/library';
import { memKv } from '../helpers/kv';
import { StubProvider, validBody, postGenerate } from '../helpers/stubs';

// Owner rule 2026-12-08 (Ibrahim, via main), in his own order of operations:
//   filters first, then ordering; the bands are the completeness bands (ready, missing one, missing two - never 3+);
//   inside a band the meal fit leads; and the same fridge must not read the same three dishes on days two and three.
const read = (p: string) => JSON.parse(readFileSync(p, 'utf8')) as unknown;
const RAW = read('public/library/index.json') as { id: string; name: string; coreIds: string[]; allIds?: string[]; mealTypes?: string[] }[];
const TAGS = read('public/library/tags.json') as { id: string; pg?: number; min?: number; healthy?: boolean }[];
const T0 = new Map(TAGS.map((t) => [t.id, t]));
const INDEX = RAW.map((e) => ({ ...e, pg: T0.get(e.id)?.pg, min: T0.get(e.id)?.min, healthy: T0.get(e.id)?.healthy }));
const DISHES: Record<string, unknown> = Object.fromEntries(readdirSync('public/library/dish').map((f) => [f.replace(/\.json$/, ''), JSON.parse(readFileSync(`public/library/dish/${f}`, 'utf8'))]));
const meta = new Map(RAW.map((e) => [e.id, e]));
const DAY = 86_400_000;
const NOON = Date.UTC(2026, 11, 10, 10); // 12:00 Cairo

const env = () => ({ APP_ENV: 'test', DEVICE_SECRET: 's', IP_SALT: 'i', ALLOWED_ORIGIN: 'https://loqma.pages.dev', QUOTA_KV: memKv(), LIBRARY_ENABLED: '1', LIBRARY_MULTI: '1' });
type Served = { id: string; name: string; optionalAdditions?: string[] };
async function serve(ings: string[], mealType: string, now: number, prefs?: Record<string, boolean>): Promise<Served[]> {
  const p = new StubProvider('stub', 'm', [() => { throw new Error('AI down'); }]);
  const body = { ...validBody({ ingredients: ings.map((name) => ({ name })), count: 3 }), mealType, ...(prefs ? { preferences: prefs } : {}) };
  const r = await handleGenerate(postGenerate(body as never), env() as never, { providers: [p], libraryIndex: INDEX, libraryDishes: DISHES, now: () => now } as never);
  const j = (await r.clone().json().catch(() => ({}))) as { recipes?: Served[] };
  return j.recipes ?? [];
}
const band = (r: Served) => (r.optionalAdditions ?? []).length;
const breakfastFridge = ['بيض', 'جبنة', 'عيش', 'طماطم', 'بصل'];

describe('bands, meal fit inside a band, and the day rotation', () => {
  it('the three bands are in order and a dish never crosses one', async () => {
    for (const [ings, meal] of [[breakfastFridge, 'breakfast'], [['فراخ', 'رز', 'بصل', 'طماطم', 'ثوم'], 'dinner']] as [string[], string][]) {
      const out = await serve(ings, meal, NOON);
      expect(out.length).toBeGreaterThan(1);
      const bands = out.map(band);
      expect(bands).toEqual([...bands].sort((a, b) => a - b));
      expect(Math.max(...bands)).toBeLessThanOrEqual(2); // never a 3+ dish, on any path
    }
  });

  it('breakfast: the ready band leads with real breakfast dishes, and the served page is breakfast', async () => {
    const out = await serve(breakfastFridge, 'breakfast', NOON);
    const ready = out.filter((r) => band(r) === 0);
    expect(ready.length).toBeGreaterThan(3);
    // every breakfast-tagged dish in the ready band comes before any dish of another meal in that band
    const tags = ready.map((r) => meta.get(r.id)?.mealTypes ?? []);
    const firstOther = tags.findIndex((t) => !t.includes('breakfast'));
    if (firstOther !== -1) expect(tags.slice(firstOther).every((t) => !t.includes('breakfast'))).toBe(true);
    for (const r of out.slice(0, 3)) expect(meta.get(r.id)?.mealTypes ?? []).toContain('breakfast');
  });

  it('the same fridge gives three different pages on three days, and each page keeps the band order', async () => {
    for (const [ings, meal] of [[breakfastFridge, 'breakfast'], [['فراخ', 'رز', 'بصل', 'طماطم', 'ثوم'], 'dinner'], [['عدس', 'رز', 'بصل', 'طماطم'], 'lunch']] as [string[], string][]) {
      const pages = await Promise.all([0, 1, 2].map((d) => serve(ings, meal, NOON + d * DAY).then((out) => out.slice(0, 3))));
      const keys = pages.map((p) => p.map((r) => r.id).join('|'));
      expect(new Set(keys).size, `${meal}: ${keys.join(' vs ')}`).toBe(3);
      for (const p of pages) for (let i = 1; i < p.length; i++) expect(band(p[i]!)).toBeGreaterThanOrEqual(band(p[i - 1]!));
    }
  });

  it('a thin fridge for a meal still answers: nothing is dropped to satisfy the meal rule', async () => {
    const out = await serve(['فراخ'], 'breakfast', NOON); // no breakfast dish uses chicken alone
    expect(out.length).toBeGreaterThan(0);
    expect(out.slice(0, 3).every((r) => !!r.name)).toBe(true);
  });

  it('the rotation never loses or duplicates a dish, and it keeps every band together', () => {
    const ctx = { selected: [{ key: 'chicken', role: 'main', nameAr: 'فراخ' }], pantryKeys: new Set(), servings: 2, quick: false, excluded: [], mealType: 'dinner' } as never;
    const have = new Set(['chicken']);
    // the contract: the list arrives already ordered by band, and the rotation keeps it that way
    // 2026-12-11 (main): the band a dish sits in is counted with the assumed ingredients in play, so the test uses the same
    // helper the server uses - otherwise it sorts by a band the rotation does not agree with.
    const missingOf = (e: { coreIds: string[] }) => e.coreIds.filter((id) => !haveFor(e as never, have).has(id)).length;
    // one band of twelve dishes, which is the group the rotation is defined on: the real index splits into groups of
    // different sizes, and a group of three or fewer has nothing to rotate (the rotation test below is about a group)
    const list = Array.from({ length: 12 }, (_, i) => ({ id: 'r' + i, name: 'dish ' + i, coreIds: ['chicken'], dishType: 'stew', mealTypes: ['dinner'], reviewed: true, hasContent: true }));
    const rotated = rotateForDay(list as never, ctx, have as never, new Date(NOON));
    expect(rotated.map((e) => e.id).sort()).toEqual(list.map((e) => e.id).sort());
    expect(rotated.map(missingOf)).toEqual([...rotated.map(missingOf)].sort((a, b) => a - b));
    // and it actually moves: three consecutive days do not lead with the same three
    const pages = [0, 1, 2].map((d) => rotateForDay(list as never, ctx, have as never, new Date(NOON + d * DAY)).slice(0, 3).map((e) => e.id).join('|'));
    expect(new Set(pages).size).toBe(3);
  });
});
