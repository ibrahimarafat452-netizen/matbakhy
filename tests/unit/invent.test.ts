// «فاجئني» invent mode (owner 2026-12-02): schema relaxes the ingredient minimum for invent only;
// the validator drops the selected-usage rules in invent mode and nowhere else.
import { describe, expect, it } from 'vitest';
import { generateRequestSchema } from '../../src/lib/recipe-engine/schema';
import { buildContext, validateOne } from '../../src/lib/recipe-engine/validate';
import { req, recipe } from '../helpers/fixtures';

describe('invent request schema', () => {
  it('allows zero ingredients in invent mode only', () => {
    expect(generateRequestSchema.safeParse({ ...req(), ingredients: [], mode: 'invent' }).success).toBe(true);
    expect(generateRequestSchema.safeParse({ ...req(), ingredients: [] }).success).toBe(false);
  });
  it('rejects unknown mode values', () => {
    expect(generateRequestSchema.safeParse({ ...req(), mode: 'surprise' }).success).toBe(false);
  });
});

describe('invent validation', () => {
  const invention = recipe({
    name: 'باذنجان مقلي بالدقة',
    ingredients: [
      { name: 'باذنجان', quantity: 2, unit: 'piece', ingredientType: 'selected', core: true, optional: false },
      { name: 'ملح', quantity: null, unit: null, ingredientType: 'pantry', core: false, optional: false },
    ],
  });

  it('accepts catalog mains that were never selected (invent)', () => {
    const ctx = buildContext(req({ ingredients: [], mode: 'invent' }));
    const v = validateOne(invention, ctx);
    expect(v.reasons).toEqual([]);
    expect(v.recipe).toBeDefined();
  });

  it('still rejects them in normal mode', () => {
    const ctx = buildContext(req({ ingredients: [{ name: 'فراخ' }] }));
    const v = validateOne(invention, ctx);
    expect(v.reasons.map((r) => r.code)).toContain('SELECTED_NOT_PROVIDED');
    expect(v.recipe).toBeUndefined();
  });

  it('keeps the rest of the gate on in invent mode (servings/time/steps)', () => {
    const ctx = buildContext(req({ ingredients: [], mode: 'invent', servings: 2 }));
    const v = validateOne(recipe({ ...invention, servings: 9 }), ctx);
    expect(v.reasons.map((r) => r.code)).toContain('SERVINGS_MISMATCH');
  });
});
