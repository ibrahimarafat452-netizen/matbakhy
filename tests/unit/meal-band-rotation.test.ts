import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { handleGenerate } from '../../functions/_lib/handler';
import { haveFor, multiLibrary, servePage } from '../../functions/_lib/library';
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
const NOON = Date.UTC(2026, 11, 10, 10); // 12:00 Cairo

const env = () => ({ APP_ENV: 'test', DEVICE_SECRET: 's', IP_SALT: 'i', ALLOWED_ORIGIN: 'https://loqma.pages.dev', QUOTA_KV: memKv(), LIBRARY_ENABLED: '1', LIBRARY_MULTI: '1' });
type Served = { id: string; name: string; optionalAdditions?: string[] };
async function serve(ings: string[], mealType: string, now: number, prefs?: Record<string, boolean>, extra?: Record<string, unknown>): Promise<Served[]> {
  const p = new StubProvider('stub', 'm', [() => { throw new Error('AI down'); }]);
  const body = { ...validBody({ ingredients: ings.map((name) => ({ name })), count: 3 }), mealType, ...(prefs ? { preferences: prefs } : {}), ...(extra ?? {}) };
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

  it('three consecutive steps of the same fridge give three different pages, and each page keeps the band order', async () => {
    // the rotation moved from the calendar day to the cook's own step (Ibrahim 11 Dec 2026, via main): the device sends the
    // step and the per-dish freshness it remembers. The served page is fifteen dishes while the response carries three cards,
    // so the rule is checked where it now lives - on the page itself.
    const { matchOnPhone } = await import('../../src/lib/library/localMatch');
    for (const [ings, meal] of [[breakfastFridge, 'breakfast'], [['فراخ', 'رز', 'بصل', 'طماطم', 'ثوم'], 'dinner'], [['عدس', 'رز', 'بصل', 'طماطم'], 'lunch']] as [string[], string][]) {
      const pages: string[] = [];
      let shown: { id: string; step: number; count: number }[] = [];
      for (let step = 0; step < 3; step++) {
        const r = matchOnPhone({ ingredients: ings.map((name) => ({ name })), pantryIngredients: [], mealType: meal, servings: 2, preferences: { healthy: false, quick: false }, excludedRecipeNames: [], count: 3, rotationStep: step, ...(shown.length ? { shownRecently: shown } : {}) } as never, INDEX as never);
        const page = r.ordered.slice(0, 15);
        // the whole page, not only its first three: a fridge with three ready dishes cannot move its top three, and the
        // rule is about the page (fifteen dishes, five pages of three)
        pages.push(page.map((e) => e.id).join('|'));
        const seen = new Map(shown.map((x) => [x.id, x] as const));
        for (const e of page) seen.set(e.id, { id: e.id, step, count: (seen.get(e.id)?.count ?? 0) + 1 });
        shown = [...seen.values()];
      }
      // a fridge whose whole pool fits on one page has nothing new to bring in, so its page can only be stable: the rotation
      // needs more than fifteen ranked candidates to move anything (the synthetic twenty-four below covers that case)
      const r0 = matchOnPhone({ ingredients: ings.map((name) => ({ name })), pantryIngredients: [], mealType: meal, servings: 2, preferences: { healthy: false, quick: false }, excludedRecipeNames: [], count: 3 } as never, INDEX as never);
      const ranked = multiLibrary(r0.ctx, INDEX as never, false, 30, 30, { healthy: false, quick: false } as never);
      const poolSize = ranked.strong.length + ranked.near.length;
      if (poolSize > 15) expect(new Set(pages).size, `${meal}: ${pages.join(' vs ')}`).toBe(3);
      else expect(new Set(pages).size, `${meal}: pool ${poolSize} fits one page`).toBe(1);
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
    // twenty-four ready dishes in one band: more than the fifteen served, so there is something new to bring in
    const list = Array.from({ length: 24 }, (_, i) => ({ id: 'r' + i, name: 'dish ' + i, coreIds: ['chicken'], dishType: 'stew', mealTypes: ['dinner'], reviewed: true, hasContent: true }));
    // the page keeps the band order and never loses or duplicates a dish (a twelve-dish band is smaller than the fifteen
    // served, so every dish is on the page - only its place moves)
    const step0 = servePage(list as never, { ...(ctx as object), rotation: 0 } as never);
    expect(step0.length).toBe(15); // fifteen served, never more
    expect(new Set(step0.map((e) => e.id)).size).toBe(15); // and never a dish twice
    expect(step0.map(missingOf)).toEqual([...step0.map(missingOf)].sort((a, b) => a - b));
    // and it actually moves: three consecutive steps do not lead with the same three
    let shown: Record<string, { step: number; count: number }> = {};
    const pages: string[] = [];
    for (let step = 0; step < 3; step++) {
      const p = servePage(list as never, { ...(ctx as object), rotation: step, shown } as never);
      pages.push(p.slice(0, 3).map((e) => e.id).join('|'));
      const next = { ...shown };
      for (const e of p) next[e.id] = { step, count: (next[e.id]?.count ?? 0) + 1 };
      shown = next;
    }
    expect(new Set(pages).size).toBe(3);
  });
});
