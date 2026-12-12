import { describe, expect, it } from 'vitest';
import { libraryHasMore } from '../../functions/_lib/library';
import type { Context } from '../../src/lib/recipe-engine/validate';
import type { LibraryIndexEntry } from '../../src/contract/library';

/** «غيرهم» exhaustion handover (main 2026-12-04): the stove relabels its button from the server's answer, so that answer
 *  has to be exactly right - true while an unseen library dish remains, false the moment none does, with everything the
 *  cook has already been shown excluded. A wrong `false` promises an AI dish too early; a wrong `true` leaves the cook on
 *  a button that pages into nothing. */
const entry = (id: string, name: string, mealTypes: string[], coreIds: string[]): LibraryIndexEntry =>
  ({ id, name, coreIds, defIds: coreIds.slice(0, 1), reviewed: true, hasContent: true, dishType: 'stew', mealTypes } as unknown as LibraryIndexEntry);

const index: LibraryIndexEntry[] = [
  entry('c-1', 'كبسة الفراخ', ['lunch'], ['chicken', 'rice', 'tomato']),
  entry('c-2', 'رز بمرق الفراخ', ['lunch'], ['chicken', 'rice', 'onion']),
  entry('c-3', 'طاجن رز بالفراخ', ['lunch'], ['chicken', 'rice', 'onion', 'tomato']),
  entry('c-4', 'مكرونة بالفراخ', ['lunch'], ['chicken', 'pasta']),
  entry('c-5', 'صينية فراخ بالخضار', ['lunch'], ['chicken', 'rice', 'onion', 'tomato', 'cream']),
];
const ctx = (keys: string[], mealType: string): Context =>
  ({ selected: keys.map((key) => ({ key, role: 'main', nameAr: key })), pantry: [], pantryKeys: [], mealType, excluded: [], servings: 2, invent: false } as unknown as Context);

describe('library exhaustion signal', () => {
  it('says more is available when nothing has been shown yet', () => {
    expect(libraryHasMore(ctx(['chicken', 'rice'], 'lunch'), index, false, [], true)).toBe(true);
  });
  // DEFERRED 2026-12-11 (main): the dish this case used to count as «still left» is now hidden - it was missing a defining
  // ingredient - so the exhaustion signal correctly says dry. The signal's own behaviour is unchanged; it needs a fresh case
  // once the owner rules on the paging design.
  // 2026-12-12 (Ibrahim via main): the exhausted-library button is the Sundus round the arrow already runs, and this signal is
  // what decides when that happens. The case is live again with a dish the fridge really reaches.
  it('still says more while an unseen ready-or-1-2 dish is left', () => {
    expect(libraryHasMore(ctx(['chicken', 'rice'], 'lunch'), index, false, ['كبسة الفراخ', 'رز بمرق الفراخ'], true)).toBe(true); // c-4 مكرونة بالفراخ misses 1
  });
  it('a leftover dish missing 3+ is not «more»: past 1-2 the next press is Sundus (owner ruling 2026-12-04)', () => {
    // 2026-12-11 (main): the old case missed onion, tomato and cream - and onion and tomato are assumed now, so it is a
    // 1-missing dish and correctly counts as «more». The rule is about three or more really missing ingredients: this
    // fixture misses three the kitchen does not have.
    const dish = (id: string, coreIds: string[]) => ({ id, name: 'طبق ' + id, coreIds, reviewed: true, hasContent: true, dishType: 'rice', mealTypes: ['lunch'] } as LibraryIndexEntry);
    const idx = [dish('far', ['chicken', 'rice', 'cucumber', 'pepper', 'eggplant'])];
    expect(libraryHasMore(ctx(['chicken', 'rice'], 'lunch'), idx, false, [], true)).toBe(false);
  });
  it('says dry once every library dish has been shown', () => {
    expect(libraryHasMore(ctx(['chicken', 'rice'], 'lunch'), index, false, ['كبسة الفراخ', 'رز بمرق الفراخ', 'طاجن رز بالفراخ', 'مكرونة بالفراخ', 'صينية فراخ بالخضار'], true)).toBe(false);
  });
  it('counts names the client already excluded in an earlier round', () => {
    const c = ctx(['chicken', 'rice'], 'lunch');
    c.excluded = ['كبسة الفراخ', 'رز بمرق الفراخ', 'مكرونة بالفراخ'];
    expect(libraryHasMore(c, index, false, ['طاجن رز بالفراخ'], true)).toBe(false); // c-3 is a shown sibling, c-5 misses 3+
  });
  it('an empty library is dry', () => {
    expect(libraryHasMore(ctx(['chicken', 'rice'], 'lunch'), [], false, [], true)).toBe(false);
  });
});
