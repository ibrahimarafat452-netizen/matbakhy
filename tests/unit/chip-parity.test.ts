import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { libraryIndexSchema, dishTagsSchema } from '../../src/contract/library';
import { haveSet, multiLibrary, servePage, settle, spreadReady, zoneSort } from '../../functions/_lib/library';
import { rankDishes } from '../../functions/_lib/scoring';
import { matchOnPhone } from '../../src/lib/library/localMatch';
import type { Context } from '../../src/lib/recipe-engine/validate';

/** Main 2026-12-05: the same fridge must answer the same way online and offline. The phone used to rescue an empty chip with
 *  a closest-list the server never serves (economy + seven picks: three dishes with no chicken, the picked protein). */
const idx = libraryIndexSchema.parse(JSON.parse(readFileSync('public/library/index.json', 'utf8')));
const tags = dishTagsSchema.parse(JSON.parse(readFileSync('public/library/tags.json', 'utf8')));
const by = new Map(tags.map((x) => [x.id, x]));
const list = idx.map((e) => { const g = by.get(e.id); return g ? { ...e, healthy: g.healthy, quick: g.quick, economy: g.economy, ...(g.essG ? { essG: g.essG } : {}), ...(g.nonEssG ? { nonEssG: g.nonEssG } : {}) } : e; }); // 2026-12-06: the fridge-aware economy needs the per-ingredient grams the generated tags carry

const ctx = (keys: string[]): Context => ({
  selected: keys.map((key) => ({ key, role: 'main', nameAr: key })),
  pantryKeys: new Set(), servings: 4, quick: false, excluded: [], mealType: 'lunch',
} as unknown as Context);

const NAMES: Record<string, string> = { chicken: 'فراخ', potato: 'بطاطس', tomato: 'طماطم', onion: 'بصل', carrot: 'جزر', zucchini: 'كوسة', pepper: 'فلفل', liver: 'كبدة' };
const SEVEN = ['chicken', 'potato', 'tomato', 'onion', 'carrot', 'zucchini', 'pepper'];
const CHIPS = ['healthy', 'quick', 'economy'] as const;

const phoneIds = (picks: string[], chip: string | null): string[] => {
  const req: any = { ingredients: picks.map((id) => ({ name: NAMES[id] ?? id, id })), pantryIngredients: [], mealType: 'lunch', servings: 4, preferences: chip ? { [chip]: true } : {}, excludedRecipeNames: [], count: 3 };
  const m = matchOnPhone(req, list as never);
  return [...m.strong, ...m.near].map((e) => e.id);
};
const serverIds = (picks: string[], chip: string | null): string[] => {
  // the server now asks for a pool wide enough to carry nine dishes and add six (Ibrahim 2026-12-08 via main), so the
  // stand-in asks for the same width: 8/6 was the old served-page cap, and comparing it with the wider phone pool is
  // comparing two different questions (measured 2026-12-11: chip=any, 15 vs 14 dishes, entirely different sets).
  // the server's own pipeline, in its order: a wide pool, then zones, one dish per pick, one stable sort, then the page
  // (Ibrahim 2026-12-08 via main). The old stand-in stopped at the pool, which is no longer what is served.
  const c = ctx(picks);
  const have = haveSet(c);
  const p = new Set(c.selected.filter((s) => s.role !== 'pantry').map((s) => s.key));
  const m = multiLibrary(c, list as never, true, 30, 30, (chip ? { [chip]: true } : undefined) as never);
  const g = rankDishes([...m.strong, ...m.near], have, p);
  const ordered = servePage(settle(spreadReady(zoneSort([...g.most, ...g.some, ...g.few], have, p), new Set(m.strong.map((e) => e.id)), p), have, p, c.mealType), c);
  return ordered.map((e) => e.id);
};

describe('phone matcher answers exactly like the server', () => {
  it('seven picks: no chip and every chip, same dish set on both sides', () => {
    for (const chip of [null, ...CHIPS]) {
      const phone = phoneIds(SEVEN, chip).slice().sort();
      const server = serverIds(SEVEN, chip).slice().sort();
      expect(phone, `chip=${chip ?? 'any'}`).toEqual(server);
    }
  });

  it('a chip never falls back to a closest-list the server would not serve', () => {
    // economy + the seven picks has dishes again since the protein became a priority (owner 2026-12-05), so the parity test
    // above is what holds it. The rescue list is what must never come back: with a chip on, an empty match stays empty.
    const empty = phoneIds(['trotters'], 'economy');
    expect(empty).toEqual(serverIds(['trotters'], 'economy'));
  });

  it('economy + a liver fridge: the two paths agree, and 125 g of liver a person is over the limit', () => {
    // main 2026-12-06: the economy tag is Ibrahim's grade rule again (no money). Liver is an expensive essential with a
    // 100 g limit per person, and the liver dishes carry 125 g, so a liver fridge serves none of them - the dish is over
    // the limit whether or not the cook owns the liver. What this test holds is that both paths say so and agree.
    const phone = phoneIds(['liver'], 'economy').slice().sort();
    const server = serverIds(['liver'], 'economy').slice().sort();
    expect(phone).toEqual(server);
    expect(phone).toEqual([]);
  });

  it('without a chip the phone still falls back to a closest list when nothing matches', () => {
    // nothing in the library uses a raw pick of «كوارع» as a full match: the no-chip path keeps its rescue list
    expect(phoneIds(['trotters'], null).length).toBeGreaterThan(0);
  });
});
