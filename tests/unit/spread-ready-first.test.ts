import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildContext } from '../../src/lib/recipe-engine/validate';
import { multiLibrary } from '../../functions/_lib/library';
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
  it('still answers a pick whose only dishes are of another meal', () => {
    const c = buildContext(req(['لبنة']));
    const r = multiLibrary(c, INDEX, false);
    expect(r.strong.length + r.near.length).toBeGreaterThan(0);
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
