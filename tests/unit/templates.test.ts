import { describe, expect, it } from 'vitest';
import { aiRecipeSchema } from '../../src/contract/schema';
import { fillFromPicks, canFill } from '../../src/lib/templates/fill';
import { slotOf, siblingsOf, familyOf } from '../../src/lib/templates/families';

describe('ingredient families', () => {
  it('knows what may stand in for what, and never mixes families', () => {
    expect(familyOf('renga')).toBe('white_fish');
    expect(siblingsOf('renga')).toContain('tilapia');
    expect(siblingsOf('rice')).toContain('pasta');
    expect(slotOf('chicken')).toBe('protein');
    expect(slotOf('spinach')).toBe('veg');
    expect(slotOf('rice')).toBe('starch');
    expect(slotOf('salt')).toBeNull();
  });
});

describe('authored templates fill honestly', () => {
  it('builds a real, schema-valid dish from a thin pick', () => {
    const f = fillFromPicks(new Set(['chicken']), new Set(['chicken']), { servings: 2, mealType: 'lunch' });
    expect(f).not.toBeNull();
    expect(f!.recipe.name).toContain('فراخ');
    expect(f!.recipe.steps.length).toBeGreaterThan(3);
    const plain = { ...f!.recipe } as Record<string, unknown>;
    delete plain.matchStatus;
    expect(aiRecipeSchema.safeParse(plain).success).toBe(true);
  });
  it('names what the cook still needs instead of pretending the dish is complete', () => {
    const f = fillFromPicks(new Set(['chicken', 'zucchini']), new Set(['chicken', 'zucchini']), { servings: 2, mealType: 'lunch' });
    expect(f!.missing.length).toBe(1);
    expect(f!.recipe.optionalAdditions!.length).toBe(1);
    expect(f!.recipe.matchStatus).toBe('needs_small_addition');
  });
  it('never builds a dish whose required part is missing', () => {
    expect(canFill(new Set(['salt', 'oil']), 'lunch')).toBe(false);
    expect(canFill(new Set(['eggs']), 'breakfast')).toBe(true);
    expect(canFill(new Set(['eggs', 'tomato']), 'breakfast')).toBe(true);
  });
  it('uses the authored protein times, not a guess', () => {
    const chicken = fillFromPicks(new Set(['chicken', 'potato']), new Set(['chicken', 'potato']), { servings: 2, mealType: 'lunch' })!;
    const fish = fillFromPicks(new Set(['renga', 'potato']), new Set(['renga', 'potato']), { servings: 2, mealType: 'lunch' })!;
    expect(chicken.recipe.cookTimeMinutes).toBeGreaterThan(fish.recipe.cookTimeMinutes);
  });
});

describe('a lone non-carrier is not a dish', () => {
  it('asks for one more ingredient instead of building around a tomato or a cucumber', () => {
    for (const id of ['tomato', 'cucumber', 'onion', 'parsley']) {
      expect(fillFromPicks(new Set([id]), new Set([id]), { servings: 2, mealType: 'lunch' }), id).toBeNull();
    }
  });
  it('still builds a dish from a carrier on its own', () => {
    // eggs carry a breakfast dish; the rest carry lunch
    expect(fillFromPicks(new Set(['eggs']), new Set(['eggs']), { servings: 2, mealType: 'breakfast' })).not.toBeNull();
    // eggplant alone has no authored template yet (veg-only slot): it stays a gap for the next template batch
    for (const id of ['chicken', 'rice', 'potato', 'lentils', 'pasta']) {
      expect(fillFromPicks(new Set([id]), new Set([id]), { servings: 2, mealType: 'lunch' }), id).not.toBeNull();
    }
  });
});
