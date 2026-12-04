import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { isEgyptianDish, surprisePool } from '@/ui/components/ux2/pickDish';

type E = { id: string; name: string; hasContent?: boolean; mealTypes?: string[]; cuisine?: string };
const idx = JSON.parse(readFileSync('public/library/index.json', 'utf8')) as E[];
const pick = (o: Partial<E> & { id: string; name: string }): E => ({ hasContent: true, ...o });

describe('the surprise is always Egyptian food (main 2026-12-04)', () => {
  it('over the real index the pool holds only Egyptian-tagged dishes', () => {
    for (const meal of ['breakfast', 'lunch', 'dinner', 'snack', 'any']) {
      const pool = surprisePool(idx, meal, []);
      expect(pool.length).toBeGreaterThan(20);
      expect(pool.every(isEgyptianDish)).toBe(true);
    }
  });
  it('never offers the foreign dishes QA saw', () => {
    const names = new Set(surprisePool(idx, 'any', []).map((d) => d.name));
    for (const n of ['شوربة فريك جزائرية', 'بيلاو شرق أفريقي', 'دورو وات (دجاج إثيوبي)']) expect(names.has(n)).toBe(false);
  });
  it('a foreign dish is out even when it fits the meal', () => {
    const pool = surprisePool([pick({ id: 'a', name: 'كشري', cuisine: 'مصري', mealTypes: ['lunch'] }), pick({ id: 'b', name: 'باييا', cuisine: 'عالمي', mealTypes: ['lunch'] })], 'lunch', []);
    expect(pool.map((d) => d.id)).toEqual(['a']);
  });
  it('the recent list still applies inside the Egyptian pool', () => {
    const pool = surprisePool([pick({ id: 'a', name: 'كشري', cuisine: 'مصري' }), pick({ id: 'b', name: 'ملوخية', cuisine: 'egyptian' })], 'any', ['كشري']);
    expect(pool.map((d) => d.id)).toEqual(['b']);
  });
  it('an index with no cuisine tags keeps working (old data, tests)', () => {
    expect(surprisePool([pick({ id: 'a', name: 'x' })], 'any', []).map((d) => d.id)).toEqual(['a']);
  });
});
