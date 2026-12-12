import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { libraryDishSchema, libraryIndexSchema } from '../../src/contract/library';

const dir = 'public/library/dish';
const index = libraryIndexSchema.parse(JSON.parse(readFileSync('public/library/index.json', 'utf8')));
const files = readdirSync(dir).filter((f) => f.endsWith('.json'));

describe('static library: one source of truth', () => {
  it('every dish file validates and carries its own classification', () => {
    expect(files.length).toBe(index.length);
    for (const f of files) {
      const d = libraryDishSchema.parse(JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')));
      expect(d.coreIds?.length, f).toBeGreaterThan(0);
      expect(d.dishType, f).toBeTruthy();
      expect(d.mealTypes?.length, f).toBeGreaterThan(0);
      expect(d.recipe.dishType, f).toBe(d.dishType);
      expect(d.recipe.mealType, f).toBe(d.mealTypes![0] === 'pickles' ? d.recipe.mealType : d.mealTypes![0] === 'dessert' ? 'snack' : d.mealTypes![0]); // pickles is a library-only tag, never a recipe mealType (schema enum)
    }
  });
  it('the index is exactly what the dish files say (name = the served name, no patching at read time)', () => {
    for (const e of index) {
      const d = libraryDishSchema.parse(JSON.parse(readFileSync(`${dir}/${e.id}.json`, 'utf8')));
      expect(e.name, e.id).toBe(d.name);
      expect(e.name, e.id).toBe(d.recipe.name);
      // 2026-12-12 (Ibrahim via main): a side is served as it is and is never matched, so its index row carries no
      // coreIds at all while the dish file keeps the ingredients it is made of. hm-034 and eg-570 are those two.
      if (e.kind !== 'side') expect(e.coreIds, e.id).toEqual(d.coreIds);
      expect(e.dishType, e.id).toBe(d.dishType);
      expect(e.mealTypes, e.id).toEqual(d.mealTypes);
      expect(e.reviewed, e.id).toBe(d.reviewed);
    }
  });
});

describe('static library: ingredient lines are whole', () => {
  it('no line or note has unbalanced parentheses (the build once split inside them)', () => {
    for (const f of files) {
      const d = libraryDishSchema.parse(JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')));
      for (const i of d.recipe.ingredients) {
        for (const t of [i.name, i.note ?? '']) expect((t.match(/\(/g) ?? []).length, `${d.id}: ${t}`).toBe((t.match(/\)/g) ?? []).length);
      }
    }
  });
});
