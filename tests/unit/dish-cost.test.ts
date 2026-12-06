import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { PRICES, SOAKED_OIL, dishCost, gramsOf } from '../../scripts/dish-cost.mjs';

/** Owner 2026-12-05 (Ibrahim, via main): «اقتصادي» comes from a cost model in the repo - a price table with its read date,
 *  real piece weights, soaked oil instead of the whole frying litre, and broth priced as broth. These tests hold the five
 *  reference dishes in a sane range and pin the three rules that used to make the numbers wrong. */
const load = (id: string) => JSON.parse(readFileSync(`public/library/dish/${id}.json`, 'utf8'));
const REF = { 'eg-064': 'كشري أصفر إسكنداني', 'eg-003': 'فول مدمس', 'eg-002': 'طعمية', 'eg-102': 'أرز بالشعرية', 'eg-018': 'مسقعة' };

describe('cost per portion', () => {
  it('the price table carries its read date and its sources', () => {
    // the table says when it was read; the date moves with every re-read, the property is that it carries one
    expect(PRICES.read_at).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(String((PRICES as unknown as Record<string, unknown>)._read).startsWith(PRICES.read_at)).toBe(true);
    expect(PRICES.sources.length).toBeGreaterThan(1);
    expect(PRICES.groups.length).toBe(64);
    for (const g of PRICES.groups) expect(typeof g.egp_per_kg).toBe('number');
  });

  it('the five reference dishes land in a sane range per portion', () => {
    const out: Record<string, number> = {};
    for (const id of Object.keys(REF)) { const c = dishCost(load(id)); out[id] = c.perPortion; expect(c.unpriced, id).toEqual([]); }
    for (const [id, egp] of Object.entries(out)) { expect(egp, id).toBeGreaterThan(2); expect(egp, id).toBeLessThan(60); }
    // a rice side is the cheapest thing on the list, and every dish costs something
    expect(out['eg-102']!).toBeLessThan(out['eg-018']!);
  });

  it('no library dish is priced with a main ingredient at zero: the vocabulary covers the real names', () => {
    const { readdirSync } = require('node:fs') as typeof import('node:fs');
    let lines = 0, unpriced = 0;
    for (const f of readdirSync('public/library/dish')) {
      if (!f.endsWith('.json')) continue;
      const c = dishCost(JSON.parse(readFileSync(`public/library/dish/${f}`, 'utf8')));
      lines += c.detail.length; unpriced += c.unpriced.length;
    }
    expect(lines).toBeGreaterThan(5000);
    expect(unpriced / lines).toBeLessThan(0.002); // was 12% before the keyword vocabulary (688 of 5802 lines)
  });

  it('a unit is not a weight: one head of lettuce is 400 g, one chicken 1.2 kg, a breast 200 g, a جلاش pack 400 g', () => {
    expect(gramsOf({ name: 'خس', quantity: 1, unit: 'piece' })).toBe(400);
    expect(gramsOf({ name: 'فرخة', quantity: 1, unit: 'piece' })).toBe(1200);
    expect(gramsOf({ name: 'صدر فرخة', quantity: 1, unit: 'piece' })).toBe(200);
    expect(gramsOf({ name: 'عبوة جلاش', quantity: 1, unit: 'piece' })).toBe(400);
    expect(gramsOf({ name: 'زيت', quantity: 1, unit: 'l' })).toBe(1000);
  });

  it('frying oil is billed at what the food soaks, never at the whole litre', () => {
    const dish = { recipe: { name: 'test', servings: 4, ingredients: [
      { name: 'زيت غزير للقلي', quantity: 1, unit: 'l' },
      { name: 'بطاطس', quantity: 1000, unit: 'g' },
    ] } };
    const c = dishCost(dish);
    const oil = c.detail.find((d: { name: string }) => d.name.includes('زيت'))!;
    expect(oil.billed).toBe(Math.round(1000 * SOAKED_OIL));
    expect(oil.egp).toBeLessThan(15);
  });

  it('a line with no quantity is priced at a declared default, never at zero', () => {
    const dish = { recipe: { name: 't', servings: 2, ingredients: [
      { name: 'رشة زعتر' }, { name: 'فنجان صغير شعرية' }, { name: 'فول مدشوش منقوع' },
    ] } };
    const c = dishCost(dish);
    expect(c.detail[0]!.grams).toBe(1);
    expect(c.detail[1]!.grams).toBe(60);
    expect(c.detail[2]!.grams).toBeGreaterThan(0);
    expect(c.total).toBeGreaterThan(0);
  });

  it('broth is priced as broth, not as the meat it came from', () => {
    const broth = dishCost({ recipe: { name: 't', servings: 4, ingredients: [{ name: 'شوربة', quantity: 1000, unit: 'g' }] } });
    const meat = dishCost({ recipe: { name: 't', servings: 4, ingredients: [{ name: 'لحمة بقري', quantity: 1000, unit: 'g' }] } });
    // broth has its own group (176 EGP/kg in the 2026-12-06 read) and beef has its own (450): the same 1000 g of broth
    // must cost less than the same 1000 g of beef, and it must not be priced as the meat it was made from
    expect(broth.perPortion).toBeLessThan(meat.perPortion);
    expect(broth.detail[0]!.group).toBe('مرق/شوربة');
  });
});
