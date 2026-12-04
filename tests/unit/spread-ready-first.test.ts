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
