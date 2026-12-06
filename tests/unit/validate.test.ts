import { describe, expect, it } from 'vitest';
import {
  buildContext,
  validateOne,
  validateRecipes,
  reasonsSummary,
  type RejectReason,
} from '../../src/lib/recipe-engine/validate';
import { aiJsonSchema, generateRequestSchema } from '../../src/lib/recipe-engine/schema';
import { recipe, req, threeValid } from '../helpers/fixtures';

const ctx = (o = {}) => buildContext(req(o));
const codes = (r: unknown, o = {}) => validateOne(r, ctx(o)).reasons.map((x) => x.code);
const has = (r: unknown, code: RejectReason, o = {}) => expect(codes(r, o)).toContain(code);
const ing = (name: string, type: 'selected' | 'pantry' | 'optional', extra = {}) => ({
  name,
  quantity: 1,
  unit: 'piece' as const,
  ingredientType: type,
  core: type === 'selected',
  optional: type === 'optional',
  ...extra,
});

describe('validator rules', () => {
  it('accepts a correct recipe', () => {
    expect(codes(recipe())).toEqual([]);
  });
  it('1 schema invalid: missing field, wrong enum, extra nutrition field', () => {
    has({ ...recipe(), name: undefined }, 'SCHEMA_INVALID');
    has({ ...recipe(), dishType: 'pizza' }, 'SCHEMA_INVALID');
    has({ ...recipe(), calories: 400 }, 'SCHEMA_INVALID');
    has('not an object', 'SCHEMA_INVALID');
    has({ ...recipe(), ingredients: [{ ...recipe().ingredients[0], quantity: '300' }] }, 'SCHEMA_INVALID');
  });
  it('2 selected-typed ingredient the user did not select', () => {
    has(
      recipe({ ingredients: [...recipe().ingredients, ing('بطاطس', 'selected')] }),
      'SELECTED_NOT_PROVIDED',
    );
  });
  it('3 forbidden main ingredient (not selected, not pantry, not secondary)', () => {
    has(
      recipe({
        ingredients: [...recipe().ingredients, ing('لحمة', 'optional')],
        optionalAdditions: ['لحمة'],
      }),
      'FORBIDDEN_MAIN',
    );
    has(
      recipe({ ingredients: [...recipe().ingredients, ing('جبنة موتزاريلا', 'pantry')] }),
      'FORBIDDEN_MAIN',
    );
  });
  it('3b unknown names are main (strict)', () => {
    has(
      recipe({
        ingredients: [...recipe().ingredients, ing('كشري سحري', 'optional')],
        optionalAdditions: ['كشري سحري'],
      }),
      'FORBIDDEN_MAIN',
    );
  });
  it('3c fresh tomato is main: the AI cannot add it, but tomato paste is an allowed small addition', () => {
    has(
      recipe({
        ingredients: [...recipe().ingredients, ing('طماطم', 'optional')],
        optionalAdditions: ['طماطم'],
      }),
      'FORBIDDEN_MAIN',
    );
    // v4: tomato paste is assumed-present pantry - the AI types it pantry; typing it optional is FORBIDDEN_MAIN
    const ok = recipe({
      ingredients: [...recipe().ingredients, { ...ing('صلصة طماطم', 'pantry'), quantity: 1, unit: 'tbsp' }],
    });
    expect(codes(ok)).toEqual([]);
    has(
      recipe({
        ingredients: [...recipe().ingredients, { ...ing('صلصة طماطم', 'optional'), quantity: 1, unit: 'tbsp' }],
        optionalAdditions: ['صلصة طماطم'],
      }),
      'FORBIDDEN_MAIN',
    );
  });
  it('3d garlic: the AI may use a clove only if garlic was selected', () => {
    const withGarlic = recipe({
      ingredients: [...recipe().ingredients, { ...ing('ثوم', 'selected'), unit: 'clove' as const }],
    });
    has(withGarlic, 'SELECTED_NOT_PROVIDED');
    expect(
      codes(withGarlic, {
        ingredients: [{ name: 'فراخ' }, { name: 'رز' }, { name: 'بصل' }, { name: 'ثوم' }],
      }),
    ).toEqual([]);
    has(
      recipe({
        ingredients: [...recipe().ingredients, { ...ing('ثوم', 'optional'), unit: 'clove' as const }],
        optionalAdditions: ['ثوم'],
      }),
      'FORBIDDEN_MAIN',
    );
  });
  it('3e catalog names inside longer AI names resolve (فراخ مسلوقة is chicken)', () => {
    const r = recipe({
      ingredients: [
        { ...ing('فراخ مسلوقة', 'selected'), unit: 'g' as const, quantity: 200 },
        ing('ملح', 'pantry'),
      ],
    });
    expect(codes(r)).toEqual([]);
  });
  it('4 secondary additions must be flagged optional and listed in optionalAdditions', () => {
    // no catalog secondary entries; the path is exercised by a synthetic custom ingredient (no catalog match) the user selected as secondary
    const ctx = { ingredients: [{ name: 'فراخ' }, { name: 'رز' }, { name: 'بصل' }, { name: 'مكون اختباري', role: 'secondary' }] };
    const herb = { ...ing('مكون اختباري', 'optional'), quantity: 1 };
    expect(
      codes(recipe({ ingredients: [...recipe().ingredients, herb], optionalAdditions: ['مكون اختباري'] }), ctx),
    ).toEqual([]);
    has(
      recipe({ ingredients: [...recipe().ingredients, herb], optionalAdditions: [] }),
      'OPTIONAL_NOT_FLAGGED',
      ctx,
    );
    has(
      recipe({
        ingredients: [...recipe().ingredients, { ...herb, optional: false }],
        optionalAdditions: ['مكون اختباري'],
      }),
      'OPTIONAL_NOT_FLAGGED',
      ctx,
    );
    has(
      recipe({
        ingredients: [...recipe().ingredients, { ...ing('ليمون', 'pantry'), core: false as const }],
        optionalAdditions: ['ليمون'],
      }),
      'OPTIONAL_NOT_FLAGGED',
    ); // v4: lemon is pantry - fine as an ingredient, but listing it as an addition still needs the optional flag
    has(recipe({ optionalAdditions: ['بقدونس'] }), 'OPTIONAL_NOT_FLAGGED'); // listed but missing from ingredients
  });
  it('4b a pantry item the user explicitly selected is a normal selected ingredient, not an addition', () => {
    const r = recipe({ ingredients: [...recipe().ingredients, { ...ing('ليمون', 'selected') }] });
    expect(
      codes(r, { ingredients: [{ name: 'فراخ' }, { name: 'رز' }, { name: 'بصل' }, { name: 'ليمون' }] }),
    ).toEqual([]);
  });
  it('5 at least one selected MAIN ingredient must be used', () => {
    has(recipe({ ingredients: [ing('ملح', 'pantry', { core: true }), ing('زيت', 'pantry')] }), 'NO_SELECTED_USED');
    has(recipe({ ingredients: [ing('ليمون', 'selected')] }), 'NO_SELECTED_USED', {
      ingredients: [{ name: 'ليمون' }],
    });
  });
  it('6 total time must equal prep + cook; quick mode caps at 35 counting the wait', () => {
    has(recipe({ totalTimeMinutes: 40 }), 'TIME_MISMATCH');
    // the fixture is 10 + 25 = 35 with no wait: it fits «سريع» now (the old 30-minute cap rejected it)
    has(recipe({ prepTimeMinutes: 10, cookTimeMinutes: 26, totalTimeMinutes: 36 }), 'QUICK_TOO_LONG', {
      preferences: { healthy: false, quick: true },
    });
    expect(
      codes(recipe(), { preferences: { healthy: false, quick: true } }),
    ).toEqual([]);
    expect(
      codes(recipe({ prepTimeMinutes: 5, cookTimeMinutes: 20, totalTimeMinutes: 25 }), {
        preferences: { healthy: false, quick: true },
      }),
    ).toEqual([]);
  });
  it('7 servings equal the request; steps consecutive from 1; 2..15 steps', () => {
    has(recipe({ servings: 4 }), 'SERVINGS_MISMATCH');
    has(
      recipe({
        steps: [
          { order: 2, instruction: 'أ' },
          { order: 3, instruction: 'ب' },
        ],
      }),
      'STEPS_ORDER',
    );
    has(
      recipe({
        steps: [
          { order: 1, instruction: 'أ' },
          { order: 3, instruction: 'ب' },
        ],
      }),
      'STEPS_ORDER',
    );
    has(recipe({ steps: [{ order: 1, instruction: 'خطوة وحيدة' }] }), 'STEP_COUNT');
    has(
      recipe({ steps: Array.from({ length: 16 }, (_, i) => ({ order: i + 1, instruction: 'خطوة' })) }),
      'STEP_COUNT',
    );
    expect(
      codes(recipe({ steps: Array.from({ length: 15 }, (_, i) => ({ order: i + 1, instruction: 'خطوة' })) })),
    ).toEqual([]);
  });
  it('9 nutrition and health-claim text is rejected anywhere', () => {
    has(recipe({ description: 'وجبة قليلة السعرات الحرارية' }), 'NUTRITION_TEXT');
    has(recipe({ tips: ['فيها 30 جرام بروتين'] }), 'NUTRITION_TEXT');
    has(
      recipe({
        steps: [
          { order: 1, instruction: 'أ' },
          { order: 2, instruction: 'ده بيقوي المناعة' },
        ],
      }),
      'NUTRITION_TEXT',
    );
    has(recipe({ name: 'Calories bowl' }), 'NUTRITION_TEXT');
  });
});

