// Real provider adapters + buildProviders(env). Request shapes follow the providers' public docs but are
// UNVERIFIED against live APIs until the smoke script runs with real keys (see BLOCKERS.md).
// Gemini: generateContent REST, https://ai.google.dev/gemini-api/docs/text-generation and /structured-output
//   (generationConfig.responseMimeType = application/json + responseJsonSchema; legacy endpoint, fully supported).
// Groq: OpenAI-compatible chat completions, https://console.groq.com/docs/structured-outputs
//   (response_format json_schema; strict false so optional fields stay possible).
// Workers AI: account-level OpenAI-compatible endpoint, https://developers.cloudflare.com/workers-ai/configuration/open-ai-compatibility/
import { classifyHttp, classifyWorkersAi } from './classify';
import { ProviderError } from './errors';
import { MockProvider, SimulatedFailProvider } from './mock';
import type { AiInput, AiProvider, Env } from './types';

const asError = (e: unknown, fallback: string): ProviderError => {
  if (e instanceof ProviderError) return e;
  if (e instanceof DOMException && e.name === 'AbortError') return new ProviderError('TIMEOUT', `${fallback} aborted`);
  if (e instanceof Error && e.name === 'AbortError') return new ProviderError('TIMEOUT', `${fallback} aborted`);
  if (e instanceof Error && e.name === 'TimeoutError') return new ProviderError('TIMEOUT', `${fallback} timeout`);
  return new ProviderError('UNAVAILABLE', `${fallback} network/fetch failure`);
};

const parseJson = (text: string, who: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    throw new ProviderError('BAD_OUTPUT', `${who} returned non-JSON`);
  }
};

async function readHttpFailure(provider: string, res: Response): Promise<never> {
  const text = await res.text().catch(() => '');
  throw classifyHttp(provider, res.status, res.headers, text);
}

