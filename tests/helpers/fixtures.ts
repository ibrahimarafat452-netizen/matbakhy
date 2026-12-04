import type { AiRecipe, GenerateRequest } from '../../src/lib/recipe-engine/schema';

export const req = (over: Partial<GenerateRequest> = {}): GenerateRequest => ({
  ingredients: [{ name: 'فراخ' }, { name: 'رز' }, { name: 'بصل' }],
  pantryIngredients: [],
  mealType: 'lunch',
  servings: 2,
  preferences: { healthy: false, quick: false },
  excludedRecipeNames: [],
  count: 3,
  ...over,
});

export const recipe = (over: Partial<AiRecipe> = {}): AiRecipe => ({
  name: 'رز بالفراخ',
  description: 'رز وفراخ في طبق واحد.',
  mealType: 'lunch',
  dishType: 'rice',
  servings: 2,
  prepTimeMinutes: 10,
  cookTimeMinutes: 25,
  totalTimeMinutes: 35,
  difficulty: 'easy',
  ingredients: [
    { name: 'فراخ', quantity: 300, unit: 'g', ingredientType: 'selected', core: true, optional: false },
    { name: 'رز', quantity: 1, unit: 'cup', ingredientType: 'selected', core: true, optional: false },
    { name: 'بصل', quantity: 1, unit: 'piece', ingredientType: 'selected', core: true, optional: false },
    { name: 'ملح', quantity: null, unit: null, ingredientType: 'pantry', core: false, optional: false },
    { name: 'زيت', quantity: 2, unit: 'tbsp', ingredientType: 'pantry', core: false, optional: false },
  ],
  steps: [
    { order: 1, instruction: 'قطّع الفراخ وحمّرها في الزيت.' },
    { order: 2, instruction: 'ضيف الرز والميّة وسيبه يستوي.', durationMinutes: 20 },
  ],
  tips: [],
  optionalAdditions: [],
  matchedIngredients: ['فراخ', 'رز', 'بصل'],
  ...over,
});

/** Three different valid recipes for req() (different dish types, different ingredient sets). */
export const threeValid = (): AiRecipe[] => [
  recipe(),
  recipe({
    name: 'شوربة فراخ',
    dishType: 'soup',
    ingredients: [
      { name: 'فراخ', quantity: 250, unit: 'g', ingredientType: 'selected', core: true, optional: false },
      { name: 'بصل', quantity: 1, unit: 'piece', ingredientType: 'selected', core: true, optional: false },
      { name: 'ملح', quantity: null, unit: null, ingredientType: 'pantry', core: false, optional: false },
    ],
  }),
  recipe({
    name: 'فراخ مقلية',
    dishType: 'fried',
    ingredients: [
      { name: 'فراخ', quantity: 400, unit: 'g', ingredientType: 'selected', core: true, optional: false },
      { name: 'ملح', quantity: null, unit: null, ingredientType: 'pantry', core: false, optional: false },
      { name: 'زيت', quantity: 4, unit: 'tbsp', ingredientType: 'pantry', core: false, optional: false },
      { name: 'كمون', quantity: 1, unit: 'tsp', ingredientType: 'pantry', core: false, optional: false },
    ],
  }),
];
