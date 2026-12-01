import { describe, expect, it } from 'vitest';
import { normalizeAiOutput } from '@/lib/recipe-engine/normalize';

const recipe = { name: 'x', steps: [{ order: 1, instruction: 'اقطع' }] };
// omitted required collections are filled with [] by the normalizer
const recipeFilled = { ...recipe, tips: [], optionalAdditions: [], matchedIngredients: [] };

describe('normalizeAiOutput', () => {
  it('unwraps a double-encoded envelope', () => {
    // the provider adapter JSON.parses the message content once; a double-encoded payload
    // arrives here as a string that itself starts with '{'
    expect(normalizeAiOutput(JSON.stringify({ recipes: [recipe] }))).toEqual({ recipes: [recipeFilled] });
  });

  it('repairs steps given as plain strings and fills missing order', () => {
    const out = normalizeAiOutput({ recipes: [{ ...recipe, steps: ['جهّز', 'اطبخ'] }] }) as { recipes: { steps: unknown[] }[] };
    expect(out.recipes[0]!.steps).toEqual([{ order: 1, instruction: 'جهّز' }, { order: 2, instruction: 'اطبخ' }]);
  });

  it('unwraps an instruction that is itself a JSON string', () => {
    const out = normalizeAiOutput({ recipes: [{ ...recipe, steps: [{ order: 1, instruction: '{"instruction":"قلّب"}' }] }] }) as { recipes: { steps: { instruction: string }[] }[] };
    expect(out.recipes[0]!.steps[0]!.instruction).toBe('قلّب');
  });

  it('accepts instruction under alternate keys (text/step/content)', () => {
    const out = normalizeAiOutput({ recipes: [{ ...recipe, steps: [{ text: 'قدّم' }] }] }) as { recipes: { steps: unknown[] }[] };
    expect(out.recipes[0]!.steps[0]!).toEqual({ order: 1, instruction: 'قدّم' });
  });

  it('leaves well-formed output untouched and never invents content', () => {
    const good = { recipes: [recipe], extra: 1 };
    expect(normalizeAiOutput(good)).toEqual({ recipes: [recipeFilled] }); // unknown envelope keys are stripped (strict schema)
    expect(normalizeAiOutput('not json')).toBe('not json');
    expect(normalizeAiOutput(null)).toBeNull();
    expect(normalizeAiOutput(42)).toBe(42);
  });
});

describe('strict-key stripping', () => {
  it('drops extra keys the strict schema rejects, keeps declared ones', () => {
    const good = { name: 'x', bogusKey: 1, matchedIngredients: ['فراخ'], steps: [{ order: 1, instruction: 'اقطع', extra: true }], ingredients: [{ name: 'فراخ', bogus: 1 }] };
    const out = normalizeAiOutput({ recipes: [good], matchedIngredients: ['x'], reason: '' }) as { recipes: Record<string, unknown>[]; matchedIngredients?: unknown; reason?: string };
    expect(out).not.toHaveProperty('matchedIngredients'); // envelope-level extras stripped (real groq failure)
    expect(out).not.toHaveProperty('reason'); // empty-string reason dropped
    expect(out.recipes[0]).not.toHaveProperty('bogusKey');
    expect(out.recipes[0]).toHaveProperty('matchedIngredients'); // declared on aiRecipeSchema: kept
    expect(out.recipes[0]!.steps).toEqual([{ order: 1, instruction: 'اقطع' }]);
    expect((out.recipes[0]!.ingredients as Record<string, unknown>[])[0]).not.toHaveProperty('bogus');
  });

  it('drops empty-string optional text fields (gpt-oss emits "" instead of omitting)', () => {
    const withEmpties = { recipes: [{ ...recipe, id: '', ingredients: [{ name: 'فراخ', quantity: 1, unit: 'kg', ingredientType: 'selected', optional: false, note: '' }] }] };
    const out = normalizeAiOutput(withEmpties) as { recipes: Record<string, unknown>[] };
    expect(out.recipes[0]).not.toHaveProperty('id');
    expect((out.recipes[0]!.ingredients as Record<string, unknown>[])[0]).not.toHaveProperty('note');
  });

  it('fills omitted required collections with [] (never content)', () => {
    const sparse = { name: 'x', ingredients: [], steps: [] };
    const out = normalizeAiOutput({ recipes: [sparse] }) as { recipes: Record<string, unknown>[] };
    expect(out.recipes[0]!.tips).toEqual([]);
    expect(out.recipes[0]!.optionalAdditions).toEqual([]);
    expect(out.recipes[0]!.matchedIngredients).toEqual([]);
    expect(out.recipes[0]).not.toHaveProperty('steps_filled'); // steps/ingredients are content, never filled
  });

  it('keeps non-empty optional text fields', () => {
    const withNote = { recipes: [{ ...recipe, id: 'r1', ingredients: [{ name: 'فراخ', quantity: 1, unit: 'kg', ingredientType: 'selected', optional: false, note: 'منقوعة' }] }] };
    const out = normalizeAiOutput(withNote) as { recipes: { id?: string; ingredients: { note?: string }[] }[] };
    expect(out.recipes[0]!.id).toBe('r1');
    expect(out.recipes[0]!.ingredients[0]!.note).toBe('منقوعة');
  });
});
