// Deterministic mock provider for tests and APP_ENV=test/dev. Never used when real keys exist in production,
// and the UI never learns whether output came from it (the UI must not present mock output as real).
// Scenarios (env.MOCK_SCENARIO): valid (default) | forbidden-main | duplicate | malformed | timeout | empty
import { normalizeText } from '../../src/lib/ingredients/normalize';
import type { AiRecipe, GenerateRequest } from '../../src/lib/recipe-engine/schema';
import { ProviderError } from './errors';
import type { AiInput, AiProvider } from './types';

const DISH_ROTATION = ['rice', 'soup', 'fried'] as const;
const STYLE = ['بالصلصة', 'على الطريقة البيتي', 'المحشي'] as const;

const ing = (name: string, type: 'selected' | 'pantry' | 'optional', over: Partial<AiRecipe['ingredients'][number]> = {}) => ({
  name,
  quantity: type === 'pantry' ? null : 1,
  unit: type === 'pantry' ? null : ('piece' as const),
  ingredientType: type,
  optional: type === 'optional',
  ...over,
});

/** Builds request-adaptive valid recipes: names rotate and always dodge excludedRecipeNames. */
export function mockValidRecipes(request: GenerateRequest, count: number): AiRecipe[] {
  const mains = request.ingredients.map((i) => i.name);
  const first = mains[0] ?? 'أكلة';
  const second = mains[1];
  const excluded = new Set(request.excludedRecipeNames.map(normalizeText));
  const out: AiRecipe[] = [];
  for (let i = 0; i < 12 && out.length < count; i++) {
    const name = second && i === 0 ? `${first} مع ${second}` : `${first} ${STYLE[i % STYLE.length]}`;
    if (excluded.has(normalizeText(name))) continue;
    const dishType = DISH_ROTATION[out.length % DISH_ROTATION.length]!;
    out.push({
      name,
      description: `${name} بطريقة سهلة وسريعة.`,
      mealType: request.mealType,
      dishType,
      servings: request.servings,
      prepTimeMinutes: 10,
      cookTimeMinutes: 20,
      totalTimeMinutes: 30,
      difficulty: 'easy',
      ingredients: [
        ...mains.map((m) => ing(m, 'selected', { quantity: 200, unit: 'g' as const })),
        ing('ملح', 'pantry'),
        ing('زيت', 'pantry', { quantity: 2, unit: 'tbsp' as const }),
      ],
      steps: [
        { order: 1, instruction: `جهّز ${first} وقطّعه.` },
        { order: 2, instruction: 'سخّن الزيت وحمّر المكونات لحد ما تستوي.', durationMinutes: 20 },
      ],
      tips: [],
      optionalAdditions: [],
      matchedIngredients: mains,
    });
  }
  return out;
}

export class MockProvider implements AiProvider {
  readonly name = 'mock';
  readonly model = 'mock-fixtures';
  constructor(private scenario: string = 'valid') {}
  async generateRecipes(input: AiInput, opts: { signal: AbortSignal }): Promise<unknown> {
    const { request, count } = input;
    switch (this.scenario) {
      case 'forbidden-main': {
        const rs = mockValidRecipes(request, count).map((r) => ({
          ...r,
          ingredients: [...r.ingredients, ing('لحمة', 'optional')],
          optionalAdditions: ['لحمة'],
        }));
        return { recipes: rs };
      }
      case 'duplicate': {
        const one = mockValidRecipes(request, 1)[0]!;
        return { recipes: Array.from({ length: count }, () => ({ ...one })) };
      }
      case 'malformed':
        return '{ this is not json';
      case 'timeout':
        return new Promise((_, reject) => {
          const t = setTimeout(() => reject(new ProviderError('UNAVAILABLE', 'mock late resolve')), 60_000);
          opts.signal.addEventListener('abort', () => {
            clearTimeout(t);
            reject(new DOMException('Aborted', 'AbortError'));
          });
        });
      case 'empty':
        return { recipes: [], reason: 'المكونات دي مش كفاية نطلع منها أكلة.' };
      default:
        return { recipes: mockValidRecipes(request, count) };
    }
  }
}
