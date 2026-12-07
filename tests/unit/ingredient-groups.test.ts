import { describe, expect, it } from 'vitest';
import { groupIngredients, groupOf } from '../../src/ui/components/ux2/ingredientGroups';

const items = [{ name: 'بصل' }, { name: 'ملح' }, { name: 'فرخة (أو أوراك)' }, { name: 'جبنة رومي' }];
const pan = ['salt', 'oil', 'water'];

describe('the dish sheet groups its ingredients (Ibrahim via main 2026-12-07)', () => {
  it('nothing picked in the fridge: one plain list, no «ناقص» group', () => {
    const g = groupIngredients(items, [], pan);
    expect(g).toHaveLength(1);
    expect(g[0]!.key).toBe('all');
    expect(g[0]!.items.map((x) => x.name)).toEqual(['بصل', 'ملح', 'فرخة (أو أوراك)', 'جبنة رومي']);
  });

  it('a fridge choice splits it into موجود / من أساسيات المطبخ / ناقص, in that order', () => {
    const g = groupIngredients(items, ['onion', 'chicken'], pan);
    expect(g.map((x) => x.key)).toEqual(['have', 'pantry', 'miss']);
    expect(g[0]!.items.map((x) => x.name)).toEqual(['بصل', 'فرخة (أو أوراك)']);
    expect(g[1]!.items.map((x) => x.name)).toEqual(['ملح']);
    expect(g[2]!.items.map((x) => x.name)).toEqual(['جبنة رومي']);
  });

  it('onion is a bought ingredient, not a staple: with nothing picked it is missing', () => {
    expect(groupOf('بصل', new Set(['chicken']), new Set(pan))).toBe('miss');
    expect(groupOf('ملح', new Set(['chicken']), new Set(pan))).toBe('pantry');
    expect(groupOf('فرخة (أو أوراك)', new Set(['chicken']), new Set(pan))).toBe('have');
  });

  it('a group with nothing in it is not shown at all', () => {
    const g = groupIngredients([{ name: 'ملح' }], ['onion'], pan);
    expect(g.map((x) => x.key)).toEqual(['pantry']);
  });
});
