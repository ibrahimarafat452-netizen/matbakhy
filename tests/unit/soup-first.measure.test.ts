import { describe, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { libraryIndexSchema, dishTagsSchema } from '../../src/contract/library';
import { multiLibrary } from '../../functions/_lib/library';
import type { Context } from '../../src/lib/recipe-engine/validate';

/** main 2026-12-08 (QA): soup and starters must not sit in the first three cards, in any meal. This measures the served
 *  order over a grid of fridges x meals and prints the count, so the number comes from the code, not from a sample. */
const idx = libraryIndexSchema.parse(JSON.parse(readFileSync('public/library/index.json', 'utf8')));
const tags = dishTagsSchema.parse(JSON.parse(readFileSync('public/library/tags.json', 'utf8')));
const by = new Map(tags.map((x) => [x.id, x]));
const typeOf = new Map(idx.map((e) => [e.id, (e as { dishType?: string }).dishType ?? '']));
const list = idx.map((e) => { const g = by.get(e.id); return g ? { ...e, healthy: g.healthy, quick: g.quick, economy: g.economy } : e; });
const ctx = (keys: string[], meal: string): Context => ({
  selected: keys.map((key) => ({ key, role: 'main', nameAr: key })),
  pantryKeys: new Set(), servings: 4, quick: false, excluded: [], mealType: meal,
} as unknown as Context);
const STARTER = new Set(['soup', 'salad', 'dip', 'side']);
const PROTEIN = ['chicken', 'minced_beef', 'beef', 'fish', 'eggs', 'liver', 'shrimp', 'tuna', 'lentils', 'white_beans', 'chickpeas', 'sausage', 'pastirma'];
const VEG = ['potato', 'tomato', 'onion', 'zucchini', 'carrot', 'pepper', 'eggplant', 'okra', 'spinach', 'cabbage', 'cauliflower', 'peas', 'green_beans', 'mushroom'];
const CARB = ['rice', 'pasta', 'bread', 'flour'];
const DAIRY = ['milk', 'yogurt', 'white_cheese', 'roumy_cheese'];
const ALL = [...PROTEIN, ...VEG, ...CARB, ...DAIRY];
const MEALS = ['breakfast', 'lunch', 'dinner'];

describe('soup and starters in the first three cards', () => {
  it('counts the cases (measure)', () => {
    let cases = 0, withStarter = 0, firstIsStarter = 0, displaced = 0;
    const displacedEx: string[] = [];
    const examples: string[] = [];
    // deterministic grid: every single pick, every protein+veg pair on a fixed stride, and a 4-pick fridge
    const fridges: string[][] = ALL.map((k) => [k]);
    for (let i = 0; i < PROTEIN.length; i++) for (let j = 0; j < VEG.length; j += 2) fridges.push([PROTEIN[i]!, VEG[j]!, CARB[(i + j) % CARB.length]!]);
    for (let i = 0; i < PROTEIN.length; i += 3) fridges.push([PROTEIN[i]!, VEG[i % VEG.length]!, CARB[i % CARB.length]!, DAIRY[i % DAIRY.length]!]);
    for (const f of fridges) for (const meal of MEALS) {
      const m = multiLibrary(ctx(f, meal), list as never, true, 9, 6, undefined as never);
      const ids = [...m.strong, ...m.near].map((e) => e.id);
      if (!ids.length) continue;
      cases++;
      const head = ids.slice(0, 3).map((id) => typeOf.get(id) ?? '');
      if (head.some((t) => STARTER.has(t))) {
        withStarter++;
        if (STARTER.has(head[0]!)) firstIsStarter++;
        // the bug is a starter ABOVE a main that is also served - a fridge that only answers with soups is not displaced
        const firstMain = ids.findIndex((id) => !STARTER.has(typeOf.get(id) ?? ''));
        const starterBeforeMain = firstMain > 0 && ids.slice(0, firstMain).some((id) => STARTER.has(typeOf.get(id) ?? ''));
        if (starterBeforeMain) {
          displaced++;
          if (displacedEx.length < 8) displacedEx.push(`${f.join('+')} ${meal}: ${ids.slice(0, 5).map((id) => `${id}:${typeOf.get(id)}`).join(' ')}`);
        }
      }
    }
    console.log(JSON.stringify({ cases, withStarter, firstIsStarter, displaced, examples, displacedEx }, null, 1));
  });
});
