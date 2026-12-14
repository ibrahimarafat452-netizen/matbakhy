import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildContext } from '../../src/lib/recipe-engine/validate';
import { multiLibrary, usesPick } from '../../functions/_lib/library';
import type { LibraryIndexEntry } from '../../src/contract/library';
import type { GenerateRequest } from '../../src/lib/recipe-engine/schema';

/** QA 4 (2026-12-05), against the real index.
 *  (1) «سفرة» at dinner: dinner عدس+رز+بصل used to lead with soups and say «مفيش سفرة» while nine ready rice and legume
 *      dishes waited one press away. A spread leads with a dish the cook can cook now.
 *  (2) The widened pool never answers a main meal with a dessert: dinner دقيق+لبن+شوفان came back with عصيدة. */
const INDEX: LibraryIndexEntry[] = JSON.parse(readFileSync('public/library/index.json', 'utf8'));
const req = (names: string[], over: Partial<GenerateRequest> = {}): GenerateRequest => ({
  ingredients: names.map((name) => ({ name })), pantryIngredients: [], mealType: 'dinner', servings: 2,
  preferences: { healthy: false, quick: false }, excludedRecipeNames: [], count: 3, ...over,
} as GenerateRequest);
const HEARTY = ['stew', 'rice', 'grill', 'stuffed', 'fish', 'pasta', 'legumes'];

describe('«سفرة» and the meal gate (QA 4)', () => {
  it('leads with a ready hearty dish and never says «مفيش سفرة» when the library has one', () => {
    const c = buildContext(req(['عدس', 'رز', 'بصل'], { preferences: { healthy: false, quick: false, hearty: true } } as never));
    const r = multiLibrary(c, INDEX, false, 8, 6, { hearty: true });
    expect(r.dropped).not.toContain('hearty');
    const first = r.strong[0];
    expect(first, 'no ready hearty dish at all').toBeTruthy();
    expect(HEARTY).toContain(first!.dishType ?? '');
  });
  it('never serves a dessert for dinner, even when the picks are in its name', () => {
    const c = buildContext(req(['دقيق', 'لبن', 'شوفان']));
    const r = multiLibrary(c, INDEX, false);
    for (const e of [...r.strong, ...r.near]) expect(e.dishType).not.toBe('dessert');
  });
  it('a labneh pick no longer borrows a yogurt dish (family removed 2026-12-11), and its own three dishes all need cucumber', () => {
    // 2026-12-11 (Ibrahim via main): yogurt/labneh is no longer a swap family. This case only ever passed because the pick
    // expanded to yogurt and answered with a yogurt dish. Observed now: the three labneh dishes (gl-028, hm-053, wd-057)
    // carry cucumber as a defining id, so with labneh alone they are hidden by the defining rule, and nothing else is served.
    // The meal-stepdown rule this case was named for is still covered by the fixture test below («a meal with nothing ready
    // steps down one meal»), which uses a library where the answer really is one meal over.
    // 2026-12-14 (Ibrahim via main, point 9): a simple dish (two core ids or fewer) now stays a candidate even when it uses
    // none of the pick, so one such dish answers a labneh-only fridge instead of an empty screen. The labneh dishes
    // themselves are still hidden by the defining rule, and no yogurt dish is borrowed.
    const c = buildContext(req(['لبنة']));
    const r = multiLibrary(c, INDEX, false);
    const served = [...r.strong, ...r.near];
    expect(served.length).toBe(1);
    expect(served[0]!.coreIds.length).toBeLessThanOrEqual(2);
    for (const e of served) expect(['gl-028', 'hm-053', 'wd-057']).not.toContain(e.id);
  });
});

describe('the عجة core (owner decision via main 2026-12-05)', () => {
  it('never asks for flour on عجة: eggs and parsley are its core', () => {
    const ojja = INDEX.find((e) => e.id === 'eg-060')!;
    expect(ojja.coreIds).not.toContain('flour');
    const c = buildContext(req(['بيض', 'جبنة'], { mealType: 'breakfast' } as never));
    expect(multiLibrary(c, INDEX, false).strong.length + multiLibrary(c, INDEX, false).near.length).toBeGreaterThan(0);
  });
});

