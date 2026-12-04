import { describe, expect, it } from 'vitest';
import { multiLibrary } from '../../functions/_lib/library';
import type { Context } from '../../src/lib/recipe-engine/validate';
import type { LibraryIndexEntry } from '../../src/contract/library';

/** Sweets are never offered for غدا or عشا (QA step 3). The rule has to survive the pool widening, otherwise a lunch
 *  pick of «دقيق» comes back with شباكية - which is exactly what happened before ar-038 was classified. A pick that
 *  NAMES the sweet is an explicit ask and is honoured. */
const entry = (id: string, name: string, mealTypes: string[], coreIds: string[], dishType: string): LibraryIndexEntry =>
  ({ id, name, coreIds, reviewed: true, hasContent: true, dishType, mealTypes } as unknown as LibraryIndexEntry);

const index: LibraryIndexEntry[] = [
  entry('d-1', 'شباكية', ['lunch', 'dinner'], ['flour'], 'dessert'),
  entry('s-1', 'بيتزا مارجريتا', ['lunch'], ['flour', 'tomato'], 'pastry'),
  entry('k-1', 'كنافة', ['snack'], ['flour', 'sugar'], 'dessert'),
];
const ctx = (picks: Array<[string, string]>, mealType: string): Context =>
  ({ selected: picks.map(([key, nameAr]) => ({ key, role: 'main', nameAr })), pantry: [], pantryKeys: [], mealType, excluded: [], servings: 4, invent: false } as unknown as Context);
const got = (picks: Array<[string, string]>, meal: string) => { const r = multiLibrary(ctx(picks, meal), index, false); return [...r.strong, ...r.near].map((e) => e.name); };

describe('sweets', () => {
  it('never offers a sweet for lunch, even when the pool widens', () => expect(got([['flour', 'دقيق']], 'lunch')).not.toContain('شباكية'));
  it('never offers a sweet for dinner', () => expect(got([['flour', 'دقيق']], 'dinner')).not.toContain('شباكية'));
  it('offers sweets for a snack', () => expect(got([['flour', 'دقيق']], 'snack')).toContain('كنافة'));
  it('honours a pick that names the sweet', () => expect(got([['flour', 'كنافة']], 'lunch')).toContain('كنافة'));
});
