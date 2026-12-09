// main 2026-12-08 (Ibrahim): the shape agreed for the health word and its conditions - «بشروط» alone on the card, every
// condition written in the sheet, a quantity condition on the ingredient it names, a method condition above the steps.
// These run on real reviewed dishes, so the ingredient matching is tested against the names the library actually uses.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  conditionBadge,
  conditionLabel,
  conditionsForIngredient,
  conditionsOf,
  healthyEnough,
  healthOf,
  methodConditions,
} from '../../src/ui/components/recipe/healthConditions';

const dish = (id: string) => JSON.parse(readFileSync(`public/library/dish/${id}.json`, 'utf8')) as { recipe: { ingredients: { name: string }[] } };
const ingredientNames = (id: string) => dish(id).recipe.ingredients.map((i) => i.name);

describe('the health word on the card', () => {
  it('is «بشروط» and nothing else, and only for a dish the review calls conditional', () => {
    expect(conditionBadge('af-014')).toBe('بشروط');
    expect(conditionBadge('af-003')).toBeNull(); // healthy
    expect(conditionBadge('af-002')).toBeNull(); // unhealthy: hidden by the filter, never labelled
    expect(conditionBadge('nope-000')).toBeNull(); // unknown id: nothing invented
    expect(conditionBadge(undefined)).toBeNull();
  });

  it('carries no number and no detail in the word itself', () => {
    expect(conditionBadge('af-014')).toBe('بشروط');
  });
});

describe('where each condition is read', () => {
  it('writes every condition of the dish, in the reviewed order and words', () => {
    expect(conditionsOf('af-014').map((c) => c.text)).toEqual(['زيت الزيتون: ثلاثة أرباع الكمية', 'الملح: ثلثي الكمية', 'شيل جلد الفراخ']);
    expect(conditionsOf('af-003')).toEqual([]);
  });

  it('puts a quantity condition on the ingredient it names', () => {
    const onIngredients = ingredientNames('af-014').flatMap((n) => conditionsForIngredient('af-014', n).map((c) => c.text));
    expect(onIngredients).toContain('زيت الزيتون: ثلاثة أرباع الكمية');
    expect(onIngredients).toContain('الملح: ثلثي الكمية');
  });

  it('keeps a method condition above the steps, never on an ingredient line', () => {
    expect(methodConditions('af-014').map((c) => c.text)).toEqual(['شيل جلد الفراخ']);
    const onIngredients = ingredientNames('af-014').flatMap((n) => conditionsForIngredient('af-014', n).map((c) => c.text));
    expect(onIngredients).not.toContain('شيل جلد الفراخ');
  });

  it('never invents a condition for an unknown dish', () => {
    expect(healthOf('nope-000')).toBeNull();
    expect(conditionsForIngredient('nope-000', 'رز')).toEqual([]);
    expect(methodConditions(undefined)).toEqual([]);
  });

  it('matches the ingredient label after the colon, not the whole sentence', () => {
    expect(conditionLabel('الرز: نصف الكمية')).toBe('رز');
    expect(conditionLabel('الملح ومكعب المرق: نصف الكمية')).toBe('ملح ومكعب المرق');
    // «الرز: نصف الكمية» finds «أرز مسلوق» on a real dish
    const onIngredients = ingredientNames('af-010').flatMap((n) => conditionsForIngredient('af-010', n).map((c) => c.text));
    expect(onIngredients).toContain('الرز: نصف الكمية');
  });
});

describe('the health filter', () => {
  it('hides «مش صحي» and keeps «بشروط» and «صحي»', () => {
    expect(healthyEnough('af-002')).toBe(false);
    expect(healthyEnough('af-014')).toBe(true);
    expect(healthyEnough('af-003')).toBe(true);
  });

  it('never hides a dish the classification does not know (a generated dish)', () => {
    expect(healthyEnough('ai-generated-1')).toBe(true);
    expect(healthyEnough(undefined)).toBe(true);
  });
});
