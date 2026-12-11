import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { haveFor, hiddenFor, missingList, multiLibrary } from '../../functions/_lib/library';
import type { Context } from '../../src/lib/recipe-engine/validate';
import type { LibraryIndexEntry } from '../../src/contract/library';

/** Ibrahim 11 Dec 2026 (via main): tomato and onion are «مفروغ منهم» - a dish that lists them is not missing them, except a
 *  dish whose own name is built on them. Real index, real cases. */
const index = JSON.parse(readFileSync('public/library/index.json', 'utf8')) as LibraryIndexEntry[];
const byId = new Map(index.map((e) => [e.id, e]));
const ctx = (keys: string[], mealType = 'lunch'): Context => ({
  selected: keys.map((key) => ({ key, role: 'main', nameAr: key })), pantry: [], pantryKeys: [], mealType, excluded: [], servings: 2, invent: false,
} as unknown as Context);
const have = (keys: string[]): Set<string> => new Set([...keys, 'salt', 'oil', 'garlic', 'cumin', 'water', 'onion_powder']);

describe('tomato and onion are assumed, except where the dish is built on them', () => {
  // gl-015 joined them 2026-12-11: its name is now «سلطة طماطم بالليمون» (Ibrahim), so its tomato is the dish
  const BUILT_ON_TOMATO = ['hm-032', 'hm-039', 'mt-112', 'tb-013', 'tb-032', 'eg-613', 'gl-015'];
  const BUILT_ON_ONION = ['wd-040'];

  it('the dishes whose name is built on tomato or onion still require it', () => {
    for (const id of [...BUILT_ON_TOMATO, ...BUILT_ON_ONION]) {
      const e = byId.get(id)!;
      const ingredient = BUILT_ON_ONION.includes(id) ? 'onion' : 'tomato';
      expect(e.coreIds, id).toContain(ingredient);
      // with everything else but that ingredient, the dish is still hidden - the name says it cannot be made
      const withoutIt = have(e.coreIds.filter((i) => i !== ingredient));
      expect(haveFor(e, withoutIt).has(ingredient), id).toBe(false);
      expect(hiddenFor(e, withoutIt), id).toBe(true);
    }
  });

  it('every other dish is not missing its tomato or onion', () => {
    let checked = 0;
    for (const e of index) {
      if (!e.coreIds.includes('tomato') && !e.coreIds.includes('onion')) continue;
      if ([...BUILT_ON_TOMATO, ...BUILT_ON_ONION].includes(e.id)) continue;
      const h = haveFor(e, have(e.coreIds.filter((i) => i !== 'tomato' && i !== 'onion')));
      const missing = missingList(e, h).map((m) => m.id);
      expect(missing, e.id).not.toContain('tomato');
      expect(missing, e.id).not.toContain('onion');
      checked++;
    }
    expect(checked).toBeGreaterThan(100);
  });

  it('a rice-only fridge does not make محشي طماطم بالرز: its tomato is the dish, not a staple', () => {
    const e = byId.get('tb-032')!;
    const h = have(['rice']);
    expect(missingList(e, h).map((m) => m.id)).toEqual(['tomato']);
    expect(hiddenFor(e, h)).toBe(true);
  });

  it('picking tomato alone is still a real pick and returns dishes', () => {
    const r = multiLibrary(ctx(['tomato']), index, false);
    expect([...r.strong, ...r.near].length).toBeGreaterThan(0);
  });
});

