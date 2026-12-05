import { describe, expect, it } from 'vitest';
import { readyFirst, stoveOrder } from '../../src/ui/lib/stoveOrder';
import type { Recipe } from '../../src/contract';

const dish = (id: string, name: string, matchStatus: Recipe['matchStatus'], opt = 0): Recipe =>
  ({ id, name, matchStatus, optionalAdditions: Array.from({ length: opt }, (_, i) => `x${i}`) } as unknown as Recipe);

// the live answer for dinner ملوخية+سجق+بامية on 2026-12-05: the server spreads one dish per pick, and سجق is third
const SERVER = [
  dish('eg-020', 'بامية بالصلصة', 'unknown'),
  dish('eg-112', 'جاكود نوبي', 'unknown'),
  dish('eg-030', 'سجق بالصلصة', 'needs_small_addition', 1),
  dish('eg-111', 'ويكة نوبية', 'unknown'),
  dish('hm-042', 'ملوخية بالثوم والكزبرة', 'unknown'),
  dish('tb-117', 'بامية بالزيت والكزبرة', 'unknown'),
];

describe('the stove keeps the server order on the first page (main 2026-12-05)', () => {
  it('does not let a ready dish of another pick push a pick dish to page two', () => {
    const page1 = stoveOrder(SERVER, 0, SERVER.length).slice(0, 3).map((r) => r.id);
    expect(page1).toEqual(['eg-020', 'eg-112', 'eg-030']);
  });
  it('keeps the whole first answer in the order the server sent it', () => {
    expect(stoveOrder(SERVER, 0, SERVER.length).map((r) => r.id)).toEqual(SERVER.map((r) => r.id));
  });
  it('still orders a later «غيّرهم» batch ready-first', () => {
    const batch = [dish('a', 'أ', 'needs_small_addition', 2), dish('b', 'ب', 'fully_matched'), dish('c', 'ج', 'needs_small_addition', 1)];
    expect(readyFirst(batch).map((r) => r.id)).toEqual(['b', 'c', 'a']);
    expect(stoveOrder([...SERVER, ...batch], 0, SERVER.length).map((r) => r.id)).toEqual([...SERVER.map((r) => r.id), 'b', 'c', 'a']);
  });
  it('never moves a dish the cook has already seen', () => {
    const more = [dish('d', 'د', 'needs_small_addition', 1), dish('e', 'ه', 'fully_matched')];
    const all = [...SERVER, ...more];
    expect(stoveOrder(all, 6, 6).map((r) => r.id).slice(0, 6)).toEqual(SERVER.map((r) => r.id));
    expect(stoveOrder(all, 6, 6).map((r) => r.id).slice(6)).toEqual(['e', 'd']);
  });
});
