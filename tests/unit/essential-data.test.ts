import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { DERIVED_BASES } from '../../src/contract/derivations';
import { CATALOG } from '../../src/lib/ingredients/taxonomy';
import type { LibraryIndexEntry } from '../../src/contract/library';

/** Ibrahim 2026-12-11 (via main): the essentials are data, reviewed dish by dish. public/library/essential.json is the
 *  source of truth (id -> essential ingredient ids) and public/library/index.json carries it verbatim. Applying a new
 *  reviewed list is a data swap: drop the file in, run this test, and the engine follows - no scoring-code change. */
/* CHEESE AS AN ESSENTIAL - the test Ibrahim set (2026-12-11, via main), written here so nobody "fixes" a dish later:
 * the cheese stays essential when the dish's SUBSTANCE is the cheese - either the cheese is what you eat (كيساديا بالجبنة,
 * جبنة قريش بالطماطم, جبنة قديمة بالطماطم) or the dish would not be itself without it (عيش بالجبنة في الفرن, فطيرة بالجبنة
 * والزيتون, مكرونة بالجبنة البيضاء والنعناع, كرات بطاطس بالجبنة الرومي). It goes when another named food is
 * the substance and the dish still reads as a real dish on its own: بطاطس بالجبنة، بيض بالطماطم والجبنة، أومليت بالجبنة،
 * صينية باذنجان بالجبنة، شوربة بروكلي بالشيدر، طاجن سبانخ بالجبنة، فراخ بالبطاطس والجبنة، عيش بالبيض والجبنة.
 * The deliberate asymmetry: ساندوتش بسطرمة بالجبنة الرومي (eg-534) keeps the cheese OUT, while فطار بسطرمة وجبنة رومي
 * (gl-025) keeps it IN - a ساندوتش بسطرمة is a dish in its own right, while that breakfast is a plate where both are named
 * as the substance. Same ingredients, two verdicts, both intended.
 * Mozzarella is not essential in pizza or lasagne: the dough is what the dish is (بيتزا = flour + topping).
 * Cheddar is essential in NO dish (Ibrahim, 2026-12-11): ماك آند تشيز stands on pasta + milk and ناتشوز بالجبنة on the
 * nachos, so the two dishes appear normally without it. Cheddar stays a real catalog ingredient and stays typeable. */
const ESSENTIAL = JSON.parse(readFileSync('public/library/essential.json', 'utf8')) as Record<string, string[]>;
const INDEX = JSON.parse(readFileSync('public/library/index.json', 'utf8')) as LibraryIndexEntry[];
const byId = new Map(INDEX.map((e) => [e.id, e]));

describe('the essentials are one data file, and the index carries it verbatim', () => {
  it('every dish in the reviewed list has the same essential ids in the index', () => {
    const bad: string[] = [];
    for (const [id, list] of Object.entries(ESSENTIAL)) {
      const e = byId.get(id);
      if (!e) { bad.push(`${id}: in the list, not in the index`); continue; }
      if (JSON.stringify(e.defIds ?? []) !== JSON.stringify(list)) bad.push(`${id}: index ${JSON.stringify(e.defIds ?? [])} vs list ${JSON.stringify(list)}`);
    }
    expect(bad.slice(0, 5)).toEqual([]);
    expect(bad.length).toBe(0);
  });

  it('the reviewed list covers the library, and only the eight side-and-free dishes are empty', () => {
    expect(Object.keys(ESSENTIAL).length).toBeGreaterThan(600);
    const empty = Object.entries(ESSENTIAL).filter(([, v]) => v.length === 0).map(([k]) => k).sort();
    // 2026-12-12 (Ibrahim via main): eight dishes have no essential - the six free-vegetable dishes, plus hm-034 and eg-570,
    // which became kind 'side' and are served through their own path instead of being matched as dishes.
    expect(empty).toEqual(['eg-071', 'eg-570', 'eg-575', 'eg-614', 'hm-034', 'tb-034', 'tb-116', 'wd-022']);
  });

  it('no essential is a pantry item (main 2026-12-11: a pantry item is assumed present, never an essential)', () => {
    const PANTRY = new Set(CATALOG.filter((i) => i.role === 'pantry').map((i) => i.id));
    const bad: string[] = [];
    for (const [id, list] of Object.entries(ESSENTIAL)) for (const i of list) if (PANTRY.has(i)) bad.push(`${id}: ${i}`);
    expect(bad).toEqual([]);
  });

  it('an essential is a core id of the dish, or a base of a sauce the dish carries', () => {
    // Ibrahim 2026-12-11 (via main): a home-made sauce is derived from its bases (public/library/sauce-bases.json), so a
    // dish whose core lists the sauce can have one of that sauce base ingredients as its essential.
    const BASES = DERIVED_BASES as Record<string, readonly string[]>;
    const bad: string[] = [];
    for (const [id, list] of Object.entries(ESSENTIAL)) {
      const e = byId.get(id);
      if (!e) continue;
      const bases = e.coreIds.flatMap((c) => BASES[c] ?? []);
      for (const i of list) if (!e.coreIds.includes(i) && !bases.includes(i)) bad.push(`${id}: ${i} is not in coreIds`);
    }
    expect(bad.slice(0, 8)).toEqual([]);
    expect(bad.length).toBe(0);
  });
});
