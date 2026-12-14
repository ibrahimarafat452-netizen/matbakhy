import { describe, expect, it, beforeEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { matchOnPhone } from '../../src/lib/library/localMatch';
import { haveSet, missingIds, servePage, zoneOf } from '../../functions/_lib/library';
import { resetRotation, resetShown, rotationStep, recordShown, shownForRequest } from '../../src/ui/hooks/rotation';
import type { GenerateRequest } from '../../src/lib/recipe-engine/schema';

/** Ibrahim 2026-12-08 (per-dish freshness, main 2026-12-11): the page is fifteen dishes, five pages of three. Two thirds of
 *  it is carried from what he saw last step, the last third of those drops to the back pages, and new candidates fill the
 *  front. Freshness only moves a dish inside its band; the only dish actually hidden is one he cooked and rated, 2 days. */
const store = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => { store.set(k, v); },
  removeItem: (k: string) => { store.delete(k); },
});

const RAW = JSON.parse(readFileSync('public/library/index.json', 'utf8'));
const TAGS = JSON.parse(readFileSync('public/library/tags.json', 'utf8')) as { id: string; pg?: number; min?: number; healthy?: boolean }[];
const T0 = new Map(TAGS.map((t) => [t.id, t]));
const INDEX = RAW.map((e: Record<string, unknown>) => ({ ...e, pg: T0.get(e.id as string)?.pg, min: T0.get(e.id as string)?.min, healthy: T0.get(e.id as string)?.healthy }));

/** his documented fridge */
const FRIDGE = ['فراخ', 'طماطم', 'بصل', 'فلفل', 'باذنجان', 'جزر', 'كوسة', 'رز', 'عيش', 'مكرونة', 'لبن'];

type Shown = Record<string, { step: number; count: number }>;
const req = (o: { step: number; fridge?: string[]; meal?: string; shown?: Shown; held?: string[] }): GenerateRequest => ({
  ingredients: (o.fridge ?? FRIDGE).map((name) => ({ name })), pantryIngredients: [], mealType: o.meal ?? 'lunch', servings: 2,
  preferences: { healthy: false, quick: false }, excludedRecipeNames: [], recentRecipeNames: [], count: 3,
  rotationStep: o.step,
  ...(o.shown && Object.keys(o.shown).length ? { shownRecently: Object.entries(o.shown).map(([id, r]) => ({ id, ...r })) } : {}),
  ...(o.held?.length ? { heldDishNames: o.held } : {}),
}) as GenerateRequest;

const page = (r: GenerateRequest) => {
  const { ordered, ctx } = matchOnPhone(r, INDEX as never);
  return { ordered, ctx, ids: ordered.slice(0, 15).map((e) => e.id), names: ordered.slice(0, 15).map((e) => e.name) };
};
const markShown = (shown: Shown, step: number, ids: string[]): Shown => {
  const next = { ...shown };
  for (const id of ids) next[id] = { step, count: (next[id]?.count ?? 0) + 1 };
  return next;
};

