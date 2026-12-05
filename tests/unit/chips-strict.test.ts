import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { libraryIndexSchema, dishTagsSchema } from '../../src/contract/library';
import { matchOnPhone } from '../../src/lib/library/localMatch';
const idx = libraryIndexSchema.parse(JSON.parse(readFileSync('public/library/index.json', 'utf8')));
const tags = dishTagsSchema.parse(JSON.parse(readFileSync('public/library/tags.json', 'utf8')));
const by = new Map(tags.map((x) => [x.id, x]));
const list = idx.map((e) => { const g = by.get(e.id); return g ? { ...e, healthy: g.healthy, quick: g.quick, economy: g.economy } : e; });
const SETS: Record<string, string[]> = { A: ['potato', 'tomato', 'onion', 'chicken'], B: ['rice', 'chicken', 'onion', 'tomato', 'potato'], C: ['okra', 'beef', 'tomato'], D: ['eggs', 'tomato'], E: ['lentils', 'rice', 'onion'] };
const NAMES: Record<string,string> = { potato:'بطاطس', tomato:'طماطم', onion:'بصل', chicken:'فراخ', rice:'أرز', okra:'بامية', beef:'لحمة', eggs:'بيض', lentils:'عدس' };
describe('a chip is a filter: no dish that fails it is ever returned (phone matcher, real index + tags)', () => { it('zero failures for healthy / quick / economy on five fridges x three meals', () => {
  let failures = 0;
  const out: string[] = [];
  for (const [k, ids] of Object.entries(SETS)) for (const meal of ['lunch', 'dinner', 'breakfast']) {
    const row: Record<string, string> = {};
    const names: Record<string, string[]> = {};
    for (const chip of ['any', 'healthy', 'quick', 'economy']) {
      const preferences = chip === 'any' ? {} : { [chip]: true };
      const req: any = { ingredients: ids.map((id) => ({ name: NAMES[id], id })), pantryIngredients: [], mealType: meal, servings: 2, preferences: { ...preferences, hearty: true }, excludedRecipeNames: [], count: 3 };
      const m = matchOnPhone(req, list as any);
      const all = [...m.strong, ...m.near];
      const bad = chip === 'any' ? 0 : all.filter((e: any) => !by.get(e.id)?.[chip as 'healthy']).length;
      failures += bad;
      row[chip] = `${all.length}/bad${bad}`;
      names[chip] = all.map((e) => e.id);
    }
    out.push(`${k} ${meal}: ` + JSON.stringify(row) + ' sameAsAny(h,q,e)=' + ['healthy','quick','economy'].map(c=>JSON.stringify(names[c])===JSON.stringify(names.any)).join(','));
  }
  expect(failures).toBe(0);
}); });
