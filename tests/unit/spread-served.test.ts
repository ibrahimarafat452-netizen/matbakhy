import { describe, expect, it } from 'vitest';
import sides from '../../public/library/sides.json';
import index from '../../public/library/index.json';

/** Ibrahim via main 2026-12-03: a سفرة item that needs no cooking (pickles, tahini, bread, a cold salad) must not
 *  pretend to have steps; the data says so with servedAsIs, and the spread reads that flag. */
describe('spread servedAsIs data', () => {
  it('marks every side that needs no cooking as servedAsIs and every cooked one as not', () => {
    const byId = new Map(sides.sides.map((s) => [s.id, s]));
    for (const id of ['pickles', 'olives', 'tahini_salad', 'green_salad', 'tomato_cuke', 'white_cheese', 'yogurt_salad']) {
      expect(byId.get(id)?.servedAsIs, id).toBe(true);
    }
    for (const id of ['white_rice', 'boiled_eggs', 'coleslaw', 'lentil_soup']) {
      expect(byId.get(id)?.servedAsIs, id).toBe(false);
    }
  });

  it('marks the library dishes that are served as they are, and nothing that is cooked', () => {
    const entries = index as { id: string; name: string; servedAsIs?: boolean }[];
    const served = entries.filter((e) => e.servedAsIs).map((e) => e.id).sort();
    expect(served).toEqual(['ar-001', 'eg-092', 'eg-093', 'eg-099', 'eg-127', 'eg-129', 'wd-057']);
    // a cooked dish must never carry the flag
    for (const name of ['كشري', 'ملوخية', 'محشي كرنب', 'شكشوكة مصرية', 'بامية باللحمة']) {
      expect(entries.find((e) => e.name === name)?.servedAsIs ?? false, name).toBe(false);
    }
  });
});