describe('a meal with nothing ready steps down one meal (main 2026-12-05)', () => {
  const E = (id: string, name: string, mealTypes: string[], coreIds: string[], dishType: string): LibraryIndexEntry =>
    ({ id, name, coreIds, reviewed: true, hasContent: true, dishType, mealTypes } as unknown as LibraryIndexEntry);
  const small: LibraryIndexEntry[] = [
    E('s-1', 'شوربة خضار', ['dinner'], ['lentils', 'carrot'], 'soup'),
    E('r-1', 'عدس بالزيت', ['lunch'], ['lentils', 'salt'], 'legumes'),
  ];
  it('serves the ready dish of the nearest meal instead of only a dish that cannot be cooked now', () => {
    const r = multiLibrary(buildContext(req(['عدس'])), small, false);
    expect([...r.strong, ...r.near].map((e) => e.id)).toContain('r-1');
  });
  it('keeps a dish whose name carries the pick first, even when it is missing something', () => {
    const named: LibraryIndexEntry[] = [
      E('n-1', 'سلطة عدس', ['dinner'], ['lentils', 'yogurt'], 'salad'),
      E('r-2', 'شوربة العدس', ['lunch'], ['lentils', 'salt'], 'soup'),
    ];
    const r = multiLibrary(buildContext(req(['عدس'])), named, false);
    expect([...r.strong, ...r.near][0]!.id).toBe('n-1');
  });
});

describe('sweet pastries and staples (QA 4, 2026-12-05)', () => {
  it('never serves a honey-sweet pastry or a breakfast-only sweet dish for dinner', () => {
    const r = multiLibrary(buildContext(req(['دقيق', 'لبن', 'شوفان'])), INDEX, false);
    const names = [...r.strong, ...r.near].map((e) => e.name);
    expect(names.join(' ')).not.toContain('بالعسل');
  });
  it('olive oil is a staple in both taxonomies, so it is never «ناقصك»', async () => {
    const server = await import('../../src/lib/ingredients/taxonomy');
    const ui = await import('../../src/contract/taxonomy');
    expect(server.CATALOG.find((i) => i.id === 'olive_oil')!.role).toBe('pantry');
    expect(ui.TAXONOMY.find((i) => i.id === 'olive_oil')!.role).toBe('pantry');
  });
});

// Main decision 2026-12-05: in a multi-pick every pick gets an answer. Dinner ملوخية+سجق+بامية used to come back as one
// card (سجق بالصلصة) because the meal gate kept only the dish of one pick; ملوخية and بامية have ready dishes one meal over.
describe('a multi-pick answers every pick', () => {
  const uses = (e: { coreIds: string[]; allIds?: string[] }, id: string) => (e.allIds ?? e.coreIds).includes(id);
  it('brings a ready dish for each pick whose dishes sit one meal over', () => {
    const c = buildContext(req(['ملوخية', 'سجق', 'بامية']));
    const r = multiLibrary(c, INDEX, false);
    const all = [...r.strong, ...r.near];
    expect(all.some((e) => uses(e, 'molokhia'))).toBe(true);
    expect(all.some((e) => uses(e, 'okra'))).toBe(true);
    expect(r.strong.length).toBeGreaterThanOrEqual(2);
  });
  it('a pick-named dish still answers its own pick', () => {
    const c = buildContext(req(['طماطم', 'خيار'], { mealType: 'lunch' }));
    const r = multiLibrary(c, INDEX, false);
    // 2026-12-11 (Ibrahim via main, final): the served order is meal fit then the score after the discount, and the
    // defining list is hand-written again, so the first card is not guaranteed to be the dish whose name carries the
    // pick. What must still hold is the point of the case: the pick is answered.
    const first = [...r.strong, ...r.near][0]!;
    // 2026-12-11 (any-of groups): the first card is now a vegetable tray opened by cucumber, whose core does not name the
    // pick. The engine's own rule decides what counts as using a pick, so the case asks that question instead.
    const picks = new Set(c.selected.filter((s) => s.role !== 'pantry').map((s) => s.key));
    expect(usesPick(first, picks)).toBe(true);
  });
});
