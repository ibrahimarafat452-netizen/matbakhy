// Deterministic mock provider for tests and APP_ENV=test/dev. Never used when real keys exist in production,
// and the UI never learns whether output came from it (the UI must not present mock output as real).
// Scenarios (env.MOCK_SCENARIO): valid (default) | forbidden-main | duplicate | malformed | timeout | empty
// Chain scenarios (buildProviders, test env only): chain-429 (two simulated providers exhaust, mock
// answers third) | chain-down (all simulated providers fail -> AI_UNAVAILABLE).
import { normalizeText } from '../../src/lib/ingredients/normalize';
import { customId, matchCatalog } from '../../src/lib/ingredients/taxonomy';
import type { AiRecipe, GenerateRequest } from '../../src/lib/recipe-engine/schema';
import { ProviderError } from './errors';
import type { AiInput, AiProvider } from './types';

const DISH_ROTATION = ['rice', 'soup', 'fried', 'stew', 'eggs', 'pasta'] as const;
// Name patterns x mains give enough distinct candidates for many suggest-others rounds.
const PATTERNS = [
  (a: string, b?: string) => (b ? `${a} مع ${b}` : `${a} بالصلصة`),
  (a: string) => `${a} بالصلصة`,
  (a: string) => `${a} على الطريقة البيتي`,
  (a: string) => `طاجن ${a}`,
  (a: string) => `${a} بالفرن`,
  (a: string) => `شوربة ${a}`,
  (a: string) => `${a} مقلي`,
  (a: string) => `${a} بالخضار`,
  (a: string) => `محشي ${a}`,
  (a: string) => `${a} على الفحم`,
  (a: string) => `فتة ${a}`,
  (a: string, b?: string) => (b ? `طاجن ${a} و${b}` : `${a} بالخلطة`),
] as const;

const ing = (name: string, type: 'selected' | 'pantry' | 'optional', over: Partial<AiRecipe['ingredients'][number]> = {}) => ({
  name,
  quantity: type === 'pantry' ? null : 1,
  unit: type === 'pantry' ? null : ('piece' as const),
  ingredientType: type,
  core: type === 'selected',
  optional: type === 'optional',
  ...over,
});

/** Builds request-adaptive valid recipes: names rotate and always dodge excludedRecipeNames. */
export function mockValidRecipes(request: GenerateRequest, count: number): AiRecipe[] {
  const mains = request.ingredients.map((i) => i.name);
  const excluded = new Set(request.excludedRecipeNames.map(normalizeText));
  const candidates: string[] = [];
  for (const m of mains.length ? mains : ['أكلة']) {
    const b = mains.find((x) => x !== m);
    for (const p of PATTERNS) candidates.push(p(m, b));
  }
  const out: AiRecipe[] = [];
  const seen = new Set<string>();
  for (const name of candidates) {
    if (out.length >= count) break;
    const norm = normalizeText(name);
    if (excluded.has(norm) || seen.has(norm)) continue;
    seen.add(norm);
    const first = name.split(' ')[0] ?? name;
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
        // pantry staples only when the client says the user has them (Settings -> مكونات البيت)
        ...(['ملح', 'زيت'] as const)
          .filter((n) => request.pantryIngredients.some((p) => normalizeText(p) === normalizeText(n)))
          .map((n) => ing(n, 'pantry', n === 'زيت' ? { quantity: 2, unit: 'tbsp' as const } : {})),
      ],
      steps: [
        { order: 1, instruction: `جهّز ${first} وقطّعه.`, durationMinutes: 5 },
        { order: 2, instruction: 'سخّن الزيت وحمّر المكونات لحد ما تستوي.', durationMinutes: 20 },
      ],
      tips: [],
      optionalAdditions: [],
      matchedIngredients: mains.map((n) => matchCatalog(n)?.id ?? customId(n)), // contract v1.1: ids (the engine recomputes this anyway)
    });
  }
  return out;
}

/** Test-only provider that always fails with one fixed error. Used to exercise the failover chain in a browser. */
export class SimulatedFailProvider implements AiProvider {
  readonly model = 'sim-fail';
  constructor(readonly name: string, private code: ProviderError['code']) {}
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  async generateRecipes(_input: AiInput, _opts: { signal: AbortSignal }): Promise<unknown> {
    throw new ProviderError(this.code, `${this.name} simulated ${this.code}`);
  }
}

export class MockProvider implements AiProvider {
  readonly name = 'mock';
  readonly model = 'mock-fixtures';
  // delayMs: deterministic latency for e2e (loading/skeleton states are otherwise too fast to assert).
  constructor(private scenario: string = 'valid', private delayMs = 0) {}
  async generateRecipes(input: AiInput, opts: { signal: AbortSignal }): Promise<unknown> {
    if (this.delayMs && this.scenario !== 'timeout') await new Promise((r) => setTimeout(r, this.delayMs));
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
