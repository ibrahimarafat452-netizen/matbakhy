/* A named fish satisfies the fish group (Ibrahim 2026-12-12, via main).
 * The gap the QA measurement found: a dish defined by a group also asked for the group id literally. Picking بوري hid
 * «سمك مقلي» because its defining list says `fish`, so the dish's own rule («any one of the fish») was not what the
 * essentials were counted on. Now the defining id is covered by whichever member of the group the cook has, and a named
 * fish counts as fish (FISH_IDS). Tuna and shrimp stay their own fridge picks and count as fish as well.
 * Note on «خضار»: it stays as it is. Ibrahim ruled the generic vegetable entry out («سيبه عشان منبوظش نظام تصحيح الإملاء»),
 * so the typo-tolerant match that turns «خضار» into «خيار» is untouched.
 * Data: public/library/any-of.json -> scripts/apply-any-of.py -> index.json `anyOf`; src/contract/genericStandins.ts. */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildContext } from '../../src/lib/recipe-engine/validate';
import { haveSet, hiddenFor, missingIds } from '../../functions/_lib/library';
import { resolveInput } from '../../src/lib/ingredients/taxonomy';
import { FISH_IDS } from '../../src/contract/genericStandins';
import type { LibraryIndexEntry } from '../../src/contract/library';
import type { GenerateRequest } from '../../src/lib/recipe-engine/schema';

const INDEX: LibraryIndexEntry[] = JSON.parse(readFileSync('public/library/index.json', 'utf8'));
const GROUPS: Record<string, string[]> = JSON.parse(readFileSync('public/library/any-of.json', 'utf8'));
const by = new Map(INDEX.map((e) => [e.id, e]));
const req = (names: string[]): GenerateRequest => ({
  ingredients: names.map((name) => ({ name })), pantryIngredients: [], mealType: 'dinner', servings: 2,
  preferences: { healthy: false, quick: false }, excludedRecipeNames: [], count: 3,
} as GenerateRequest);
const have = (names: string[]) => haveSet(buildContext(req(names)));
const catalogId = (typed: string) => { const r = resolveInput(typed); return r.kind === 'catalog' ? r.ingredient.id : r.kind; };

describe('a named fish satisfies the fish group (بوري alone opens «سمك مقلي»)', () => {
  it('بوري alone: eg-051 shows with exactly one missing, and it is not the fish', () => {
    const h = have(['بصل', 'بوري']);
    const e = by.get('eg-051')!;
    expect(hiddenFor(e, h)).toBe(false);
    expect(missingIds(e, h)).toEqual(['flour']);
  });
  it('every named fish opens it: بلطي، رنجة، ماكريل، سلمون، سبيط، and tuna and shrimp count as fish too', () => {
    const e = by.get('eg-051')!;
    for (const fish of ['بلطي', 'رنجة', 'ماكريل', 'سلمون', 'سبيط', 'تونة', 'جمبري', 'سمك']) {
      const h = have(['بصل', fish]);
      expect([fish, hiddenFor(e, h)]).toEqual([fish, false]);
      expect([fish, missingIds(e, h)]).toEqual([fish, ['flour']]);
    }
  });
  it('tuna and shrimp stay their own fridge picks: they are not the generic «سمك» entry', () => {
    expect(catalogId('تونة')).toBe('tuna');
    expect(catalogId('جمبري')).toBe('shrimp');
    expect(catalogId('سمك')).toBe('fish');
    expect(FISH_IDS).toEqual(expect.arrayContaining(['fish', 'tuna', 'shrimp', 'mullet', 'renga']));
  });
  it('the generic pick still stands in for the named fish, and the group data is untouched', () => {
    expect(hiddenFor(by.get('eg-051')!, have(['بصل', 'سمك']))).toBe(false);
    expect(Object.values(GROUPS).filter((ids) => ids.includes('fish')).length).toBe(24);
  });
  it('«خضار» keeps resolving the way it did: the typo engine is not touched (Ibrahim, 12 Dec)', () => {
    expect(catalogId('خضار')).toBe('cucumber');
  });
});
