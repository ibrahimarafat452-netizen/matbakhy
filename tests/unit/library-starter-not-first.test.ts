import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { multiLibrary, closestLibrary } from '../../functions/_lib/library';
import type { Context } from '../../src/lib/recipe-engine/validate';
import type { LibraryIndexEntry } from '../../src/contract/library';

/** R10 (auditor 2026-12-04): سيفيتشي came back as the first suggestion for سمك. A cold starter (salad/dip) never
 *  leads a pick that contains a protein; it stays in the list, below the cooked dishes. Real index, real cases. */
const index = JSON.parse(readFileSync('public/library/index.json', 'utf8')) as LibraryIndexEntry[];
const ctx = (keys: string[], mealType = 'dinner'): Context => ({
  selected: keys.map((key) => ({ key, role: 'main', nameAr: key })),
  pantry: [], pantryKeys: [], mealType, excluded: [], servings: 4, invent: false,
} as unknown as Context);
const top = (keys: string[], meal = 'dinner', n = 3) => {
  const r = multiLibrary(ctx(keys, meal), index, false);
  return [...r.strong, ...r.near].slice(0, n);
};

describe('a starter never leads a protein pick', () => {
  for (const meal of ['lunch', 'dinner']) {
    it(`سمك at ${meal} does not lead with سيفيتشي`, () => {
      const r = top(['fish'], meal);
      expect(r.length).toBeGreaterThan(0);
      expect(r[0]!.name).not.toContain('سيفيتشي');
    });
    it(`جمبري at ${meal} does not lead with a salad`, () => {
      const r = top(['shrimp'], meal);
      if (r.length) expect(['salad', 'dip']).not.toContain(r[0]!.dishType);
    });
  }

  it('closestLibrary agrees: سمك at dinner leads with a cooked fish dish', () => {
    const r = closestLibrary(ctx(['fish']), index, false, 3);
    expect(r.length).toBeGreaterThan(0);
    expect(r[0]!.name).not.toContain('سيفيتشي');
  });

  it('a salad of vegetables is still served as a salad: nothing is demoted without a protein', () => {
    const r = top(['tomato', 'cucumber', 'lettuce'], 'lunch');
    expect(r.length).toBeGreaterThan(0);
    expect(r.some((e) => e.dishType === 'salad')).toBe(true);
    expect(r.some((e) => e.id === 'hm-032' || e.id === 'hm-033')).toBe(true);
  });

  it('the starter is still offered, just not first', () => {
    const r = multiLibrary(ctx(['fish']), index, false);
    const all = [...r.strong, ...r.near].map((e) => e.name);
    expect(all.join(' ')).toContain('سيفيتشي');
  });
});

describe('lettuce and cucumber stand in for each other', () => {
  const ids = (keys: string[]) => top(keys, 'lunch', 10).map((e) => e.id);
  it('a cucumber-only or lettuce-only fridge does not surface fatoush or the Greek salad (their bread / cheese is defining)', () => {
    for (const k of [['lettuce'], ['cucumber']]) expect(ids(k).filter((i) => ['ar-004', 'gl-002', 'wd-076'].includes(i))).toEqual([]);
  });
  it('tomato + cucumber keeps hm-032 first', () => {
    expect(ids(['tomato', 'cucumber'])[0]).toBe('hm-032');
  });
});
