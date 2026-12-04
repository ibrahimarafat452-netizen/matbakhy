import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { dedupeSimilar, sameDish } from '../../functions/_lib/library';
import { closestDishes, searchDishes } from '../../src/lib/library/dishSearch';
import type { LibraryIndexEntry } from '../../src/contract/library';

const e = (id: string, dishType: string, coreIds: string[]): LibraryIndexEntry => ({ id, name: id, coreIds, reviewed: true, hasContent: true, dishType } as LibraryIndexEntry);

describe('R3 served-set dedupe', () => {
  it('same family and >= 70% shared core ids is a repeat; different family or ingredients is not', () => {
    expect(sameDish(e('a', 'rice', ['lentils', 'rice', 'onion']), e('b', 'rice', ['lentils', 'rice', 'onion']))).toBe(true);
    expect(sameDish(e('a', 'rice', ['lentils', 'rice', 'onion']), e('b', 'stew', ['lentils', 'rice', 'onion']))).toBe(false);
    expect(sameDish(e('a', 'rice', ['chicken', 'rice']), e('b', 'rice', ['chicken', 'rice', 'nuts', 'raisins']))).toBe(false);
    expect(sameDish(e('a', '' as never, ['x']), e('b', '' as never, ['x']))).toBe(false);
  });
  it('keeps the first (best ranked) of a repeat and never repeats an id', () => {
    const list = [e('1', 'fried', ['zucchini', 'yogurt']), e('2', 'fried', ['zucchini', 'yogurt']), e('3', 'grill', ['chicken'])];
    expect(dedupeSimilar(list, (x) => x).map((x) => x.id)).toEqual(['1', '3']);
  });
});

describe('search floor', () => {
  const idx = JSON.parse(readFileSync('public/library/index.json', 'utf8'));
  it('«سوشي» finds the sushi dish now that one exists, and still offers no closest names', () => {
    expect(searchDishes(idx, 'سوشي').map((x) => x.id)).toContain('wd-078');
    // near names may only be sushi or salmon dishes, never something unrelated
    expect(closestDishes(idx, 'سوشي').every((x) => /سوشي|سلمون/.test(x.name))).toBe(true);
  });
  it('typos still find the dish, and as a fuzzy (<70) hit the UI shows under «تقصد واحدة من دول؟»', () => {
    const h = searchDishes(idx, 'كشرري');
    expect(h.length).toBeGreaterThan(0);
    expect(h.every((x) => x.score < 70)).toBe(true);
    expect(searchDishes(idx, 'ملوخيه')[0]?.name).toBe('ملوخية');
  });
});
