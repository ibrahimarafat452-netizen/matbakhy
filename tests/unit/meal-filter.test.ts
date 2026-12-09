// Ibrahim via main 2026-12-08 (rule 3): the meal is a filter, not a rank - the order runs over the chosen meal's dishes only.
import { describe, expect, it } from 'vitest';
import { narrowToMeal } from '../../functions/_lib/library';
import type { LibraryIndexEntry } from '../../src/contract/library';

const e = (id: string, mealTypes: LibraryIndexEntry['mealTypes']): LibraryIndexEntry =>
  ({ id, name: 'طبق ' + id, reviewed: true, hasContent: true, dishType: 'stew', mealTypes, coreIds: ['chicken'] } as LibraryIndexEntry);
const c = (id: string, mealTypes: LibraryIndexEntry['mealTypes']) => ({ e: e(id, mealTypes), missing: 0 });
const ids = (list: { e: LibraryIndexEntry }[]) => list.map((x) => x.e.id);

describe('rule 3: the meal filters the candidates before the order', () => {
  it('a dinner request keeps only dinner dishes when there are enough of them', () => {
    const list = [c('l1', ['lunch']), c('d1', ['dinner']), c('l2', ['lunch']), c('d2', ['dinner']), c('d3', ['dinner']), c('l3', ['lunch'])];
    expect(ids(narrowToMeal(list, 'dinner'))).toEqual(['d1', 'd2', 'd3']);
  });
  it('when the meal cannot fill a page the near meal answers instead of an empty screen', () => {
    const list = [c('d1', ['dinner']), c('l1', ['lunch']), c('l2', ['lunch']), c('l3', ['lunch'])];
    expect(ids(narrowToMeal(list, 'dinner'))).toEqual(['d1', 'l1', 'l2', 'l3']);
  });
  it('nothing of this meal or the near one: the answer stands', () => {
    const list = [c('b1', ['breakfast']), c('b2', ['breakfast'])];
    expect(ids(narrowToMeal(list, 'dinner'))).toEqual(['b1', 'b2']);
  });
});
