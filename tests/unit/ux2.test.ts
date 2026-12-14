import { describe, expect, it } from 'vitest';
import { multiLibrary } from '../../functions/_lib/library';
import type { LibraryIndexEntry } from '../../src/contract/library';
import type { Context } from '../../src/lib/recipe-engine/validate';
import { addCustom, getCustom, removeCustom } from '../../src/ui/components/ux2/customStore';

const ctx = (keys: string[]): Context => ({
  selected: keys.map((key) => ({ key, role: 'main', nameAr: key })), pantryKeys: new Set(), servings: 2, quick: false, excluded: [],
});
// 2026-12-11 (Ibrahim via main, final): a dish is guarded by its hand-written list, not by a rule, so the fixtures that
// must be held back carry their list explicitly.
const e = (id: string, coreIds: string[], defIds?: string[]): LibraryIndexEntry => ({ id, name: id, coreIds, ...(defIds ? { defIds } : {}), reviewed: true, hasContent: true });

describe('multiLibrary (LIBRARY_MULTI)', () => {
  const idx = [
    { ...e('a', ['chicken']), name: 'فراخ مشوية' },
    { ...e('b', ['chicken', 'rice'], ['rice']), name: 'فراخ بالارز' },
    { ...e('c', ['chicken', 'yogurt']), name: 'شاورما فراخ' },
    { ...e('d', ['chicken', 'cream', 'cumin']), name: 'كاري دجاج' },
    { ...e('f', ['chicken', 'sujuk'], ['sujuk']), name: 'فراخ بالسجق' },
    { ...e('g', ['sujuk']), name: 'سجق مشوي' },
    { ...e('h', ['chicken', 'tomato', 'zz1', 'zz2', 'zz3']), name: 'طاجن' },
  ];
  it('returns every strong match, then near misses where only minor items are missing', () => {
    const m = multiLibrary(ctx(['chicken', 'rice']), idx, false);
    // 2026-12-14 (Ibrahim via main, point 9): g is one core id, so it stays a candidate even though it uses none of the
    // pick - a simple dish is never the whole answer, but it is no longer thrown out. a and b are still the strong pair.
    expect(m.strong.map((x) => x.id).sort()).toEqual(['a', 'b']);
    expect(m.near.map((x) => x.id).sort()).toEqual(['c', 'd', 'g']);
  });
  it('drops a dish the pick barely covers, however few items are missing', () => {
    // two of three core ingredients missing from a pick that touches only one: most of the dish is not here
    // 2026-12-11 (Ibrahim via main, final): with the rule gone, a dish is dropped when its own list says it cannot be made
    // without what this pick does not have - z's list names the two ids this fridge is missing.
    const thin = [...idx, { ...e('z', ['chicken', 'zz1', 'zz2'], ['zz1', 'zz2']), name: 'طاجن غريب' }];
    const all = [...multiLibrary(ctx(['chicken']), thin, false).strong, ...multiLibrary(ctx(['chicken']), thin, false).near].map((x) => x.id);
    expect(all).not.toContain('z');
  });
  it('never offers a dish missing its protein, its title item or its starch, nor one missing 3+', () => {
    const m = multiLibrary(ctx(['chicken']), idx, false);
    const all = [...m.strong, ...m.near].map((x) => x.id);
    expect(all).not.toContain('b'); // rice (starchy base) missing
    expect(all).not.toContain('f'); // sujuk (a protein, named in the title) missing
    expect(all).toContain('g'); // 2026-12-14 point 9: one core id, so it may enter without a pick (never the strong pair)
    expect(all).not.toContain('h'); // 4 missing
    expect(all).toEqual(expect.arrayContaining(['a', 'c', 'd']));
  });
});

describe('customStore', () => {
  it('adds, rejects duplicates and long names, removes', () => {
    const r = addCustom('  صنف غريب جدا ');
    expect(r.ok).toBe(true);
    expect(addCustom('صنف غريب جدا')).toEqual({ ok: false, reason: 'exists' });
    expect(addCustom('x'.repeat(41))).toEqual({ ok: false, reason: 'long' });
    expect(addCustom('  ')).toEqual({ ok: false, reason: 'empty' });
    if (r.ok) { removeCustom(r.ing.id); expect(getCustom().some((c) => c.id === r.ing.id)).toBe(false); }
  });
});

describe('typed ingredients are matched to the library first', () => {
  const cases: Array<[string, string]> = [['فراخ', 'chicken'], ['لحمة', 'beef'], ['لحمه', 'beef'], ['رز', 'rice'], ['ارز', 'rice'], ['أرز', 'rice'], ['إرز', 'rice'], ['زبادى', 'yogurt'], ['معكرونه', 'pasta'], ['  الارز ', 'rice']];
  for (const [typed, id] of cases) {
    it(`${typed} -> ${id}`, () => {
      const r = addCustom(typed);
      expect(r.ok).toBe(true);
      if (r.ok) { expect(r.known).toBe(true); expect(r.ing.id).not.toMatch(/^custom:/); removeCustom(r.ing.id); }
    });
  }
  it('a food word the catalog has no tile for stays custom; a typed product is known; gibberish is turned away (QA 3 item 2)', () => {
    expect(addCustom('زززقق')).toMatchObject({ ok: false, reason: 'unknown' });
    const r = addCustom('ارابياتا');
    expect(r.ok && r.known === false && r.ing.id.startsWith('custom:')).toBe(true);
    if (r.ok) removeCustom(r.ing.id);
    // 2026-12-11 (Ibrahim via main): «ذرة» is a product the library carries (custom:corn, أرز بالتونة والخضار), so typing it
    // now comes back known instead of as a dead custom name. src/contract/productAliases.ts.
    const p = addCustom('ذرة');
    expect(p.ok && p.known === true && p.ing.id === 'custom:corn').toBe(true);
    if (p.ok) removeCustom(p.ing.id);
  });
});

import { homeArrivalResets, homeReset, mealChangeReset, prefsReset } from '../../src/ui/components/ux2/journey';
describe('journey state rules', () => {
  it('home arrival is a full refresh, except the change-meal arrival and coming back from the results', () => {
    expect(homeArrivalResets(null)).toBe(true);
    expect(homeArrivalResets({})).toBe(true);
    expect(homeArrivalResets({ stage: 'board' })).toBe(false);
    // Ibrahim via main 2026-12-14: walking back from the results/stove to the kitchen keeps the picks and the meal
    // (the 11-Dec rule: the picks stay with the same meal, only a meal change clears them). Other arrivals still refresh.
    expect(homeArrivalResets({ stage: 'results' })).toBe(false);
    expect(homeArrivalResets({ stage: 'invent' })).toBe(true);
  });
  it('home reset clears picks, results and journey state', () => {
    const r = homeReset();
    expect(r.selection).toEqual([]); expect(r.lastSelection).toEqual([]); expect(r.results).toEqual([]); expect(r.shownNames).toEqual([]); expect(r.round).toBe(0);
  });
  it('the filter chips are off the moment the cook leaves the results (Ibrahim via main 2026-12-14)', () => {
    // a chip is a filter for the round it was pressed in, not a setting: leaving the results clears all three
    expect(prefsReset()).toEqual({ prefs: { healthy: false, quick: false, economy: false } });
    expect(homeReset().prefs).toEqual({ healthy: false, quick: false, economy: false });
  });
  it('a meal change drops the results but keeps the picks (no selection key)', () => {
    const r = mealChangeReset();
    expect(r.results).toEqual([]); expect(r.shownNames).toEqual([]);
    expect('selection' in r).toBe(false);
  });
});
