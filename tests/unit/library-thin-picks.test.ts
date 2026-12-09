import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { closestLibrary, matchLibrary, multiLibrary, thinLibrary } from '../../functions/_lib/library';
import type { Context } from '../../src/lib/recipe-engine/validate';
import type { LibraryIndexEntry } from '../../src/contract/library';

/** Ibrahim's rule: a protein on its own must return dishes. These run against the REAL library index, because the
 *  cases QA hit (shrimp at dinner, minced beef alone, tuna alone, rice+milk, labneh alone) come from the real data. */
const index = JSON.parse(readFileSync('public/library/index.json', 'utf8')) as LibraryIndexEntry[];

const ctx = (keys: string[], mealType = 'dinner'): Context => ({
  selected: keys.map((key) => ({ key, role: 'main', nameAr: key })),
  pantry: [], pantryKeys: [], mealType, excluded: [], servings: 4, invent: false,
} as unknown as Context);

/** What the server ends up serving: a strong match, else the closest dishes, else the thin-pick suggestions. */
const served = (keys: string[], mealType = 'dinner'): LibraryIndexEntry[] => {
  const c = ctx(keys, mealType);
  const strong = matchLibrary(c, index, false);
  if (strong) return [strong];
  const closest = closestLibrary(c, index, false, 3);
  if (closest.length) return closest;
  return thinLibrary(c, index, false, 3);
};

describe('a thin pick still gets dishes', () => {
  // main 2026-12-08 (Ibrahim, via main): «لبنة لوحدها» used to be answered with dishes that have nothing to do with the
  // pick (فول, سلطة جزر). At this layer the closest/thin suggestions now return nothing for it, which is the point of the
  // case: the pure helpers never invent a dish that ignores the pick. (The handler's own five-card floor does serve two
  // لبنة dishes - measured on staging e98cf7d, 200 with two - so the screen is not empty for لبنة; the empty answer is
  // pinned in tests/integration/library.test.ts with a pick that has no dish at all.)
  const cases: Array<[string, string[], 'dishes' | 'nothing']> = [
    ['لحمة مفرومة لوحدها', ['minced_beef'], 'dishes'],
    ['تونة لوحدها', ['tuna'], 'dishes'],
    ['رز ولبن', ['rice', 'milk'], 'dishes'],
    ['جمبري لوحده', ['shrimp'], 'dishes'],
    ['لبنة لوحدها', ['labneh'], 'nothing'],
  ];
  for (const [label, keys, want] of cases) {
    it(want === 'nothing' ? `${label}: the suggestions never pad with a dish that ignores the pick` : `${label} returns dishes at dinner`, () => {
      const r = served(keys);
      if (want === 'nothing') {
        expect(r.length, `${label} must not be answered with a dish that ignores the pick`).toBe(0);
        return;
      }
      expect(r.length, `${label} came back empty`).toBeGreaterThan(0);
    });
    it(`${label} never returns a dish that ignores the pick`, () => {
      for (const e of served(keys)) {
        expect(e.coreIds.some((id) => keys.includes(id)), `${e.id} (${e.name}) ignores ${keys.join('+')}`).toBe(true);
      }
    });
  }
  it('shrimp at dinner is served even though no shrimp dish is tagged dinner', () => {
    // REPLAY NOTE: was toBe(0); the 597 library has a dinner-tagged shrimp dish
    expect(served(['shrimp']).length).toBeGreaterThan(0);
  });
  it('chicken + rice at dinner gives more than one dish', () => {
    // the live path is the multi-dish answer (the single-match helper above returns one strong dish by design)
    const r = multiLibrary(ctx(['chicken', 'rice']), index, false);
    expect(r.strong.length + r.near.length).toBeGreaterThan(1);
  });
  it('dinner chicken alone returns 4+ dishes, each really a dinner dish (QA 2026-12-03)', () => {
    const r = multiLibrary(ctx(['chicken']), index, false);
    const out = [...r.strong, ...r.near];
    expect(out.length).toBeGreaterThanOrEqual(4);
    for (const e of out) expect(e.mealTypes, `${e.name} is not tagged dinner`).toContain('dinner');
  });
  it('never answers dinner with a sweet, even when the sweet uses the pick', () => {
    const SWEET = /كحك|بسبوسة|بقلاوة|أم علي|ام علي|غريبة|كنافة|مهلبية|حلوى|كيك|بسكويت|مربى|كراميل/;
    for (const keys of [['rice', 'milk'], ['rice'], ['flour', 'milk'], ['shrimp'], ['labneh']]) {
      for (const e of served(keys)) expect(SWEET.test(e.name), `${e.name} is a sweet served as dinner`).toBe(false);
    }
  });
  it('puts a dish of the requested meal ahead of a widened one', () => {
    const r = served(['rice', 'milk']);
    expect((r[0]?.mealTypes ?? []).includes('dinner')).toBe(true);
  });
  it('a full pick still prefers the strong match', () => {
    const c = ctx(['minced_beef', 'eggs', 'tomato', 'onion', 'parsley']);
    expect(matchLibrary(c, index, false)).toBeTruthy();
  });
});
