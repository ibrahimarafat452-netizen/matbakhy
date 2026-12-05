import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/** Whole-library data guards: one time number the user can trust, and no spelling that makes the app look careless. */
const dir = 'public/library/dish';
const files = readdirSync(dir).filter((f) => f.endsWith('.json'));
const dishes = files.map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')) as { id: string; name: string; recipe: { prepTimeMinutes: number; cookTimeMinutes: number; totalTimeMinutes: number; steps: Array<{ instruction: string }> } });

describe('library data', () => {
  it('has dishes to check', () => { expect(dishes.length).toBeGreaterThan(400); });
  it('never lets prep + cook disagree with the total the sheet shows', () => {
    const bad = dishes.filter((d) => d.recipe.prepTimeMinutes + d.recipe.cookTimeMinutes !== d.recipe.totalTimeMinutes)
      .map((d) => `${d.id} ${d.name}: ${d.recipe.prepTimeMinutes}+${d.recipe.cookTimeMinutes} != ${d.recipe.totalTimeMinutes}`);
    expect(bad).toEqual([]);
  });
  it('gives an oven temperature wherever a step actually bakes (approved table: 200 meat/chicken, 220 bread and dough, 180 cakes and desserts, 190 trays)', () => {
    const BAKE = /(ادخل|ادخّ?ل|دخّل|اخبز|اخبزها|اشوي|حمر|حمّر|حمّص|ارجع)/;
    const bad = dishes.flatMap((d) => d.recipe.steps
      .filter((s) => s.instruction.includes('فرن') && BAKE.test(s.instruction) && !/شواي/.test(s.instruction) && !/\d{2,3}\s*(درجة|°)/.test(s.instruction))
      .map((s) => `${d.id} ${d.name}: ${s.instruction.slice(0, 60)}`));
    expect(bad).toEqual([]);
  });
  it('never lists 0 minutes of cooking on a dish whose own steps fry, bake, boil or simmer (reviewer 4 2026-12-05)', () => {
    const COOK = /(اقلي|اقلى|قلّب.*زيت|سخّن.*زيت|حمّر|اخبز|ادخل الفرن|اسلق|اتسلق|سلق|شوح|شوّح|اسبك|اتسبك|اطبخ)/;
    const bad = dishes.filter((d) => d.recipe.cookTimeMinutes === 0 && d.recipe.steps.some((s) => COOK.test(s.instruction)))
      .map((d) => `${d.id} ${d.name}`);
    expect(bad).toEqual([]);
  });
  it('writes الثوم, never التوم', () => {
    const bad = dishes.filter((d) => JSON.stringify(d).includes('التوم')).map((d) => d.id);
    expect(bad).toEqual([]);
  });
});
