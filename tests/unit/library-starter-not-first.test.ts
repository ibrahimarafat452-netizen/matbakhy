import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { multiLibrary, closestLibrary, haveSet, missingLabels, missingList } from '../../functions/_lib/library';
import type { Context } from '../../src/lib/recipe-engine/validate';
import type { LibraryIndexEntry } from '../../src/contract/library';

/** R10 (auditor 2026-12-04): سيفيتشي came back as the first suggestion for سمك. A cold starter (salad/dip) never
 *  leads a pick that contains a protein; it stays in the list, below the cooked dishes. Real index, real cases. */
const index = JSON.parse(readFileSync('public/library/index.json', 'utf8')) as LibraryIndexEntry[];
const ctx = (keys: string[], mealType = 'dinner'): Context => ({
  selected: keys.map((key) => ({ key, role: 'main', nameAr: key })),
  pantry: [], pantryKeys: [], mealType, excluded: [], servings: 4, invent: false,
} as unknown as Context);
const top = (keys: string[], meal = 'dinner', n = 3) => {
  const r = multiLibrary(ctx(keys, meal), index, false);
  return [...r.strong, ...r.near].slice(0, n);
};

describe('a starter never leads a protein pick', () => {
  for (const meal of ['lunch', 'dinner']) {
    it(`سمك at ${meal} does not lead with سيفيتشي`, () => {
      const r = top(['fish'], meal);
      expect(r.length).toBeGreaterThan(0);
      expect(r[0]!.name).not.toContain('سيفيتشي');
    });
    it(`جمبري at ${meal} does not lead with a salad`, () => {
      const r = top(['shrimp'], meal);
      if (r.length) expect(['salad', 'dip']).not.toContain(r[0]!.dishType);
    });
  }

  it('closestLibrary agrees: سمك at dinner leads with a cooked fish dish', () => {
    const r = closestLibrary(ctx(['fish']), index, false, 3);
    expect(r.length).toBeGreaterThan(0);
    expect(r[0]!.name).not.toContain('سيفيتشي');
  });

  it('a salad of vegetables is still served as a salad: nothing is demoted without a protein', () => {
    const r = top(['tomato', 'cucumber', 'lettuce'], 'lunch');
    expect(r.length).toBeGreaterThan(0);
    expect(r.some((e) => e.dishType === 'salad')).toBe(true);
    expect(r.some((e) => e.id === 'hm-032' || e.id === 'hm-033')).toBe(true);
  });

  it('the starter is still offered, just not first', () => {
    const r = multiLibrary(ctx(['fish']), index, false);
    const all = [...r.strong, ...r.near].map((e) => e.name);
    expect(all.join(' ')).toContain('سيفيتشي');
  });
});

describe('lettuce and cucumber stand in for each other', () => {
  const ids = (keys: string[]) => top(keys, 'lunch', 10).map((e) => e.id);
  it('a cucumber-only or lettuce-only fridge does not surface fatoush, and the Greek salad comes back needing its cheese', () => {
    // 2026-12-11 (Ibrahim via main): tomato is assumed in every kitchen now, so the Greek salad (tomato + cucumber + white
    // cheese) is no longer blocked by the missing tomato - it is served as a 1-missing card that names the cheese, which is
    // the rule working. Fatoush is still out: its bread is defining and missing.
    for (const k of [['lettuce'], ['cucumber']]) {
      const list = ids(k);
      expect(list).not.toContain('ar-004');
      expect(list).not.toContain('gl-002');
      const greek = multiLibrary(ctx(k), index, false, 500, 500);
      const served = [...greek.strong, ...greek.near].find((e) => e.id === 'wd-076');
      if (served) expect(missingLabels(served, haveSet(ctx(k)))).toContain('جبنة بيضاء');
    }
  });
  // 2026-12-06 (main): a starter must not lead a list, and icon rank no longer puts one there. hm-032 is
  // «سلطة طماطم وخيار بالزبادي», a salad; tb-032 «محشي طماطم بالرز» is the dish that leads now.
  it('tomato + cucumber leads with a ready dish, and a starter never leads a protein pick', () => {
    // 2026-12-11 (Ibrahim via main): the single-score design ranks by score alone (meal fit minus 0/10/20), so a dish the
    // cook can make now leads a pick that has no protein in it - جواكامولي بالطماطم, core = tomato, is ready and leads.
    // محشي طماطم بالرز left the pool: it is missing its rice, which is defining by rule. What still must hold is R10 below.
    // 2026-12-11 (main, final): with the hand-written defining list back and the score as the second sort key, the ready
    // dish that
    // leads a protein-free pick is wd-076 - also ready, also built on the pick, and not a starter.
    // What this case still guards is unchanged: the first card is a dish the cook can cook now, never a salad or a dip.
    const first = top(['tomato', 'cucumber'], 'lunch', 1)[0]!;
    // 2026-12-11 (main, any-of groups): the leader is now tb-116 «طاجن خضار», because a vegetable tray opens on any one
    // vegetable and cucumber is one of them. The property this case guards is unchanged and is what is asserted: the first
    // card is a dish the cook can cook now (nothing missing), never a salad or a dip.
    expect(missingList(first, haveSet(ctx(['tomato', 'cucumber'], 'lunch')))).toEqual([]);
    expect(['salad', 'dip']).not.toContain(first.dishType);
  });
});
