// Second-review library audit (2026-12-04): every dish the engine may serve must be reachable from its own
// defining picks - picking a serveable dish's non-pantry defIds must surface it (or a sameDish near-duplicate,
// since dedupe intentionally shows one sibling) in strong/near, and picking all its non-pantry coreIds must
// make it strong. Side records (kind 'side') and pickle-only records (mealTypes all 'pickles') are served
// through their own paths, never as dish results, so they are excluded here exactly as serveable() excludes
// them: hm-033, hm-034 (side), eg-572, eg-573, eg-574 (pickles). Six reviewed dishes have only pantry defIds
// (ar-005, gl-001 تبولة - parsley is assumed; eg-118 honey; lt-009 broth; wd-022 curry; eg-575 lemon) and can
// 2026-12-12 (Ibrahim via main): the empty-defIds list is EIGHT dishes again - eg-071, eg-575, eg-614, tb-034, tb-116,
// wd-022 (the free-vegetable six) plus hm-034 and eg-570, which became kind 'side' and are served through their own path.
// serveable() below excludes sides, so those two never enter the sweep. Measured on 93f8344: nine index entries have no
// defIds - these eight plus eg-085, which is a dessert and never enters the sweep either.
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
      // 2026-12-11: a dish defined by a group (public/library/any-of.json) is reached by picking ONE of the group, so the
      // sweep picks its first group id as well as its defining ids.
      const defs = [...(d.defIds ?? []).filter((i: string) => roleOf(i) !== 'pantry'), ...((d.anyOf ?? []).slice(0, 1) as string[])];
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
  // 2026-12-11: a dish whose core carries a typed product (custom:…, a bought sauce or a prepared item) cannot be made
  // strong by picking ids the fridge screen offers - the cook reaches it by TYPING the product name, and the free-text
  // product map (تيرياكي، كيمتشي، جوجوتشانج، دبس ليمون…) is still pending on the parent's queue. These ten are the exact
  // gap, listed rather than skipped, so the test fails if a new one appears and also if one of them becomes reachable
  // (then it comes off this list).
  // 2026-12-11, later the same day: wd-042 (gochujang) and wd-043 (kimchi) left this list when bought sauces became advisory
  // notes, and wd-054 (pesto) left it when the sauce derivation made basil + walnuts + garlic enough. The rest still need a
  // typed product that nothing derives.
  const TYPED_ONLY = new Set(['ar-021', 'ar-023', 'lt-009', 'wd-041', 'wd-047', 'wd-061', 'wd-062']);
  it('all non-pantry coreIds make the dish strong (except the ten that need a typed product)', () => {
    const misses: string[] = [];
    const nowReachable: string[] = [];
    for (const d of index) {
      if (!serveable(d)) continue;
      // owner 2026-12-05: desserts are a name-search dish only and are never served from a meal route
      if (isDessertDish(d)) continue;
      const typed = (d.coreIds ?? []).some((i: string) => i.startsWith('custom:'));
      const all = (d.coreIds ?? []).filter((i: string) => roleOf(i) !== 'pantry' && !i.startsWith('custom:'));
      if (!all.length) continue;
      const m = multiLibrary(ctx(all), index, true, 2000, 2000);
      const strong = m.strong.some((x: any) => x.id === d.id || sameDish(x, d));
      if (typed) { if (!strong) { if (!TYPED_ONLY.has(d.id)) misses.push(`${d.id} ${d.name} (new typed-product dish)`); } else if (TYPED_ONLY.has(d.id)) nowReachable.push(d.id); continue; }
      if (!strong) misses.push(`${d.id} ${d.name}`);
    }
    expect(misses).toEqual([]);
    expect(nowReachable, 'remove these from TYPED_ONLY: they are reachable now').toEqual([]);
  }, 120000);
});