describe('batch rules: duplicates, match status, ids', () => {
  const c = ctx();
  it('accepts three different recipes, computes match status, replaces ids and matched ingredients', () => {
    const r = validateRecipes(
      threeValid(),
      c,
      (() => {
        let n = 0;
        return () => `id${++n}`;
      })(),
    );
    expect(r.rejected).toEqual([]);
    expect(r.valid.map((x) => x.id)).toEqual(['id1', 'id2', 'id3']);
    expect(r.valid.every((x) => x.matchStatus === 'fully_matched')).toBe(true);
    expect(r.valid[0]!.matchedIngredients).toEqual(['chicken', 'rice', 'onion']); // contract v1.1: taxonomy ids
  });
  it('10 needs_small_addition when optional additions exist (the AI does not decide)', () => {
    const herb = recipe({
      ingredients: [...recipe().ingredients, { ...ing('مكون اختباري', 'optional') }],
      optionalAdditions: ['مكون اختباري'],
    });
    const withSecondary = ctx({ ingredients: [{ name: 'فراخ' }, { name: 'رز' }, { name: 'بصل' }, { name: 'مكون اختباري', role: 'secondary' }] });
    expect(validateRecipes([herb], withSecondary).valid[0]!.matchStatus).toBe('needs_small_addition');
  });
  it('8 same normalized name in one result is a duplicate (tashkeel and hamza ignored)', () => {
    const r = validateRecipes([recipe(), recipe({ name: 'رُز بالفراخ', dishType: 'soup' })], c);
    expect(r.valid).toHaveLength(1);
    expect(r.rejected[0]!.reasons[0]!.code).toBe('DUPLICATE');
  });
  it('8 an excluded name is rejected', () => {
    expect(
      validateRecipes([recipe()], ctx({ excludedRecipeNames: ['رز بالفراخ'] })).rejected[0]!.reasons[0]!.code,
    ).toBe('DUPLICATE');
  });
  it('8 same dish type with >= 70% ingredient overlap is a duplicate', () => {
    const r = validateRecipes([recipe(), recipe({ name: 'رز تاني بالفراخ' })], c);
    expect(r.valid).toHaveLength(1);
  });
  it('8 different dish types with the same ingredients are NOT duplicates (variety by dish type)', () => {
    expect(
      validateRecipes([recipe(), recipe({ name: 'شوربة رز وفراخ', dishType: 'soup' })], c).valid,
    ).toHaveLength(2);
  });
  it('rejections carry typed reasons and a safe summary', () => {
    const r = validateRecipes([recipe({ servings: 5 }), 42], c);
    expect(r.valid).toHaveLength(0);
    expect(r.rejected.map((x) => x.reasons[0]!.code)).toEqual(['SERVINGS_MISMATCH', 'SCHEMA_INVALID']);
    expect(reasonsSummary(r.rejected)).toContain('SERVINGS_MISMATCH');
  });
});

