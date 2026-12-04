import { describe, expect, it } from 'vitest';
import { normalizeAiOutput } from '@/lib/recipe-engine/normalize';

const recipe = { name: 'x', steps: [{ order: 1, instruction: 'اقطع' }] };
// omitted required collections are filled with [] by the normalizer
const recipeFilled = { ...recipe, dishType: 'generic', tips: [], optionalAdditions: [], matchedIngredients: [] }; // unknown dishType -> neutral 'generic'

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
    const withEmpties = { recipes: [{ ...recipe, id: '', ingredients: [{ name: 'فراخ', quantity: 1, unit: 'kg', ingredientType: 'selected', core: true, optional: false, note: '' }] }] };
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
    const withNote = { recipes: [{ ...recipe, id: 'r1', ingredients: [{ name: 'فراخ', quantity: 1, unit: 'kg', ingredientType: 'selected', core: true, optional: false, note: 'منقوعة' }] }] };
    const out = normalizeAiOutput(withNote) as { recipes: { id?: string; ingredients: { note?: string }[] }[] };
    expect(out.recipes[0]!.id).toBe('r1');
    expect(out.recipes[0]!.ingredients[0]!.note).toBe('منقوعة');
  });
});

describe('enum label repair (real Workers AI failure: Arabic dishType, missing mealType)', () => {
  const base = { name: 'x', description: 'd', ingredients: [], steps: [] };
  const run = (r: Record<string, unknown>, mealType = 'lunch') =>
    ((normalizeAiOutput({ recipes: [{ ...base, ...r }] }, { mealType }) as { recipes: Record<string, unknown>[] }).recipes[0])!;
  it('missing mealType takes the request mealType', () => expect(run({ dishType: 'stew' }, 'dinner').mealType).toBe('dinner'));
  it('Arabic dish labels map to the enum', () => {
    expect(run({ dishType: 'طاجن' }).dishType).toBe('stew');
    expect(run({ dishType: 'مشوي' }).dishType).toBe('grill');
    expect(run({ dishType: 'كاري' }).dishType).toBe('stew');
  });
  it('exact enum values and case are kept; unknown labels become generic', () => {
    expect(run({ dishType: 'Rice' }).dishType).toBe('rice');
    expect(run({ dishType: 'zzz' }).dishType).toBe('generic');
    expect(run({}).dishType).toBe('generic');
  });
  it('a valid mealType from the model is kept over the request one', () => expect(run({ mealType: 'breakfast' }, 'dinner').mealType).toBe('breakfast'));
});

describe('difficulty, unit and ingredientType label repair', () => {
  const ing = (o: Record<string, unknown>) => ({ name: 'a', quantity: 1, unit: 'g', ingredientType: 'selected', core: true, optional: false, ...o });
  const out = (r: Record<string, unknown>) => (normalizeAiOutput({ recipes: [{ name: 'x', steps: [], ingredients: [ing({})], ...r }] }) as { recipes: Record<string, unknown>[] }).recipes[0]!;
  it('difficulty', () => { expect(out({ difficulty: 'سهل' }).difficulty).toBe('easy'); expect(out({ difficulty: 'Medium' }).difficulty).toBe('medium'); expect(out({ difficulty: 'zzz' }).difficulty).toBe('zzz'); });
  it('unit and type labels', () => {
    const r = out({ ingredients: [ing({ unit: 'جرام', ingredientType: 'main' }), ing({ unit: 'ملعقة كبيرة', ingredientType: 'staple' }), ing({ unit: '' }), ing({ unit: 'فص', quantity: '2' })] }).ingredients as Record<string, unknown>[];
    expect(r.map((x) => x.unit)).toEqual(['g', 'tbsp', null, 'clove']);
    expect(r.map((x) => x.ingredientType)).toEqual(['selected', 'pantry', 'selected', 'selected']);
    expect(r[3]!.quantity).toBe(2);
  });
  it('an unknown unit is left alone so the validator still rejects it', () => expect(((out({ ingredients: [ing({ unit: 'barrel' })] }).ingredients as Record<string, unknown>[])[0]!).unit).toBe('barrel'));
});

it('a string where a list is expected becomes a list of the same words', () => {
  const r = (normalizeAiOutput({ recipes: [{ name: 'x', steps: [], tips: 'نصيحة واحدة', optionalAdditions: 'خل،ليمون' }] }) as { recipes: Record<string, unknown>[] }).recipes[0]!;
  expect(r.tips).toEqual(['نصيحة واحدة']);
  expect(r.optionalAdditions).toEqual(['خل', 'ليمون']);
});

describe('auto-flag of a recognised optional addition', () => {
  const ing = (name: string, o: Record<string, unknown> = {}) => ({ name, quantity: 1, unit: 'piece', ingredientType: 'selected', core: true, optional: false, ...o });
  const run = (ingredients: unknown[], hints: Record<string, unknown>) => (normalizeAiOutput({ recipes: [{ name: 'x', steps: [], ingredients, optionalAdditions: [] }] }, hints) as { recipes: { ingredients: Record<string, unknown>[]; optionalAdditions: string[] }[] }).recipes[0]!;
  it('lemon is pantry in catalog v4: left as pantry, never optional-listed', () => {
    const r = run([ing('فراخ'), ing('ليمون', { ingredientType: 'pantry', core: false })], { selectedNames: ['فراخ'], pantryNames: [] });
    expect(r.ingredients[1]).toMatchObject({ ingredientType: 'pantry', core: false });
    expect(r.optionalAdditions).toEqual([]);
  });
  it('never touches a selected ingredient or a non-secondary extra', () => {
    const r = run([ing('فراخ'), ing('ليمون')], { selectedNames: ['فراخ', 'ليمون'], pantryNames: [] });
    expect(r.ingredients[1]).toMatchObject({ ingredientType: 'selected', core: true, optional: false });
    expect(r.optionalAdditions).toEqual([]);
    const r2 = run([ing('فراخ'), ing('لحمة مفرومة')], { selectedNames: ['فراخ'], pantryNames: [] });
    expect(r2.ingredients[1]).toMatchObject({ ingredientType: 'selected', core: true }); // validator will reject it as before
  });
});

describe('derived form of a selected ingredient', () => {
  const rec = (name: string, type = 'selected') => ({ recipes: [{ ingredients: [{ name, quantity: 1, unit: 'piece', ingredientType: type, optional: false }], steps: [], optionalAdditions: [] }] });
  it('renames "جبنة مبشورة" to the selected "جبنة" and keeps the wording in the note', () => {
    const out = normalizeAiOutput(rec('جبنة مبشورة'), { selectedNames: ['مكرونة', 'جبنة'] }) as { recipes: { ingredients: { name: string; note?: string }[] }[] };
    expect(out.recipes[0]!.ingredients[0]).toMatchObject({ name: 'جبنة', note: 'جبنة مبشورة' });
  });
  it('does not touch an unrelated selected name or a non-selected type', () => {
    const a = normalizeAiOutput(rec('كمون'), { selectedNames: ['جبنة'] }) as { recipes: { ingredients: { name: string }[] }[] };
    expect(a.recipes[0]!.ingredients[0]!.name).toBe('كمون');
    const b = normalizeAiOutput(rec('جبنة مبشورة', 'pantry'), { selectedNames: ['جبنة'] }) as { recipes: { ingredients: { name: string }[] }[] };
    expect(b.recipes[0]!.ingredients[0]!.name).toBe('جبنة مبشورة');
  });
});
