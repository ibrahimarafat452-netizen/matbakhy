import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
const dir = 'public/library/dish';
const dishes = readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')));
const line = (id: string, name: string) => dishes.find((d) => d.id === id).recipe.ingredients.filter((i: { name: string }) => i.name === name);
describe('item 8: one ingredient, one line', () => {
  it('no dish lists the same ingredient name twice', () => {
    const bad = dishes.filter((d) => { const n = d.recipe.ingredients.map((i: { name: string }) => i.name); return new Set(n).size !== n.length; }).map((d) => d.id);
    expect(bad).toEqual([]);
  });
  it('the merged lines add up exactly', () => {
    expect(line('ar-017', 'زيت زيتون')[0]).toMatchObject({ quantity: 10, unit: 'tbsp' }); // 2 tbsp + 1/2 cup (8 tbsp)
    expect(line('wd-039', 'سكر')[0]).toMatchObject({ quantity: 5, unit: 'tbsp' }); // 1 + 4
    expect(line('wd-039', 'لبن')[0]).toMatchObject({ quantity: 2, unit: 'cup' }); // 1.5 + 0.5
    expect(line('wd-049', 'خل أرز')[0]).toMatchObject({ quantity: 26, unit: 'tsp' }); // 1/2 cup (24 tsp) + 2 tsp
    expect(line('wd-049', 'سكر')[0]).toMatchObject({ quantity: 18, unit: 'tsp' }); // 1/3 cup (16 tsp) + 2 tsp
  });
});
