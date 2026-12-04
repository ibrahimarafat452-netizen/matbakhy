import { describe, expect, it } from 'vitest';
import { fuzzyMatchCatalog, matchCatalog, resolveInput, searchCatalog } from '../../src/lib/ingredients/taxonomy';

describe('fuzzyMatchCatalog (typo tolerance, owner 2026-12-02)', () => {
  it('keeps exact matches exact', () => {
    expect(fuzzyMatchCatalog('بطاطس')?.id).toBe('potato');
    expect(matchCatalog('فراخ')?.id).toBe('chicken');
  });
  it('fixes a missing letter', () => {
    expect(fuzzyMatchCatalog('خخخخخخ')?.id).toBeUndefined(); // sanity: junk no match
    expect(fuzzyMatchCatalog('بطاط')?.id).toBe('potato'); // missing س
    expect(fuzzyMatchCatalog('فرخ')?.id).toBe('chicken'); // missing ا
  });
  it('fixes an extra letter', () => {
    expect(fuzzyMatchCatalog('بطاطسس')?.id).toBe('potato');
    expect(fuzzyMatchCatalog('فراخخ')?.id).toBe('chicken');
  });
  it('fixes a swapped letter', () => {
    expect(fuzzyMatchCatalog('بطاسط')?.id).toBe('potato');
  });
  it('rejects ambiguous or distant input', () => {
    expect(fuzzyMatchCatalog('سمك مشوي بالكامل')).toBeUndefined();
    expect(fuzzyMatchCatalog('اب')).toBeUndefined(); // too short
    expect(fuzzyMatchCatalog('xyzzz')).toBeUndefined();
  });
  it('free add resolves typos to the catalog entry', () => {
    const r = resolveInput('طماط');
    expect(r.kind).toBe('catalog');
    if (r.kind === 'catalog') expect(r.ingredient.id).toBe('tomato');
  });
  it('search falls back to the nearest ingredient only when substring fails', () => {
    expect(searchCatalog('بطاط').map((i) => i.id)).toEqual(['potato']);
    // substring still wins when it hits
    expect(searchCatalog('بطا').map((i) => i.id)).toContain('potato');
    // pantry stays out of search even via fuzzy
    expect(searchCatalog('ملحح')).toEqual([]);
  });
});

import { buildContext } from '../../src/lib/recipe-engine/validate';
describe('server context never fuzzy-matches names', () => {
  it('keeps caviar and quinoa custom instead of lemon/fino', () => {
    const ctx = buildContext({ ingredients: [{ name: 'كافيار' }, { name: 'كينوا' }], pantryIngredients: [], mealType: 'dinner', servings: 2, preferences: { healthy: false, quick: false }, excludedRecipeNames: [], count: 1 } as never);
    expect(ctx.selected.map((s) => s.key).every((k) => k.startsWith('custom:'))).toBe(true);
  });
});
