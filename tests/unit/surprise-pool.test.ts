import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { isEgyptianDish, isFamousEgyptian, surprisePick, surprisePickDetailed, surprisePool } from '@/ui/components/ux2/pickDish';

type E = { id: string; name: string; hasContent?: boolean; mealTypes?: string[]; cuisine?: string };
const idx = JSON.parse(readFileSync('public/library/index.json', 'utf8')) as E[];
const pick = (o: Partial<E> & { id: string; name: string }): E => ({ hasContent: true, ...o });
// deterministic PRNG so the distribution test is not flaky
const seeded = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };

describe('the surprise leans away from the famous Egyptian staples (owner via main 2026-12-04)', () => {
  it('the pool is not filtered by country: foreign dishes are in it', () => {
    const pool = surprisePool(idx, 'any', []);
    expect(pool.length).toBeGreaterThan(500);
    expect(pool.some((d) => !isEgyptianDish(d))).toBe(true);
    expect(pool.some((d) => isEgyptianDish(d) && !isFamousEgyptian(d))).toBe(true);
    expect(pool.some(isFamousEgyptian)).toBe(true);
  });
  it('over the real index the picks land near 60% foreign / 30% Egyptian-not-famous / 10% famous', () => {
    const pool = surprisePool(idx, 'any', []);
    const rand = seeded(7);
    const n = 2000;
    const c = { foreign: 0, egyptian: 0, famous: 0 };
    for (let i = 0; i < n; i++) {
      const d = surprisePick(pool, rand)!;
      if (!isEgyptianDish(d)) c.foreign++;
      else if (isFamousEgyptian(d)) c.famous++;
      else c.egyptian++;
    }
    expect(c.foreign / n).toBeGreaterThan(0.53);
    expect(c.foreign / n).toBeLessThan(0.67);
    expect(c.egyptian / n).toBeGreaterThan(0.23);
    expect(c.egyptian / n).toBeLessThan(0.37);
    expect(c.famous / n).toBeGreaterThan(0.04);
    expect(c.famous / n).toBeLessThan(0.16);
    // the point of the rule: the famous staples are never the majority
    expect(c.famous / n).toBeLessThan(0.5);
  });
  it('famous staples stay reachable: a pool of only famous dishes still returns one', () => {
    const pool = [pick({ id: 'a', name: 'كشري', cuisine: 'مصري' }), pick({ id: 'b', name: 'ملوخية', cuisine: 'مصري' })];
    expect(surprisePick(pool, seeded(3))!.id).toBeTruthy();
  });
  it('a group emptied by the filters drops out instead of starving the pick', () => {
    const pool = [pick({ id: 'x', name: 'باييا', cuisine: 'عالمي' })];
    expect(surprisePick(pool, seeded(1))!.id).toBe('x');
    expect(surprisePick([], seeded(1))).toBeUndefined();
  });
  it('meal fit and the recent list still apply', () => {
    const pool = surprisePool([pick({ id: 'a', name: 'كشري', cuisine: 'مصري', mealTypes: ['lunch'] }), pick({ id: 'b', name: 'سوشي', cuisine: 'عالمي', mealTypes: ['dinner'] })], 'lunch', []);
    expect(pool.map((d) => d.id)).toEqual(['a']);
    const p2 = surprisePool([pick({ id: 'a', name: 'كشري', cuisine: 'مصري' }), pick({ id: 'b', name: 'سوشي', cuisine: 'عالمي' })], 'any', ['كشري']);
    expect(p2.map((d) => d.id)).toEqual(['b']);
  });
});

describe('the surprise leans lunch (owner via main 2026-12-04)', () => {
  it('over the real index, most served dishes carry the lunch tag', () => {
    const pool = surprisePool(idx, 'any', []);
    const rand = seeded(11);
    const n = 10000;
    const meals = { lunch: 0, dinner: 0, breakfast: 0, snack: 0 };
    const cuisines = { foreign: 0, egyptian: 0, famous: 0 };
    const picked: { meal: string; cuisine: string }[] = [];
    for (let i = 0; i < n; i++) {
      const r = surprisePickDetailed(pool, rand)!;
      meals[r.meal]++;
      cuisines[r.cuisine]++;
      const tags = r.dish.mealTypes ?? ['lunch', 'dinner', 'breakfast', 'snack'];
      picked.push({ meal: r.meal, cuisine: r.cuisine, tags } as never);
      for (const m of ['lunch', 'dinner', 'breakfast', 'snack'] as const) if (tags.includes(m)) (r as never as Record<string, number>);
    }
    const share = (k: keyof typeof meals) => meals[k] / n;
    console.log('MEALS', JSON.stringify(Object.fromEntries(Object.entries(meals).map(([k, v]) => [k, +(v / n).toFixed(3)]))), 'CUISINES', JSON.stringify(Object.fromEntries(Object.entries(cuisines).map(([k, v]) => [k, +(v / n).toFixed(3)]))));
    expect(share('lunch')).toBeGreaterThan(0.5);
    expect(share('dinner')).toBeGreaterThan(0.1);
    expect(share('dinner')).toBeLessThan(0.32);
    expect(share('breakfast')).toBeGreaterThan(0.07);
    expect(share('breakfast')).toBeLessThan(0.26);
    expect(share('snack')).toBeGreaterThan(0.0);
    expect(share('snack')).toBeLessThan(0.12);
  }, 20000); // 10,000 draws over 640 dishes; the default 5s is not enough on a cold worker
  it('never starves: a pool with no lunch dish still serves, and a single dish still serves', () => {
    const noLunch = [pick({ id: 'a', name: 'توست بالجبنة', mealTypes: ['breakfast'] }), pick({ id: 'b', name: 'شوفان', mealTypes: ['breakfast'] })];
    expect(surprisePick(noLunch, seeded(3))).toBeTruthy();
    expect(surprisePick([pick({ id: 'c', name: 'كشري', cuisine: 'مصري' })], seeded(5))!.id).toBe('c');
  });
});
