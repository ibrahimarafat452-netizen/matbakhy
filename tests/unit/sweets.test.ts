import { describe, expect, it } from 'vitest';
import { multiLibrary } from '../../functions/_lib/library';
import type { Context } from '../../src/lib/recipe-engine/validate';
import type { LibraryIndexEntry } from '../../src/contract/library';

/** Owner rule 2026-12-05 (via main): a dessert is a name-search dish only. It is offered for no meal at all - not غدا,
 *  عشا, not «لقمة خفيفة» and not «أي وقت» - and the rule has to survive the pool widening, otherwise a pick of «دقيق»
 *  comes back with شباكية. A pick that NAMES the sweet (كنافة typed as an ingredient) is still an explicit ask and is
 *  honoured, because that is the name search by another door. */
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
  it('never offers a sweet for «لقمة خفيفة» either (owner 2026-12-05: the snack route loses them too)', () => expect(got([['flour', 'دقيق']], 'snack')).not.toContain('كنافة'));
  it('never offers a sweet for «أي وقت»', () => expect(got([['flour', 'دقيق']], 'any')).not.toContain('كنافة'));
  // 2026-12-06 (Ibrahim, desserts item 4): desserts are found by the dish-name search ONLY. OLD expectation: a pick that names the sweet
  // (كنافة) brings it into a lunch route. NEW: it does not; the sweet never enters a meal pool, named or not.
  it('a pick that names the sweet no longer brings it into a meal route (name search only)', () => expect(got([['flour', 'كنافة']], 'lunch')).not.toContain('كنافة'));
});
