import { describe, expect, it } from 'vitest';
import { multiLibrary } from '../../functions/_lib/library';
import type { Context } from '../../src/lib/recipe-engine/validate';
import type { LibraryIndexEntry } from '../../src/contract/library';

/** Dinner is the thin meal (33 dinner-only dishes against 254 lunch-only), so a dinner pick with a good ingredient
 *  could come back empty. The pool widens instead of answering «مفيش». */
const entry = (id: string, name: string, mealTypes: string[], coreIds: string[]): LibraryIndexEntry =>
  ({ id, name, coreIds, reviewed: true, hasContent: true, dishType: 'stew', mealTypes } as unknown as LibraryIndexEntry);

const index: LibraryIndexEntry[] = [
  entry('x-1', 'طاجن بامية', ['lunch'], ['okra', 'onion']),
  entry('x-2', 'بامية بالصلصة', ['lunch'], ['okra', 'tomato']),
  entry('x-3', 'يخنة بامية', ['lunch'], ['okra', 'garlic']),
];
const ctx = (mealType: string): Context => ({ selected: [{ key: 'okra', role: 'main', nameAr: 'بامية' }], pantry: [], pantryKeys: [], mealType, excluded: [], servings: 4, invent: false } as unknown as Context);

describe('meal gate', () => {
  it('a dinner pick still gets dishes when nothing in the library is tagged dinner', () => {
    const r = multiLibrary(ctx('dinner'), index, false);
    expect(r.strong.length + r.near.length).toBeGreaterThan(0);
  });
  it('a lunch pick keeps its own pool', () => {
    const r = multiLibrary(ctx('lunch'), index, false);
    expect(r.strong.length + r.near.length).toBeGreaterThan(0);
  });
});
