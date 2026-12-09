import { describe, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { libraryIndexSchema, dishTagsSchema } from '../../src/contract/library';
import { multiLibrary } from '../../functions/_lib/library';
import type { Context } from '../../src/lib/recipe-engine/validate';
const idx = libraryIndexSchema.parse(JSON.parse(readFileSync('public/library/index.json', 'utf8')));
const tags = dishTagsSchema.parse(JSON.parse(readFileSync('public/library/tags.json', 'utf8')));
const by = new Map(tags.map((x) => [x.id, x]));
const list = idx.map((e) => { const g = by.get(e.id); return g ? { ...e, healthy: g.healthy, quick: g.quick, economy: g.economy } : e; });
const meta = new Map(idx.map((e) => [e.id, e as unknown as { name?: string; dishType?: string; coreIds: string[] }]));
const ctx = (keys: string[], meal: string): Context => ({ selected: keys.map((key) => ({ key, role: 'main', nameAr: key })), pantryKeys: new Set(), servings: 4, quick: false, excluded: [], mealType: meal } as unknown as Context);
const PROTEIN = ['chicken', 'minced_beef', 'beef', 'fish', 'eggs', 'liver', 'shrimp', 'tuna', 'lentils', 'white_beans', 'chickpeas', 'sausage', 'pastirma'];
const VEG = ['potato', 'tomato', 'onion', 'zucchini', 'carrot', 'pepper', 'eggplant', 'okra', 'spinach', 'cabbage', 'cauliflower', 'peas', 'green_beans'];
const STARTER = new Set(['soup', 'salad', 'dip', 'side']);
const health = JSON.parse(readFileSync('src/data/health.json', 'utf8')) as { dishes: Record<string, { v: string }> };
const verdict = (id: string) => health.dishes[id]?.v ?? '?';
const isSoupish = (id: string): boolean => {
  const m = meta.get(id); if (!m) return false;
  const n = m.name ?? '';
  return m.dishType === 'soup' || /شوربة|شوربه|حساء/.test(n);
};
describe('find', () => { it('dinner sets whose first card is a soup while a main is served', () => {
  const hits: string[] = [];
  const CARB = ['rice', 'pasta', 'bread'];
  const fridges: string[][] = [];
  for (const p of PROTEIN) for (const v of VEG) { fridges.push([p, v]); fridges.push([p, v, CARB[(p.length + v.length) % 3]!]); }
  for (const f of fridges) {
    const m = multiLibrary(ctx(f, 'dinner'), list as never, true, 9, 6, undefined as never);
    const ids = [...m.strong, ...m.near].map((e) => e.id);
    if (!ids.length) continue;
    const first = ids[0]!;
    const laterMain = ids.slice(1).some((id) => { const t = meta.get(id)?.dishType ?? ''; return !STARTER.has(t) && !isSoupish(id); });
    if (isSoupish(first) && laterMain) hits.push(`${f.join('+')} [${verdict(first)}]: ${ids.slice(0, 5).map((id) => `${id}:${meta.get(id)?.dishType}:${verdict(id)}:${meta.get(id)?.name}`).join(' | ')}`);
  }
  console.log(JSON.stringify({ hits: hits.length, sample: hits.slice(0, 8) }, null, 1));
}); });
