import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { sidesFor, spreadFor, type SidesData } from '@/lib/sides';
// Ibrahim 2026-12-04 14:09: the spread sides are not one fixed set; they vary by day and dish and fit the main dish type.
const data = JSON.parse(readFileSync('public/library/sides.json', 'utf8')) as SidesData;
const have = new Set(data.sides.flatMap((s) => s.needs));
const names = (xs: { side: { id: string } }[]) => xs.map((x) => x.side.id).join(',');
describe('spread sides vary', () => {
  it('stable for one seed', () => {
    expect(names(sidesFor(data, { dishType: 'stew' }, have, 3, 5))).toBe(names(sidesFor(data, { dishType: 'stew' }, have, 3, 5)));
  });
  it('every family with 4+ candidates shows at least 3 different sets over two weeks, never an empty or duplicate set', () => {
    for (const [type, ids] of Object.entries(data.pairings.byDishType)) {
      if (ids.length < 4) continue;
      const sets = new Set<string>();
      for (let seed = 0; seed < 14; seed++) {
        const r = sidesFor(data, { dishType: type }, have, 3, seed);
        expect(r.length, type).toBe(3);
        expect(new Set(r.map((x) => x.side.id)).size, type).toBe(3);
        sets.add(names(r));
      }
      expect(sets.size, type).toBeGreaterThanOrEqual(3);
    }
  });
  it('dinner salad and breakfast sides rotate', () => {
    const din = new Set<string>(), brk = new Set<string>();
    for (let seed = 0; seed < 14; seed++) {
      din.add(spreadFor(data, { id: 'x', dishType: 'stew' }, 'dinner', have, [], seed).find((p) => p.role === 'side')!.side.id);
      brk.add(names(spreadFor(data, { id: 'x', name: 'فول', dishType: 'legumes' }, 'breakfast', have, [], seed).filter((p) => p.role === 'side')));
    }
    expect(din.size).toBeGreaterThanOrEqual(3);
    expect(brk.size).toBeGreaterThanOrEqual(3);
  });
  it('a rice dish is never offered white rice, a stew is', () => {
    expect(data.pairings.byDishType.rice).not.toContain('white_rice');
    expect(data.pairings.byDishType.stew).toContain('white_rice');
  });
});
