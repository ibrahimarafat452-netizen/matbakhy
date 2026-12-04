import { describe, expect, it } from 'vitest';
import { enrichFilter, enrichOn, inventDenied, familyFitsMeal, INVENT_DENY } from '../../functions/_lib/enrich';
import { buildUserPrompt } from '../../functions/_lib/prompt';
import { recipe, req } from '../helpers/fixtures';

const R = (over = {}) => recipe(over) as never;
describe('enrichment (LIBRARY_ENRICH, default off)', () => {
  it('is off unless the flag is exactly 1', () => {
    expect(enrichOn({})).toBe(false);
    expect(enrichOn({ LIBRARY_ENRICH: '0' })).toBe(false);
    expect(enrichOn({ LIBRARY_ENRICH: '1' })).toBe(true);
  });
  it('meal families: soup is dinner-only, breakfast is explicit breakfast food', () => {
    expect(familyFitsMeal('soup', 'lunch')).toBe(false);
    expect(familyFitsMeal('soup', 'dinner')).toBe(true);
    expect(familyFitsMeal('rice', 'breakfast')).toBe(false);
    expect(familyFitsMeal('eggs', 'breakfast')).toBe(true);
  });
  it('drops repeated names, meal mismatches, wrong families and same-type duplicates', () => {
    const r = req({ recentRecipeNames: ['كشري'], excludedRecipeNames: ['فتة'] });
    const out = enrichFilter([
      R({ name: 'كشري' }), R({ name: 'فتة' }), R({ name: 'فطار', mealType: 'breakfast' }), R({ name: 'شوربة', dishType: 'soup' }),
      R({ name: 'رز أ', dishType: 'rice' }), R({ name: 'رز ب', dishType: 'rice' }), R({ name: 'مكرونة', dishType: 'pasta' }),
    ], r);
    expect(out.kept.map((x) => x.name)).toEqual(['رز أ', 'مكرونة']);
    expect(out.codes).toEqual(expect.arrayContaining(['ENRICH_REPEAT_NAME', 'ENRICH_MEAL_MISMATCH', 'ENRICH_FAMILY_NOT_FOR_MEAL', 'ENRICH_SAME_DISH_TYPE']));
  });
  it('invention: deny list and low overlap', () => {
    const ing = (name: string, t: 'selected' | 'pantry' = 'selected') => ({ name, quantity: null, unit: null, ingredientType: t, core: true, optional: false });
    expect(inventDenied(R({ name: 'سمك باللبن', ingredients: [ing('سمك'), ing('لبن')] }))).toContain('DENY_FISH_DAIRY');
    expect(inventDenied(R({ name: 'فراخ بالأرز', ingredients: [ing('فراخ'), ing('رز')] }))).toEqual([]);
    expect(inventDenied(R({ name: 'بيكون بالجبنة' }))).toContain('DENY_PORK');
    // raw: judged on the dish name/description, never on ingredient names (every ingredient is raw by nature)
    const rawIng = [ing('فراخ'), ing('لحمة'), ing('بيض')];
    expect(inventDenied(R({ name: 'فراخ مشوية', description: 'فراخ مشوية بالتوابل.', ingredients: rawIng }))).toEqual([]);
    expect(inventDenied(R({ name: 'تارتار لحم ني', ingredients: rawIng }))).toContain('DENY_RAW');
    expect(inventDenied(R({ name: 'طبق جديد', description: 'لحمة نيئة بالليمون', ingredients: rawIng }))).toContain('DENY_RAW');
    expect(INVENT_DENY.length).toBeGreaterThan(5);
    const r = req({ mode: 'invent', count: 1 });
    const low = R({ name: 'تجربة', ingredients: [ing('فراخ'), ing('ملح', 'pantry')] });
    expect(enrichFilter([low], r, ['chicken', 'rice']).codes).toContain('ENRICH_INVENT_LOW_OVERLAP');
    expect(enrichFilter([low], r, ['chicken']).kept).toHaveLength(1);
  });
  it('prompt carries the guide only when enrich is on', () => {
    const base = { request: req({ recentRecipeNames: ['كشري'] }), count: 3, attempt: 1 };
    expect(buildUserPrompt(base)).not.toContain('mealGuide');
    const on = buildUserPrompt({ ...base, enrich: true });
    expect(on).toContain('mealGuide'); expect(on).toContain('avoidNames'); expect(on).toContain('كشري'); expect(on).toContain('DIFFERENT dishType');
  });
});
