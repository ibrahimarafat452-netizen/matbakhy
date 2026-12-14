import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { aiRecipeSchema } from '../../src/contract/schema';
import { servingsFor } from '../../src/ui/strings/ar';

// Ibrahim via main 2026-12-14 (point 11): the numerals a cook reads are Latin digits now - Arabic-Indic 5 is a closed
// circle that read as a zero (50 minutes showed as 0). Only the digit form changed here; every rule these
// cases measure - the words, the fractions, the counts - is unchanged.
const dir = 'public/library/dish';
const dishes = readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')));
const index: Array<{ id: string; dishType?: string; mealTypes?: string[]; reviewed?: boolean }> = JSON.parse(readFileSync('public/library/index.json', 'utf8'));
const PIECES = ['af-004', 'ar-006', 'ar-038', 'ar-039', 'eg-080', 'eg-081', 'eg-082', 'eg-083', 'eg-087', 'eg-093', 'eg-119', 'eg-120', 'eg-121', 'eg-576', 'wd-068'];
describe('item 9: pieces', () => {
  it('every by-the-piece dish carries pieces, equal to the count it had as servings', () => {
    for (const id of PIECES) { const d = dishes.find((x) => x.id === id).recipe; expect(d.pieces).toBe(d.servings); expect(aiRecipeSchema.safeParse(d).success).toBe(true); }
  });
  it('no other dish has the field', () => expect(dishes.filter((d) => d.recipe.pieces !== undefined).map((d) => d.id).sort()).toEqual([...PIECES].sort()));
  it('the screen says قطعة for them and فرد for the rest', () => {
    expect(servingsFor({ pieces: 31 }, 31)).toBe('31 قطعة');
    expect(servingsFor({ pieces: 10 }, 5)).toBe('5 قطع');
    expect(servingsFor({}, 4)).toBe('4 أفراد');
    expect(servingsFor({ pieces: 4 }, 2)).toBe('قطعتين');
  });
});
describe('item 4: desserts are search only', () => {
  const desserts = index.filter((e) => e.dishType === 'dessert');
  it('36 desserts, tagged حلويات, in no meal', () => {
    expect(desserts).toHaveLength(36);
    for (const e of desserts) expect(e.mealTypes).toEqual(['dessert']);
  });
  it('no dessert is in any breakfast, lunch, dinner or snack list', () => {
    for (const m of ['breakfast', 'lunch', 'dinner', 'snack']) expect(index.filter((e) => e.dishType === 'dessert' && (e.mealTypes ?? []).includes(m))).toEqual([]);
  });
});
describe('item 5: reviewed', () => {
  it('every dish is reviewed', () => {
    expect(index.filter((e) => e.reviewed !== true)).toEqual([]);
    expect(dishes.filter((d) => d.reviewed !== true).map((d) => d.id)).toEqual([]);
  });
});
