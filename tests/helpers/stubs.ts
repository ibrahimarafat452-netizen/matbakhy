import type { AiInput, AiProvider } from '../../functions/_lib/types';
import type { GenerateRequest } from '../../src/lib/recipe-engine/schema';

type Step = (input: AiInput, opts: { signal: AbortSignal }) => unknown | Promise<unknown>;

/** A scripted provider: each call runs the next script step (the last one repeats). */
export class StubProvider implements AiProvider {
  calls = 0;
  inputs: AiInput[] = [];
  constructor(
    readonly name: string,
    readonly model: string,
    private script: Step[],
  ) {}
  async generateRecipes(input: AiInput, opts: { signal: AbortSignal }): Promise<unknown> {
    const step = this.script[Math.min(this.calls, this.script.length - 1)]!;
    this.calls += 1;
    this.inputs.push(input);
    return step(input, opts);
  }
}

export const validBody = (over: Record<string, unknown> = {}) => ({
  ingredients: [{ name: 'فراخ' }, { name: 'رز' }, { name: 'بصل' }],
  pantryIngredients: [],
  mealType: 'lunch',
  servings: 2,
  preferences: { light: false, quick: false, difficulty: 'any' },
  excludedRecipeNames: [],
  count: 3,
  ...over,
});

export const postGenerate = (body: unknown, headers: Record<string, string> = {}) =>
  new Request('https://loqma.test/api/recipes/generate', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'https://loqma.pages.dev', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });

/** Pulls the loqma_did cookie value out of a response's set-cookie header. */
export const cookieFrom = (res: Response): string => {
  const sc = res.headers.get('set-cookie') ?? '';
  const m = sc.match(/loqma_did=([^;]+)/);
  if (!m) throw new Error('no device cookie on response');
  return `loqma_did=${m[1]}`;
};

/** Hangs until the abort signal fires (a provider that never answers in time). */
export const hanging = (_input: AiInput, opts: { signal: AbortSignal }) =>
  new Promise<unknown>((_, reject) => {
    const t = setTimeout(() => reject(new Error('late')), 60_000);
    opts.signal.addEventListener('abort', () => {
      clearTimeout(t);
      reject(new DOMException('Aborted', 'AbortError'));
    });
  });

export type { GenerateRequest };
