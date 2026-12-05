import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
// @ts-expect-error plain .mjs script
import { whyNotEconomy, needsMissingExpensive, tierOf } from '../../scripts/economy-tiers.mjs';

const T = { 'لحمة مفرومة': 'P', 'سمك فيليه': 'F', 'لوز': 'X', 'زبدة': 'E', 'أرز': 'O' } as Record<string, string>;
const dish = (servings: number, ings: Array<Record<string, unknown>>) => ({ recipe: { servings, ingredients: ings } });

describe('economy by ingredient tiers (no prices)', () => {
  it('a dish with a nut line is out, at any amount', () => {
    expect(whyNotEconomy(dish(4, [{ name: 'أرز', quantity: 1, unit: 'cup' }, { name: 'لوز', quantity: 1, unit: 'tbsp' }]), T)).toMatch(/لوز/);
  });
  it('butter and ghee never matter', () => {
    expect(whyNotEconomy(dish(4, [{ name: 'زبدة', quantity: 500, unit: 'g' }, { name: 'أرز', quantity: 1, unit: 'cup' }]), T)).toBeNull();
  });
  it('protein: 400 g for 4 is 100 g each and stays in; 500 g for 4 is out', () => {
    expect(whyNotEconomy(dish(4, [{ name: 'لحمة مفرومة', quantity: 400, unit: 'g' }]), T)).toBeNull();
    expect(whyNotEconomy(dish(4, [{ name: 'لحمة مفرومة', quantity: 500, unit: 'g' }]), T)).toMatch(/125/);
  });
  it('fish has its own 120 g cap', () => {
    expect(whyNotEconomy(dish(2, [{ name: 'سمك فيليه', quantity: 240, unit: 'g' }]), T)).toBeNull();
    expect(whyNotEconomy(dish(2, [{ name: 'سمك فيليه', quantity: 300, unit: 'g' }]), T)).toMatch(/سمك/);
  });
  it('an optional expensive line does not drop the dish', () => {
    expect(whyNotEconomy(dish(4, [{ name: 'أرز', quantity: 1, unit: 'cup' }, { name: 'لوز', quantity: 1, unit: 'tbsp', optional: true }]), T)).toBeNull();
  });
  it('fridge: a dish needing an expensive ingredient the user lacks drops out; one they have stays', () => {
    const d = dish(4, [{ name: 'لوز', quantity: 1, unit: 'tbsp' }]);
    expect(needsMissingExpensive(d, () => false, T)).toBe(true);
    expect(needsMissingExpensive(d, (n: string) => n === 'لوز', T)).toBe(false);
  });
  it('every ingredient name the library uses has a tier decided (the file lists it)', () => {
    const tiers = JSON.parse(readFileSync('scripts/ingredient-tiers.json', 'utf8')).tiers as Record<string, string>;
    const dir = 'public/library/dish';
    const names = new Set<string>();
    for (const f of readdirSync(dir)) for (const i of JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')).recipe.ingredients) names.add(i.name);
    const unlisted = [...names].filter((n) => !(n in tiers));
    expect(unlisted).toEqual([]);
    expect(tierOf('اسم مش موجود')).toBe('O');
  });
});
