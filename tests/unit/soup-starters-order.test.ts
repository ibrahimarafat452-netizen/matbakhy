import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { libraryIndexSchema, dishTagsSchema } from '../../src/contract/library';
import { multiLibrary } from '../../functions/_lib/library';
import { starterClass } from '../../src/lib/library/mealFit';
import type { Context } from '../../src/lib/recipe-engine/validate';

/** main 2026-12-08 (QA): a soup, a salad or a dip never reads above a main dish, in any meal - not only at lunch. The order
 *  inside each readiness block is the existing one (fame, then course), and a dish that is ready still comes before a dish
 *  missing an ingredient: the ladder is the cook's, the block rule is this one. */
const idx = libraryIndexSchema.parse(JSON.parse(readFileSync('public/library/index.json', 'utf8')));
const tags = dishTagsSchema.parse(JSON.parse(readFileSync('public/library/tags.json', 'utf8')));
const by = new Map(tags.map((x) => [x.id, x]));
const typeOf = new Map(idx.map((e) => [e.id, (e as { dishType?: string }).dishType ?? '']));
const list = idx.map((e) => { const g = by.get(e.id); return g ? { ...e, healthy: g.healthy, quick: g.quick, economy: g.economy } : e; });
const ctx = (keys: string[], meal: string): Context => ({
  selected: keys.map((key) => ({ key, role: 'main', nameAr: key })),
  pantryKeys: new Set(), servings: 4, quick: false, excluded: [], mealType: meal,
} as unknown as Context);
const PROTEIN = ['chicken', 'minced_beef', 'beef', 'fish', 'eggs', 'liver', 'shrimp', 'tuna', 'lentils', 'white_beans', 'chickpeas', 'sausage', 'pastirma'];
const VEG = ['potato', 'tomato', 'onion', 'zucchini', 'carrot', 'pepper', 'eggplant', 'okra', 'spinach', 'cabbage', 'cauliflower', 'peas', 'green_beans', 'mushroom'];
const CARB = ['rice', 'pasta', 'bread', 'flour'];
const DAIRY = ['milk', 'yogurt', 'white_cheese', 'roumy_cheese'];
const MEALS = ['breakfast', 'lunch', 'dinner'];
const fridges: string[][] = [...PROTEIN, ...VEG, ...CARB, ...DAIRY].map((k) => [k]);
for (let i = 0; i < PROTEIN.length; i++) for (let j = 0; j < VEG.length; j += 2) fridges.push([PROTEIN[i]!, VEG[j]!, CARB[(i + j) % CARB.length]!]);
for (let i = 0; i < PROTEIN.length; i += 3) fridges.push([PROTEIN[i]!, VEG[i % VEG.length]!, CARB[i % CARB.length]!, DAIRY[i % DAIRY.length]!]);

describe('a main dish reads before a soup, a salad or a dip - in every meal', () => {
  it('no starter sits above a main inside the ready block or inside the near block (grid of fridges x meals)', () => {
    const violations: string[] = [];
    let cases = 0;
    for (const f of fridges) for (const meal of MEALS) {
      const m = multiLibrary(ctx(f, meal), list as never, true, 9, 6, undefined as never);
      const blocks = [m.strong.map((e) => e.id), m.near.map((e) => e.id)];
      for (const ids of blocks) {
        if (!ids.length) continue;
        const classes = ids.map((id) => starterClass(typeOf.get(id)));
        // once a starter reads, every dish after it must be a starter too
        const firstStarter = classes.indexOf(1);
        const bad = firstStarter >= 0 && classes.slice(firstStarter).includes(0);
        if (bad) violations.push(`${f.join('+')} ${meal}: ${ids.slice(0, 5).map((id) => `${id}:${typeOf.get(id)}`).join(' ')}`);
      }
      if (m.strong.length + m.near.length) cases++;
    }
    console.log(JSON.stringify({ cases, violations: violations.length, sample: violations.slice(0, 5) }));
    expect(violations).toEqual([]);
  });
});