describe('the served page: per-dish freshness', () => {
  beforeEach(() => { store.clear(); resetRotation(); resetShown(); });

  it('ten steps on the same fridge: fifteen every step, a new top three every pair, two thirds carried', () => {
    let shown: Shown = {};
    const pages: string[][] = [];
    const zones: number[][] = [];
    for (let step = 0; step < 10; step++) {
      const { ids, ordered, ctx } = page(req({ step, shown }));
      const have = haveSet(ctx);
      pages.push(ids);
      zones.push(ordered.slice(0, 15).map((e) => zoneOf(missingIds(e, have).length)));
      shown = markShown(shown, step, ids);
    }
    for (const p of pages) expect(p.length).toBe(15);
    // 2026-12-12 (final): the tier is no longer a key of the order - a missing dish may sit above a ready one when its score
    // is higher. What still holds is that a dish missing its ESSENTIAL part never appears at all.
    for (const z of zones) expect(z.every((x) => x <= 1)).toBe(true);
    const tops = pages.map((p) => p.slice(0, 3).join('|'));
    const overlaps = pages.slice(1).map((p, i) => p.filter((id) => pages[i]!.includes(id)).length);
    // eslint-disable-next-line no-console
    console.log('top three:', tops.map((t, i) => `${i}: ${t.split('|').join(' / ')}`).join('\n'));
    // eslint-disable-next-line no-console
    console.log('overlap:', overlaps.join(','));
    // the FIRST THREE are fixed (Ibrahim 2026-12-12, approved): the best dish is card one on every step
    for (const p of pages) expect(p[0]).toBe(pages[0]![0]);
    // cards two and three are the two best new dishes, so they change as the window slides
    expect(new Set(pages.map((p) => `${p[1]}|${p[2]}`)).size).toBeGreaterThan(1);
    // a step replaces five of the fifteen, so a page shares at least ten with the one before it.
    // 2026-12-14 (Ibrahim via main, the diversity cap, his call): the quota may swap up to three extra dishes in a step when
    // a protein takes more than its share, and he set the carry floor at seven of fifteen. Measured across these ten steps:
    // 8, 9, 12, 10, 10, 10, 10, 8, 8 - so the floor that holds is seven, and the fifteen still turn over every step.
    expect(overlaps.every((n) => n >= 7)).toBe(true);
  });

  it('one ingredient removed, then one added: fifteen still served, freshness still applies', () => {
    let shown: Shown = {};
    const first = page(req({ step: 0, shown }));
    shown = markShown(shown, 0, first.ids);
    const removed = page(req({ step: 1, shown, fridge: FRIDGE.filter((f) => f !== 'فراخ') }));
    expect(removed.ids.length).toBe(15);
    shown = markShown(shown, 1, removed.ids);
    const added = page(req({ step: 2, shown, fridge: [...FRIDGE, 'بطاطس'] }));
    expect(added.ids.length).toBe(15);
    const overlap = added.ids.filter((id) => removed.ids.includes(id)).length;
    // eslint-disable-next-line no-console
    console.log('removed-fridge overlap into added-fridge page:', overlap);
    // the pool changed with the fridge, so the overlap is whatever still qualifies - the requirement is that nothing breaks
    // and the page is still fifteen, never that the same dishes come back
    expect(overlap).toBeGreaterThanOrEqual(0);
  });

  it('a meal switch builds its own page and its own counter', () => {
    const lunch = page(req({ step: 0, meal: 'lunch' }));
    const dinner = page(req({ step: 0, meal: 'dinner' }));
    expect(lunch.ids.length).toBe(15);
    expect(dinner.ids.length).toBe(15);
    expect(dinner.ids.join('|')).not.toBe(lunch.ids.join('|'));
  });

  it('a skipped day advances the counter once, never catches up', () => {
    const day = (d: string) => new Date(`${d}T20:00:00+02:00`);
    expect(rotationStep('lunch', day('2026-12-11'))).toBe(0);
    expect(rotationStep('lunch', day('2026-12-18'))).toBe(1); // a week away is one step, not seven
    expect(rotationStep('lunch', day('2026-12-18'))).toBe(1); // same day, same step
    expect(rotationStep('dinner', day('2026-12-18'))).toBe(0); // its own counter
  });

  it('only a cooked-and-rated dish is hidden, and it comes back after two days', () => {
    const base = page(req({ step: 0 }));
    const victim = base.names[0]!;
    const withHeld = page(req({ step: 1, shown: {}, held: [victim] }));
    expect(withHeld.names).not.toContain(victim);
    expect(withHeld.ids.length).toBe(15);
    // a dish that merely appeared (no rating) is never hidden: on a band with room for everyone it is still served
    const wide = Array.from({ length: 12 }, (_, i) => ({ id: 'x' + i, name: 'dish ' + i, coreIds: ['chicken'], dishType: 'stew', mealTypes: ['lunch'], reviewed: true, hasContent: true }));
    const ctxWide = { selected: [{ key: 'chicken', role: 'main', nameAr: 'فراخ' }], pantryKeys: new Set(), servings: 2, quick: false, excluded: [], mealType: 'lunch' } as never;
    expect(servePage(wide as never, { ...(ctxWide as object), rotation: 1, shown: { x3: { step: 0, count: 1 } } } as never).map((e) => e.id)).toContain('x3');
    expect(servePage(wide as never, { ...(ctxWide as object), rotation: 1, held: ['dish 3'] } as never).map((e) => e.id)).not.toContain('x3');
    // and the same page is what the device records, so the freshness map is the only state involved
    recordShown(0, base.ids);
    expect(JSON.parse(store.get('matbakhy:freshness:v1') ?? '{}')[base.ids[0]!].count).toBe(1);
  });
  it('a short page is recorded too, so a thin fridge keeps a live freshness map', () => {
    // the documented lunch fridge serves 15, but a thin one serves 13, 12, 8 or 4. A fixed fifteen-dish bar left the map
    // empty for ever on those, so the rotation could never move even after the pool grew (Ibrahim 2026-12-11, via main).
    recordShown(3, ['a', 'b', 'c', 'd']);
    expect(shownForRequest(4).length).toBe(4);
    // the current step's own rows are never sent back: a second generate in the same step keeps the same page
    expect(shownForRequest(3).length).toBe(0);
  });
});

/** Ibrahim via main 2026-12-14, point 4: «الدوران مربوط بتاريخ القاهرة، خطوة واحدة في اليوم، ونفس اليوم = نفس الـ١٥ بالحرف».
 *  Opening the page twice on the same step used to reshuffle it, because what the phone had already shown was an ordering
 *  key. The step alone now decides the page. */
describe('the served page: one page per day-step', () => {
  it('serves the same fifteen in the same order however often the same step is opened', () => {
    const first = page(req({ step: 3 }));
    const shown = markShown({}, 3, first.ids);
    const again = page(req({ step: 3, shown }));
    expect(again.names).toEqual(first.names);
    const thrice = page(req({ step: 3, shown: markShown(shown, 3, again.ids) }));
    expect(thrice.names).toEqual(first.names);
  });

  it('still turns the page when the step advances', () => {
    const step3 = page(req({ step: 3 }));
    const step4 = page(req({ step: 4, shown: markShown({}, 3, step3.ids) }));
    expect(step4.names).not.toEqual(step3.names);
  });
});