describe('request schema', () => {
  it('accepts a good request and fills defaults', () => {
    const rest = { ...req() } as Partial<ReturnType<typeof req>>;
    delete rest.pantryIngredients;
    delete rest.excludedRecipeNames;
    const p = generateRequestSchema.safeParse(rest);
    expect(p.success && p.data.pantryIngredients).toEqual([]);
  });
  it('rejects bad counts, servings, empty ingredients, long names, unknown keys', () => {
    for (const bad of [
      { count: 2 },
      { servings: 0 },
      { servings: 501 }, // main 2026-12-06: the cap moved from 12 to 500 because a tray of كعك is 48 pieces
      { servings: 13.5 },
      { ingredients: [] },
      { ingredients: [{ name: 'ا'.repeat(41) }] },
      { extra: 1 },
      { mealType: 'brunch' },
    ])
      expect(generateRequestSchema.safeParse({ ...req(), ...bad }).success, JSON.stringify(bad)).toBe(false);
  });
  it('accepts any useful pick size and only guards the body against a hostile one', () => {
    // 1 pick or 40 both work (main 2026-12-03): no product cap, only a body-size guard
    for (const n of [1, 15, 40]) {
      expect(
        generateRequestSchema.safeParse({ ...req(), ingredients: Array.from({ length: n }, (_, i) => ({ name: `مكون${i}` })) }).success,
      ).toBe(true);
    }
    expect(
      generateRequestSchema.safeParse({
        ...req(),
        ingredients: Array.from({ length: 201 }, (_, i) => ({ name: `مكون${i}` })),
      }).success,
    ).toBe(false);
    expect(
      generateRequestSchema.safeParse({
        ...req(),
        excludedRecipeNames: Array.from({ length: 201 }, (_, i) => `وصفة${i}`),
      }).success,
    ).toBe(false);
    // the whole chicken library (21 dishes) can be excluded without a 400 (QA round 9): «غيرهم» exhaustion is a
    // 422 NO_VALID_RECIPES from the chain, never a schema rejection
    expect(
      generateRequestSchema.safeParse({
        ...req(),
        excludedRecipeNames: Array.from({ length: 21 }, (_, i) => `وصفة${i}`),
      }).success,
    ).toBe(true);
  });
  it('JSON schema for providers is derived from the same Zod schema', () => {
    const s = JSON.stringify(aiJsonSchema());
    expect(s).toContain('dishType');
    expect(s).toContain('"additionalProperties":false');
    expect(s).not.toContain('calories');
  });
});
