import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildContext } from '../../src/lib/recipe-engine/validate';
import { expandPicks, haveSet, multiLibrary, thinLibrary, closestLibrary, zoneKeys } from '../../functions/_lib/library';
import type { LibraryIndexEntry } from '../../src/contract/library';

const index = JSON.parse(readFileSync('public/library/index.json', 'utf8')) as LibraryIndexEntry[];
const req = (names: string[], mealType: 'lunch' | 'dinner') => ({
  ingredients: names.map((name) => ({ name })), pantryIngredients: [], mealType, count: 3, servings: 4, preferences: { healthy: false, quick: false, economy: false }, excludedRecipeNames: [], recentRecipeNames: [],
}) as never;

const isBreakfastOnly = (e: LibraryIndexEntry) => {
  const m = e.mealTypes ?? [];
  return m.length > 0 && m.every((x) => x === 'breakfast' || x === 'snack');
};

describe('dinner is not a thin answer', () => {
  it('chicken alone at dinner offers at least three dishes, none of them breakfast-only', () => {
    const ctx = buildContext(req(['فراخ'], 'dinner'));
    const m = multiLibrary(ctx, index, false, 8, 6);
    const thin = thinLibrary(ctx, index, false, 3);
    const close = closestLibrary(ctx, index, false, 3);
    const served = [...new Set([...m.strong, ...m.near, ...thin, ...close].map((e) => e.id))];
    expect(served.length).toBeGreaterThanOrEqual(3);
    for (const id of served) {
      const e = index.find((x) => x.id === id)!;
      expect(isBreakfastOnly(e), `${e.id} ${e.name}`).toBe(false);
    }
  });

  it('rice alone at dinner never answers with a breakfast-only dish', () => {
    const ctx = buildContext(req(['رز'], 'dinner'));
    const m = multiLibrary(ctx, index, false, 8, 6);
    const thin = thinLibrary(ctx, index, false, 3);
    const close = closestLibrary(ctx, index, false, 3);
    for (const e of [...m.strong, ...m.near, ...thin, ...close]) {
      expect(isBreakfastOnly(e), `${e.id} ${e.name}`).toBe(false);
    }
  });

  it('minced beef with onion and tomato at dinner leads with the beef dish and keeps every beef dish above the rest', () => {
    const ctx = buildContext(req(['بصل', 'طماطم', 'لحمة مفرومة'], 'dinner'));
    const m = multiLibrary(ctx, index, false, 8, 6);
    const served = [...m.strong, ...m.near];
    expect(served.length).toBeGreaterThan(0);
    // the first answer must use the protein the cook picked
    const first = served[0]!;
    const usesBeef = (first.allIds ?? first.coreIds).includes('minced_beef');
    expect(usesBeef, `${first.id} ${first.name}`).toBe(true);
    // Owner 2026-12-05 (via main): a picked protein is a priority, not a requirement. A dish that ignores the beef is never
    // thrown out. 2026-12-14 (Ibrahim via main, point 9): that priority is a TIE-BREAK inside the zone key, not a block over
    // the whole list - a beef dish may sit below a dish that wins on an earlier key (a complete plate, a closer meal, a
    // better fit). Where those keys tie, the beef dish still comes first.
    const have = haveSet(ctx);
    // the engine ranks with the EXPANDED pick set (minced beef brings the beef family with it), so the key is built the same way
    const keys = zoneKeys(served, have, new Set(expandPicks(['minced_beef', 'onion', 'tomato'])), 'dinner');
    for (let i = 1; i < served.length; i++) {
      const a = served[i - 1]!, b = served[i]!;
      const ka = keys.get(a.id)!, kb = keys.get(b.id)!;
      if (ka.off !== kb.off || ka.s !== kb.s || ka.tier !== kb.tier) continue; // decided by an earlier key
      expect(kb.protein <= ka.protein, `beef dish ${b.id} ${b.name} sits below ${a.id} ${a.name} on a key it ties`).toBe(true);
    }
  });

  it('closest options keep a protein-anchored dish ahead of the salad that only matched the tomato', () => {
    const ctx = buildContext(req(['بصل', 'طماطم', 'لحمة مفرومة'], 'dinner'));
    const close = closestLibrary(ctx, index, false, 3);
    expect(close.length).toBeGreaterThan(0);
    expect((close[0]!.allIds ?? close[0]!.coreIds).includes('minced_beef'), close[0]!.name).toBe(true);
  });

  it('chicken with rice at dinner has dinner chicken-rice dishes to serve', () => {
    const ctx = buildContext(req(['فراخ', 'رز'], 'dinner'));
    const m = multiLibrary(ctx, index, false, 8, 6);
    const ids = [...m.strong, ...m.near].map((e) => e.id);
    expect(ids.filter((id) => id.startsWith('mt-')).length).toBeGreaterThan(0);
    expect(ids.length).toBeGreaterThanOrEqual(3);
  });
});
