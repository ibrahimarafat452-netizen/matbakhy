// Second-review library audit (2026-12-04): every dish the engine may serve must be reachable from its own
// defining picks - picking a serveable dish's non-pantry defIds must surface it (or a sameDish near-duplicate,
// since dedupe intentionally shows one sibling) in strong/near, and picking all its non-pantry coreIds must
// make it strong. Side records (kind 'side') and pickle-only records (mealTypes all 'pickles') are served
// through their own paths, never as dish results, so they are excluded here exactly as serveable() excludes
// them: hm-033, hm-034 (side), eg-572, eg-573, eg-574 (pickles). Six reviewed dishes have only pantry defIds
// (ar-005, gl-001 تبولة - parsley is assumed; eg-118 honey; lt-009 broth; wd-022 curry; eg-575 lemon) and can
// never be picked directly; they still surface when their other core ingredients are picked, so they are
// skipped for the def pick but still checked on the full-core pick where possible.
/* eslint-disable @typescript-eslint/no-explicit-any -- index entries and served dishes read as loose records, test file only */
import { describe, expect, it } from 'vitest';
import { isDessertDish } from '../../src/lib/library/dessertRule';
import { readFileSync } from 'node:fs';
import { multiLibrary, sameDish, haveSet, missingList } from '../../functions/_lib/library';
import { roleOf } from '../../src/lib/ingredients/taxonomy';

const index = JSON.parse(readFileSync('public/library/index.json', 'utf8'));
const ctx = (keys: string[]) =>
  ({ selected: keys.map((key) => ({ key, role: 'main', nameAr: key })), pantry: [], pantryKeys: [], mealType: 'any', excluded: [], servings: 4, invent: false }) as any;

const serveable = (e: any): boolean =>
  e.kind !== 'side' && !(e.mealTypes?.length && e.mealTypes.every((m: string) => m === 'pickles')) &&
  (e.hasContent === true || String(e.id).startsWith('live:'));

describe('library self-serve: every serveable dish is reachable from its own picks', () => {
  it('non-pantry defIds surface the dish or a same-dish sibling', () => {
    const misses: string[] = [];
    for (const d of index) {
      if (!serveable(d)) continue;
      // owner 2026-12-05: a dessert is a name-search dish only, so no meal route may surface it - out of scope here
      if (isDessertDish(d)) continue;
      // 2026-12-11 (Ibrahim via main, final): the defining list is hand-written again and it is the authority, so the sweep
      // picks every non-pantry id on it - including the ones the fridge screen does not offer, because the list says those
      // are what the dish cannot be made without.
      const defs = (d.defIds ?? []).filter((i: string) => roleOf(i) !== 'pantry');
      if (!defs.length) continue; // pantry-only defs: nothing to pick, by design
      const c = ctx(defs);
      const m = multiLibrary(c, index, true, 2000, 2000);
      const both = [...m.strong, ...m.near];
      // not surfacing is correct only when the dish would still miss 3+ even after its own defs are picked:
      // the shopping tier is cancelled (owner ruling 2026-12-04), so such a dish stays out by design.
      if (!both.some((x: any) => x.id === d.id || sameDish(x, d)) && missingList(d, haveSet(c)).length < 3) misses.push(`${d.id} ${d.name}`);
    }
    expect(misses).toEqual([]);
  }, 120000); // 2026-12-11 (main): with tomato and onion assumed, more dishes answer every probe, so this sweep needs longer
  it('all non-pantry coreIds make the dish strong', () => {
    // 2026-12-11 (main): a dish whose core carries a typed product (custom:…, a bought sauce) cannot be made strong by
    // picking that id - the cook reaches those by typing the product name. Those dishes are out of this sweep by design.
    const misses: string[] = [];
    for (const d of index) {
      if (!serveable(d)) continue;
      // owner 2026-12-05: desserts are a name-search dish only and are never served from a meal route
      if (isDessertDish(d)) continue;
      const all = (d.coreIds ?? []).filter((i: string) => roleOf(i) !== 'pantry' && !i.startsWith('custom:'));
      if (!all.length) continue;
      const m = multiLibrary(ctx(all), index, true, 2000, 2000);
      if (!m.strong.some((x: any) => x.id === d.id || sameDish(x, d))) misses.push(`${d.id} ${d.name}`);
    }
    expect(misses).toEqual([]);
  }, 120000);
});
