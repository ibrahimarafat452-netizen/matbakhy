import { describe, expect, it } from 'vitest';
import { zoneSort } from '../../functions/_lib/library';
import type { LibraryIndexEntry } from '../../src/contract/library';

// Ibrahim via main 2026-12-14: the first card is never a sandwich, a salad or a dip while a complete plate (the picked protein
// and a picked starch) is on the list. Order: complete plate, then any other cooked dish, then sandwich/salad/dip.
const e = (id: string, dishType: string, ids: string[]): LibraryIndexEntry =>
  ({ id, name: id, coreIds: ids, allIds: ids, dishType, mealTypes: ['lunch'], cuisine: 'مصري', reviewed: true, hasContent: true } as unknown as LibraryIndexEntry);
const have = new Set(['chicken', 'rice', 'bread', 'tomato']);
const sel = new Set(['chicken', 'rice']);

describe('the first card is a complete plate when one exists', () => {
  it('puts the complete plate above a sandwich and a salad of the same meal and score', () => {
    const list = [e('sand-1', 'sandwich', ['chicken', 'bread']), e('salad-1', 'salad', ['tomato']), e('plate-1', 'main', ['chicken', 'rice']), e('dish-1', 'main', ['chicken'])];
    const out = zoneSort(list, have, sel, 'lunch').map((x) => x.id);
    expect(out[0]).toBe('plate-1'); // complete plate leads
    expect(out.indexOf('dish-1')).toBeLessThan(out.indexOf('sand-1')); // a plain dish beats a sandwich
    expect(out.indexOf('dish-1')).toBeLessThan(out.indexOf('salad-1'));
    expect(out).toHaveLength(4); // nothing is dropped, only ordered
  });
  it('with no complete plate, a cooked dish still leads the sandwich and the salad', () => {
    const list = [e('salad-2', 'salad', ['tomato']), e('dish-2', 'main', ['chicken']), e('sand-2', 'sandwich', ['chicken', 'bread'])];
    const out = zoneSort(list, have, sel, 'lunch').map((x) => x.id);
    expect(out[0]).toBe('dish-2');
  });
});
