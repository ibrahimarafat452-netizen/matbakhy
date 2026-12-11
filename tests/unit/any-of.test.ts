/* The «any one of» group (Ibrahim 2026-12-11, via main).
 * A vegetable tray, a vegetable soup, a vegetable curry and «بيتزا خضار» have no single base vegetable: any ONE vegetable
 * makes them. Before this, the five empty-core dishes served with no vegetables at all, and «بيتزا خضار» (essentials:
 * flour + mozzarella) came back as a pizza with no vegetables on it.
 * The data is public/library/any-of.json -> scripts/apply-any-of.py -> the dish file and index.json as `anyOf`.
 * Ibrahim's rule for the five: «طبق خضار عام: مفيش أساس، يظهر بلي معاه» - it appears with what is with it. */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildContext } from '../../src/lib/recipe-engine/validate';
import { anyOfOf, haveSet, hiddenFor, missingIds, missingLabels, multiLibrary } from '../../functions/_lib/library';
import { libraryIndexSchema, type LibraryIndexEntry } from '../../src/contract/library';
import { getById } from '../../src/lib/ingredients/taxonomy';
import type { GenerateRequest } from '../../src/lib/recipe-engine/schema';

const INDEX: LibraryIndexEntry[] = JSON.parse(readFileSync('public/library/index.json', 'utf8'));
const GROUPS: Record<string, string[]> = JSON.parse(readFileSync('public/library/any-of.json', 'utf8'));
const by = new Map(INDEX.map((e) => [e.id, e]));
const req = (names: string[]): GenerateRequest => ({
  ingredients: names.map((name) => ({ name })), pantryIngredients: [], mealType: 'dinner', servings: 2,
  preferences: { healthy: false, quick: false }, excludedRecipeNames: [], count: 3,
} as GenerateRequest);
const served = (names: string[]) => { const c = buildContext(req(names)); const m = multiLibrary(c, INDEX, false, 50, 50); return { c, ids: [...m.strong, ...m.near].map((e) => e.id) }; };
const have = (ids: string[]) => haveSet(buildContext(req(ids.map((id) => getById(id)?.nameAr ?? id))));

describe('any-of group: the data', () => {
  it('every group id is a real catalog id and every dish exists in the index', () => {
    for (const [did, ids] of Object.entries(GROUPS)) {
      expect(ids.length, did).toBeGreaterThan(1);
      for (const id of ids) expect(getById(id), `${did}:${id}`).toBeTruthy();
      const e = by.get(did);
      expect(e, did).toBeTruthy();
      expect(e!.anyOf, did).toEqual(ids);
      // the group lives in the index (the engine reads it) and in public/library/any-of.json (the authoring source that
      // scripts/library-consolidate.py reads back), never in the dish file: the dish-file schema stays as it is.
    }
  });
  it('the index schema keeps anyOf, so the phone does not lose the group on load', () => {
    const parsed = libraryIndexSchema.parse(INDEX);
    for (const did of Object.keys(GROUPS)) expect(parsed.find((e) => e.id === did)!.anyOf, did).toEqual(GROUPS[did]);
  });
  it('no group dish is a dessert and every group dish is serveable', () => {
    for (const did of Object.keys(GROUPS)) { const e = by.get(did)!; expect(e.hasContent, did).toBe(true); expect(e.dishType, did).not.toBe('dessert'); }
  });
});

describe('any-of group: one vegetable makes the dish, no vegetable hides it', () => {
  it('«بيتزا خضار» needs vegetables: flour + mozzarella alone no longer serves it', () => {
    const pizza = by.get('wd-061')!;
    expect(anyOfOf(pizza).length).toBe(16);
    expect(hiddenFor(pizza, have(['flour', 'mozzarella']))).toBe(true); // was served before: essentials were flour + mozzarella only
    expect(served(['دقيق', 'موزاريلا']).ids).not.toContain('wd-061');
    expect(hiddenFor(pizza, have(['flour', 'mozzarella', 'pepper']))).toBe(false);
    expect(served(['دقيق', 'موزاريلا', 'فلفل أخضر']).ids).toContain('wd-061');
  });
  it('«بيتزا مشروم» keeps its own base: mushroom is enough, no other vegetable needed', () => {
    const p = by.get('wd-062')!;
    expect(anyOfOf(p)).toEqual([]);
    expect(hiddenFor(p, have(['flour', 'mozzarella', 'mushroom']))).toBe(false);
    expect(served(['دقيق', 'موزاريلا', 'مشروم']).ids).toContain('wd-062');
  });
  it('one vegetable covers the vegetable part of a vegetable tray', () => {
    // eg-071 شوربة خضار: core potato, carrot, zucchini, green_beans. Any one of the group stands in for the rest.
    const soup = by.get('eg-071')!;
    expect(missingIds(soup, have(['potato']))).toEqual([]);
    expect(missingIds(soup, have(['potato', 'carrot']))).toEqual([]);
    expect(hiddenFor(soup, have(['chicken']))).toBe(true); // nothing from the group: hidden, the dish is vegetables
    const r = served(['بطاطس']);
    expect(r.ids).toContain('eg-071');
  });
  it('a vegetable the dish does not name still makes it: pepper serves «شوربة خضار»', () => {
    // eg-071 names potato, carrot, zucchini, green_beans; pepper is not among them but it is in the group
    const soup = by.get('eg-071')!;
    expect(missingIds(soup, have(['pepper']))).toEqual([]);
    expect(served(['فلفل أخضر']).ids).toContain('eg-071');
  });
  it('an unsatisfied group is ONE missing item, labelled «خضار (أي نوع)», never sixteen', () => {
    const pizza = by.get('wd-061')!;
    const missing = missingIds(pizza, have(['flour', 'mozzarella']));
    expect(missing).toEqual(['custom:pizza_dough', 'any-of']);
    expect(missingLabels(pizza, have(['flour', 'mozzarella']))).toContain('خضار (أي نوع)');
  });
});
