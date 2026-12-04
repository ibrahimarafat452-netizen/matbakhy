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
  constructor(
    private key: string,
    readonly model: string,
    readonly name = 'gemini',
    /** false: do not send responseJsonSchema (the lite models reject our schema as "too many states"); the prompt and the strict validator carry the shape. */
    private useSchema = true,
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
            ...(this.useSchema ? { responseJsonSchema: input.schema } : {}),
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
    private classifier: 'groq' | 'workersai' | 'openrouter' | 'zai',
    /** Ceiling for a count=1 answer (observed 700 to 1,250 completion tokens). Groq counts the requested ceiling against its 8K tokens-per-minute bucket, so a lower one lets more calls through. Unset keeps 4096. */
    private maxTokensOne?: number,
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
          // Groq's constrained decoder 400s on our schema (measured 2026-12-02: "Failed to validate JSON" on the
          // production chainlog; plain JSON mode answers in ~1.6s with valid output). Prompt + validator carry it.
          // Z.ai GLM: json_object mode + thinking disabled measured valid 2026-12-02 (scripts/zai-quality-test.mjs);
          // its json_schema support is unproven, so it gets the plain mode too.
          ...(this.classifier === 'groq' ? {} : this.classifier === 'zai' ? { response_format: { type: 'json_object' } } : { response_format: { type: 'json_schema', json_schema: { name: 'loqma_recipes', schema: input.schema, strict: false } } }),
          temperature: 0.7,
          max_tokens: input.count === 1 && this.maxTokensOne ? this.maxTokensOne : 4096,
          // gpt-oss is a reasoning model: at default/medium effort a 3-recipe full-schema answer takes
          // 13-30s+ and dies at the budget edge (the production UNAVAILABLEs). Low effort: ~1s Groq, ~8s Workers AI.
          ...(this.classifier === 'openrouter' ? { reasoning: { effort: 'low' } } : this.classifier === 'zai' ? { thinking: { type: 'disabled' } } : { reasoning_effort: 'low' }),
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
const csv = (v?: string): string[] => (v ?? '').split(',').map((x) => x.trim()).filter(Boolean);

export function buildProviders(env: Env): AiProvider[] {
  const out: AiProvider[] = [];
  const isTest = env.APP_ENV === 'test';
  // Staging default (main 10:51): explicit mock, so a missing/throttled provider key can never take the path down. AI_PROVIDERS=live opts into the real chain.
  // Production NEVER gets a mock: a mock dish is a fabricated recipe, and no generated dish may reach a user. With no real
  // provider configured in production the chain is empty and the caller falls back to the library.
  // A mock dish is a fabricated recipe, so a mock provider may exist only where no cook can see it: vitest and the
  // local vite dev/preview server (both APP_ENV=test). Staging and production NEVER build one, whatever AI_PROVIDERS
  // says - QA round 9 got «سمبوسه» answered by model "mock-fixtures" on staging while /api/health reported mock:false.
  // Outside test/dev an empty chain means library-only answers, never a mock.
  const mockAllowed = isTest || env.APP_ENV === 'dev';
  if (env.AI_PROVIDERS === 'mock') {
    if (!mockAllowed) { console.error(`refusing mock providers in ${env.APP_ENV ?? 'unknown'}: library only`); return []; }
    return [new MockProvider(env.MOCK_SCENARIO ?? 'valid', Number(env.MOCK_DELAY_MS) || 0)];
  }
  if (env.GROQ_API_KEY && !isTest) out.push(new OpenAiCompatProvider('groq', 'https://api.groq.com/openai/v1', env.GROQ_API_KEY, env.GROQ_MODEL ?? 'openai/gpt-oss-20b', 'groq', Number(env.GROQ_MAX_TOKENS_ONE) || undefined));
  // Extra Groq models on the SAME key: each model has its own RPD/TPD pool (https://console.groq.com/docs/rate-limits). Default off.
  // Example: GROQ_EXTRA_MODELS="openai/gpt-oss-120b". gpt-oss models take reasoning_effort; other ids are used as given.
  if (env.GROQ_API_KEY && !isTest)
    for (const m of csv(env.GROQ_EXTRA_MODELS)) out.push(new OpenAiCompatProvider(`groq-${m.split('/').pop()}`, 'https://api.groq.com/openai/v1', env.GROQ_API_KEY, m, 'groq', Number(env.GROQ_MAX_TOKENS_ONE) || undefined));
  if (env.CF_ACCOUNT_ID && env.CF_AI_TOKEN && !isTest)
    out.push(new OpenAiCompatProvider('workersai', `https://api.cloudflare.com/client/v4/accounts/${env.CF_ACCOUNT_ID}/ai/v1`, env.CF_AI_TOKEN, env.WORKERSAI_MODEL ?? '@cf/openai/gpt-oss-20b', 'workersai'));
  // OpenRouter free models (id ending :free): 20 RPM and 50 requests/day until credits are bought (https://openrouter.ai/docs/api-reference/limits). Third pool, after Groq and Workers AI.
  if (env.OPENROUTER_API_KEY && !isTest) out.push(new OpenAiCompatProvider('openrouter', 'https://openrouter.ai/api/v1', env.OPENROUTER_API_KEY, env.OPENROUTER_MODEL ?? 'baidu/ernie-5.5-flash-preview:free', 'openrouter'));
  // Z.ai GLM free tier (owner's key, staging test 2026-12-02): valid Egyptian JSON but a heavily throttled pool
  // (mostly 429s within ~250ms). Fourth slot, after OpenRouter, before Gemini.
  if (env.ZAI_API_KEY && !isTest) out.push(new OpenAiCompatProvider('zai', 'https://api.z.ai/api/paas/v4', env.ZAI_API_KEY, env.ZAI_MODEL ?? 'glm-4.7-flash', 'zai'));
  if (env.GEMINI_API_KEY && !isTest) out.push(new GeminiProvider(env.GEMINI_API_KEY, env.GEMINI_MODEL ?? 'gemini-3.8-flash'));
  // Extra Gemini models on the SAME key, sent without responseJsonSchema (lite models reject it). Separate free pool per model. Default off.
  if (env.GEMINI_API_KEY && !isTest)
    for (const m of csv(env.GEMINI_EXTRA_MODELS)) out.push(new GeminiProvider(env.GEMINI_API_KEY, m, `gemini-${m.replace(/^gemini-/, '')}`, false));
  // Test-only chain scenarios: browser-visible via the x-mock-scenario header in dev/preview.
  if (isTest && env.MOCK_SCENARIO === 'chain-429')
    return [new SimulatedFailProvider('sim-primary', 'EXHAUSTED'), new SimulatedFailProvider('sim-fallback', 'EXHAUSTED'), new MockProvider('valid', Number(env.MOCK_DELAY_MS) || 0)];
  if (isTest && env.MOCK_SCENARIO === 'chain-down')
    return [new SimulatedFailProvider('sim-primary', 'EXHAUSTED'), new SimulatedFailProvider('sim-fallback', 'UNAVAILABLE')];
  if (isTest) out.push(new MockProvider(env.MOCK_SCENARIO ?? 'valid', Number(env.MOCK_DELAY_MS) || 0));
  else if (out.length === 0 && mockAllowed) out.push(new MockProvider(env.MOCK_SCENARIO ?? 'valid', Number(env.MOCK_DELAY_MS) || 0));
  else if (out.length === 0) console.error(`${env.APP_ENV ?? 'unknown'} has no AI provider configured: library-only answers`);
  return out;
}
