import { it } from 'vitest';
import type { Recipe } from '../../src/contract';
import { roundFor } from '../../src/ui/lib/rotation';
import { nameKey } from '../../src/ui/lib/stovePages';
const dish = (i: number): Recipe => ({ id: `d${i}`, name: `طبق ${i}`, mealType: 'lunch', matchStatus: 'fully_matched', optionalAdditions: [] } as unknown as Recipe);
it('12 days on a 15-dish fridge', () => {
  for (const n of [15, 9, 28, 43, 51]) {
    const list = Array.from({ length: n }, (_, i) => dish(i + 1));
    const tops = Array.from({ length: 12 }, (_, d) => roundFor(list, 1000 + d).slice(0, 3).map(nameKey));
    const uniq = new Set(tops.map((t) => [...t].sort().join('|')));
    console.log(`served=${n} tail=${n - 3} distinct-page1-in-12-days=${uniq.size}`);
  }
});