export class GeminiProvider implements AiProvider {
  readonly name = 'gemini';
  constructor(
    private key: string,
    readonly model: string,
  ) {}
  async generateRecipes(input: AiInput, opts: { signal: AbortSignal }): Promise<unknown> {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.model)}:generateContent`;
    let res: Response;
    try {
      res = await fetch(url, {
        method: 'POST',
        signal: opts.signal,
        headers: { 'content-type': 'application/json', 'x-goog-api-key': this.key },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: input.system }] },
          contents: [{ role: 'user', parts: [{ text: input.user }] }],
          generationConfig: {
            responseMimeType: 'application/json',
            responseJsonSchema: input.schema,
            temperature: 0.7,
            maxOutputTokens: 4096,
          },
        }),
      });
    } catch (e) {
      throw asError(e, 'gemini');
    }
    if (!res.ok) return readHttpFailure('gemini', res);
    interface GeminiBody { candidates?: { content?: { parts?: { text?: string }[] } }[]; promptFeedback?: { blockReason?: string } }
    const body = (await res.json().catch(() => null)) as GeminiBody | null;
    const text = body?.candidates?.[0]?.content?.parts?.map((p) => p?.text ?? '').join('');
    if (!text) throw new ProviderError('BAD_OUTPUT', `gemini empty/blocked (${String(body?.promptFeedback?.blockReason ?? 'no candidates')})`);
    return parseJson(text, 'gemini');
  }
}

/** Shared adapter for OpenAI-compatible endpoints (Groq, Workers AI account endpoint). */
export class OpenAiCompatProvider implements AiProvider {
  constructor(
    readonly name: string,
    private baseUrl: string,
    private key: string,
    readonly model: string,
    private classifier: 'groq' | 'workersai' | 'openrouter',
  ) {}
  async generateRecipes(input: AiInput, opts: { signal: AbortSignal }): Promise<unknown> {
    let res: Response;
    try {
      res = await fetch(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        signal: opts.signal,
        headers: { 'content-type': 'application/json', authorization: `Bearer ${this.key}` },
        body: JSON.stringify({
          model: this.model,
          messages: [
            { role: 'system', content: input.system },
            { role: 'user', content: input.user },
          ],
          response_format: { type: 'json_schema', json_schema: { name: 'loqma_recipes', schema: input.schema, strict: false } },
          temperature: 0.7,
          max_tokens: 4096,
          // gpt-oss is a reasoning model: at default/medium effort a 3-recipe full-schema answer takes
          // 13-30s+ and dies at the budget edge (the production UNAVAILABLEs). Low effort: ~1s Groq, ~8s Workers AI.
          ...(this.classifier === 'openrouter' ? { reasoning: { effort: 'low' } } : { reasoning_effort: 'low' }),
        }),
      });
    } catch (e) {
      throw asError(e, this.name);
    }
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      // Workers AI bodies carry 4-digit codes; when one is found it wins, otherwise fall back to HTTP classification.
      if (this.classifier === 'workersai' && /\b(3\d{3}|5\d{3})\b/.test(text)) throw classifyWorkersAi(text);
      throw classifyHttp(this.classifier, res.status, res.headers, text);
    }
    interface ChatBody { choices?: { message?: { content?: unknown } }[] }
    const body = (await res.json().catch(() => null)) as ChatBody | null;
    const text = body?.choices?.[0]?.message?.content;
    if (typeof text !== 'string' || !text.trim()) throw new ProviderError('BAD_OUTPUT', `${this.name} empty choice`);
    return parseJson(text, this.name);
  }
}

/** Chain order: Groq first (same gpt-oss-20b model as Workers AI but ~2s vs ~8-12s, both at reasoning_effort low), Workers AI second, Gemini last (20 RPD free quota exhausts early daily). Mock only outside production or when nothing is configured. */
export function buildProviders(env: Env): AiProvider[] {
  const out: AiProvider[] = [];
  const isTest = env.APP_ENV === 'test';
  if (env.GROQ_API_KEY && !isTest) out.push(new OpenAiCompatProvider('groq', 'https://api.groq.com/openai/v1', env.GROQ_API_KEY, env.GROQ_MODEL ?? 'openai/gpt-oss-20b', 'groq'));
  if (env.CF_ACCOUNT_ID && env.CF_AI_TOKEN && !isTest)
    out.push(new OpenAiCompatProvider('workersai', `https://api.cloudflare.com/client/v4/accounts/${env.CF_ACCOUNT_ID}/ai/v1`, env.CF_AI_TOKEN, env.WORKERSAI_MODEL ?? '@cf/openai/gpt-oss-20b', 'workersai'));
  // OpenRouter free models (id ending :free): 20 RPM and 50 requests/day until credits are bought (https://openrouter.ai/docs/api-reference/limits). Third pool, after Groq and Workers AI.
  if (env.OPENROUTER_API_KEY && !isTest) out.push(new OpenAiCompatProvider('openrouter', 'https://openrouter.ai/api/v1', env.OPENROUTER_API_KEY, env.OPENROUTER_MODEL ?? 'baidu/ernie-5.5-flash-preview:free', 'openrouter'));
  if (env.GEMINI_API_KEY && !isTest) out.push(new GeminiProvider(env.GEMINI_API_KEY, env.GEMINI_MODEL ?? 'gemini-3.8-flash'));
  // Test-only chain scenarios: browser-visible via the x-mock-scenario header in dev/preview.
  if (isTest && env.MOCK_SCENARIO === 'chain-429')
    return [new SimulatedFailProvider('sim-primary', 'EXHAUSTED'), new SimulatedFailProvider('sim-fallback', 'EXHAUSTED'), new MockProvider('valid', Number(env.MOCK_DELAY_MS) || 0)];
  if (isTest && env.MOCK_SCENARIO === 'chain-down')
    return [new SimulatedFailProvider('sim-primary', 'EXHAUSTED'), new SimulatedFailProvider('sim-fallback', 'UNAVAILABLE')];
  if (isTest || out.length === 0) out.push(new MockProvider(env.MOCK_SCENARIO ?? 'valid', Number(env.MOCK_DELAY_MS) || 0));
  return out;
}
