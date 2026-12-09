import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { libraryIndexSchema, dishTagsSchema } from '../../src/contract/library';
import { multiLibrary } from '../../functions/_lib/library';
import { matchOnPhone } from '../../src/lib/library/localMatch';
import { healthVerdict } from '../../src/lib/library/healthVerdict';
import type { Context } from '../../src/lib/recipe-engine/validate';

/** main 2026-12-08 (Ibrahim): «صحي» is a chip like «سريعة» and «اقتصادية», off by default. On, it hides «مش صحي» and keeps
 *  «بشروط» with its word. The server and the phone must judge it the way the screen does - by the reviewed classification,
 *  not by the old tag number (264 of the 388 «بشروط» dishes are tagged healthy:false). */
const idx = libraryIndexSchema.parse(JSON.parse(readFileSync('public/library/index.json', 'utf8')));
const tags = dishTagsSchema.parse(JSON.parse(readFileSync('public/library/tags.json', 'utf8')));
const by = new Map(tags.map((x) => [x.id, x]));
const list = idx.map((e) => { const g = by.get(e.id); return g ? { ...e, healthy: g.healthy, quick: g.quick, economy: g.economy } : e; });
const ctx = (keys: string[]): Context => ({
  selected: keys.map((key) => ({ key, role: 'main', nameAr: key })),
  pantryKeys: new Set(), servings: 4, quick: false, excluded: [], mealType: 'lunch',
} as unknown as Context);
const NAMES: Record<string, string> = { chicken: 'فراخ', potato: 'بطاطس', tomato: 'طماطم', onion: 'بصل', minced_beef: 'لحمة مفرومة', eggs: 'بيض', zucchini: 'كوسة', yogurt: 'زبادي', okra: 'بامية', rice: 'أرز' };
const FRIDGES = [['chicken', 'onion', 'eggs'], ['minced_beef', 'zucchini', 'yogurt'], ['chicken', 'potato', 'tomato'], ['okra', 'minced_beef', 'tomato'], ['eggs', 'tomato', 'onion']];
const serverIds = (picks: string[]): string[] => {
  const m = multiLibrary(ctx(picks), list as never, true, 9, 6, { healthy: true } as never);
  return [...m.strong, ...m.near].map((e) => e.id);
};
const phoneIds = (picks: string[]): string[] => {
  const req: any = { ingredients: picks.map((id) => ({ name: NAMES[id] ?? id, id })), pantryIngredients: [], mealType: 'lunch', servings: 4, preferences: { healthy: true }, excludedRecipeNames: [], count: 3 };
  const m = matchOnPhone(req, list as never);
  return [...m.strong, ...m.near].map((e) => e.id);
};

describe('«صحي» is a chip judged by the reviewed classification', () => {
  it('the server never serves «مش صحي» while the chip is on', () => {
    for (const f of FRIDGES) expect(serverIds(f).filter((id) => healthVerdict(id) === 'unhealthy'), f.join('+')).toEqual([]);
  });

  it('the phone agrees with the server, and «بشروط» dishes survive the chip', () => {
    for (const f of FRIDGES) {
      expect(phoneIds(f).slice().sort(), f.join('+')).toEqual(serverIds(f).slice().sort());
      expect(serverIds(f).some((id) => healthVerdict(id) === 'conditional'), `no «بشروط» dish on ${f.join('+')}`).toBe(true);
    }
  });

});
