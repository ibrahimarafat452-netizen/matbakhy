/* «لحمة ضاني» is «لحمة» (Ibrahim 2026-12-12, via main).
 * Five dishes were built on lamb and a cook who picks «لحمة» was not reaching them. The id is beef in the dish files, the
 * index coreIds and the essentials, so one pick answers all five. Data only: no catalog entry was added and lamb keeps its
 * own id for the dishes whose name is built on it. */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildContext } from '../../src/lib/recipe-engine/validate';
import { haveSet, hiddenFor, missingIds, multiLibrary } from '../../functions/_lib/library';
import { resolveInput } from '../../src/lib/ingredients/taxonomy';
import type { LibraryIndexEntry } from '../../src/contract/library';
import type { GenerateRequest } from '../../src/lib/recipe-engine/schema';

const INDEX: LibraryIndexEntry[] = JSON.parse(readFileSync('public/library/index.json', 'utf8'));
const ESSENTIAL: Record<string, string[]> = JSON.parse(readFileSync('public/library/essential.json', 'utf8'));
const by = new Map(INDEX.map((e) => [e.id, e]));
const FIVE = ['ar-027', 'eg-551', 'eg-105', 'ar-020', 'ar-023'];
const req = (names: string[], meal = 'lunch'): GenerateRequest => ({
  ingredients: names.map((name) => ({ name })), pantryIngredients: [], mealType: meal, servings: 2,
  preferences: { healthy: false, quick: false }, excludedRecipeNames: [], count: 3,
} as GenerateRequest);
const have = (names: string[]) => haveSet(buildContext(req(names)));

describe('«لحمة» answers the five lamb dishes', () => {
  it('typing «لحمة» is the beef id', () => {
    const r = resolveInput('لحمة');
    expect(r.kind === 'catalog' ? r.ingredient.id : r.kind).toBe('beef');
  });
  it('every one of the five carries beef, in the index and in the essentials', () => {
    for (const id of FIVE) {
      const e = by.get(id)!;
      expect([id, e.coreIds.includes('beef')], id).toEqual([id, true]);
      expect([id, e.coreIds.includes('lamb')], id).toEqual([id, false]);
      expect([id, ESSENTIAL[id]?.includes('beef')], id).toEqual([id, true]);
    }
  });
  it('«لحمة» alone does not leave any of them missing its meat, and eg-551 (meat only) is served', () => {
    const h = have(['لحمة']);
    for (const id of FIVE) expect([id, missingIds(by.get(id)!, h).includes('beef')]).toEqual([id, false]);
    expect(hiddenFor(by.get('eg-551')!, h)).toBe(false);
    const m = multiLibrary(buildContext(req(['لحمة'])), INDEX, false, 50, 50);
    expect([...m.strong, ...m.near].map((e) => e.id)).toContain('eg-551');
  });
});
