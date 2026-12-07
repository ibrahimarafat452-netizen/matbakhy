import { describe, expect, it } from 'vitest';
import { groupIngredients, groupOf } from '../../src/ui/components/ux2/ingredientGroups';

const items = [{ name: 'بصل' }, { name: 'ملح' }, { name: 'فرخة (أو أوراك)' }, { name: 'جبنة رومي' }];
const pan = ['salt', 'oil', 'water'];

describe('the stove sheet groups its ingredients (Ibrahim via main 2026-12-07, 8:43pm)', () => {
  it('nothing picked in the fridge: one plain list, no «ناقص» group', () => {
    const g = groupIngredients(items, [], pan);
    expect(g).toHaveLength(1);
    expect(g[0]!.key).toBe('all');
    expect(g[0]!.items.map((x) => x.name)).toEqual(['بصل', 'ملح', 'فرخة (أو أوراك)', 'جبنة رومي']);
  });

  it('two groups only: موجود (fridge + the 39 staples) and ناقص (the rest)', () => {
    const g = groupIngredients(items, ['onion', 'chicken'], pan);
    expect(g.map((x) => x.key)).toEqual(['have', 'miss']);
    expect(g[0]!.items.map((x) => x.name)).toEqual(['بصل', 'ملح', 'فرخة (أو أوراك)']);
    expect(g[1]!.items.map((x) => x.name)).toEqual(['جبنة رومي']);
  });

  it('a staple counts as موجود without being ticked; onion is bought, so it is ناقص unless picked', () => {
    expect(groupOf('ملح', new Set(['chicken']), new Set(pan))).toBe('have');
    expect(groupOf('بصل', new Set(['chicken']), new Set(pan))).toBe('miss');
    expect(groupOf('بصل', new Set(['onion']), new Set(pan))).toBe('have');
    expect(groupOf('فرخة (أو أوراك)', new Set(['chicken']), new Set(pan))).toBe('have');
  });

  it('a group with nothing in it is not shown at all', () => {
    const g = groupIngredients([{ name: 'ملح' }, { name: 'بصل' }], ['onion'], pan);
    expect(g.map((x) => x.key)).toEqual(['have']);
    expect(g[0]!.items.map((x) => x.name)).toEqual(['ملح', 'بصل']);
  });
});
