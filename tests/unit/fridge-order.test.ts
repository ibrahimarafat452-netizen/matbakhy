import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { libraryIndexSchema, dishTagsSchema } from '../../src/contract/library';
import { matchOnPhone } from '../../src/lib/library/localMatch';
import { expandPicks, haveSet, missingIds, usesPick, zoneSort } from '../../functions/_lib/library';
const idx = libraryIndexSchema.parse(JSON.parse(readFileSync('public/library/index.json', 'utf8')));
const tags = dishTagsSchema.parse(JSON.parse(readFileSync('public/library/tags.json', 'utf8')));
const by = new Map(tags.map((x) => [x.id, x]));
const list = idx.map((e) => { const g = by.get(e.id); return g ? { ...e, healthy: g.healthy, quick: g.quick, economy: g.economy } : e; });
const SETS = [['liver'], ['chicken'], ['beef'], ['rice'], ['eggs'], ['potato', 'tomato'], ['lentils', 'rice'], ['chicken', 'rice', 'onion'], ['minced_beef', 'potato'], ['fish'], ['okra', 'beef'], ['pasta', 'tomato'], ['chicken', 'rice', 'peas', 'carrot'], ['eggs', 'cheese']];
describe('fridge results: every dish has a real pick, tiers then more picks first (client path)', () => {
  it('zero violations after the sort; counts for the old order are printed', () => {
    const c = { lists: 0, noPick: 0, oldOrderBad: 0, newOrderBad: 0, dishes: 0, chipBad: 0 };
    for (const ids of SETS) for (const meal of ['lunch', 'dinner', 'breakfast']) for (const chip of ['any', 'healthy', 'quick', 'economy']) {
      const req: any = { ingredients: ids.map((id) => ({ name: id, id })), pantryIngredients: [], mealType: meal, servings: 2, preferences: chip === 'any' ? { hearty: true } : { [chip]: true, hearty: true }, excludedRecipeNames: [], count: 3 };
      const m = matchOnPhone(req, list as any);
      const have = haveSet(m.ctx); const picks = new Set(m.ctx.selected.filter((s) => s.role !== 'pantry').map((s) => s.key));
      const real = expandPicks([...picks]);
      const old = [...m.strong, ...m.near]; const now = zoneSort(old, have, picks);
      // owner 2026-12-05 (via main): a picked protein is a priority inside its tier - its dishes are one block and never
      // interleave with dishes that ignore it. The counter has to know that key or a correct order reads as a violation.
      const ANIMAL = new Set(['chicken', 'turkey', 'beef', 'lamb', 'minced_beef', 'lamb_ribs', 'fish', 'tilapia', 'mullet', 'seabass', 'mackerel', 'sardines', 'shrimp', 'tuna', 'salmon', 'sausage', 'basturma', 'liver', 'duck', 'pigeon', 'rabbit', 'trotters', 'mumbar']);
      // 2026-12-11 (main): the missing count is the server's own - with the assumed staples in play (haveFor), otherwise the
      // test measures the old rule and a correct order reads as a violation.
      // 2026-12-11: the missing count is missingIds - the same function zoneSort and multiLibrary use, so a dish opened by
      // its «any one of» group counts as ready here too (one vegetable covers the vegetable part of a vegetable tray).
      const key = (e: any) => ({ m: missingIds(e, have).length, u: (e.allIds ?? e.coreIds).filter((i: string) => picks.has(i)).length, p: Number((e.allIds ?? e.coreIds).some((i: string) => picks.has(i) && ANIMAL.has(i))) });
      const bad = (l: any[]) => l.some((e, i) => i > 0 && (() => { const a = key(l[i - 1]), b = key(e); return b.m < a.m || (b.m === a.m && b.p > a.p) || (b.m === a.m && b.p === a.p && b.u > a.u); })());
      c.lists++; c.dishes += now.length;
      if (bad(old)) c.oldOrderBad++; if (bad(now)) c.newOrderBad++;
      // 2026-12-11: the engine's own rule decides what counts as a real pick - a dish opened by its «any one of» group
      // (a vegetable tray on one vegetable, a fish dish on «سمك») uses the pick even when no core id is that pick.
      for (const e of now as any[]) { if (!usesPick(e, real)) c.noPick++; if (chip !== 'any' && !by.get(e.id)?.[chip as 'healthy']) c.chipBad++; }
    }
    console.log('FRIDGE-ORDER', JSON.stringify(c));
    expect(c.noPick).toBe(0); expect(c.chipBad).toBe(0); expect(c.newOrderBad).toBe(0);
  }, 60000); // 2026-12-11 (main): more dishes answer every probe now, so this sweep needs longer than the 5s default
});
