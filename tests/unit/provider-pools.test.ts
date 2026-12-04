// Extra provider pools on the existing keys: default off, named per model, request bodies as measured live.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildProviders } from '../../functions/_lib/providers';
import type { AiInput, Env } from '../../functions/_lib/types';

const base = { APP_ENV: 'production', GROQ_API_KEY: 'g', GEMINI_API_KEY: 'k', CF_ACCOUNT_ID: 'a', CF_AI_TOKEN: 't' } as unknown as Env;
const input = (count: number) => ({ system: 's', user: 'u', schema: { type: 'object' }, request: {}, count, attempt: 1 }) as unknown as AiInput;
afterEach(() => vi.unstubAllGlobals());

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const capture = () => { const bodies: Record<string, any>[] = []; vi.stubGlobal('fetch', vi.fn(async (_u: string, init: RequestInit) => { bodies.push(JSON.parse(String(init.body))); return new Response('{}', { status: 500 }); })); return bodies; };

describe('provider pools', () => {
  it('are off by default: the chain is unchanged', () => {
    expect(buildProviders(base).map((p) => p.name)).toEqual(['groq', 'workersai', 'gemini']);
  });
  it('flags add one entry per model, after their own provider', () => {
    const names = buildProviders({ ...base, GROQ_EXTRA_MODELS: 'openai/gpt-oss-120b', GEMINI_EXTRA_MODELS: 'gemini-3.1-flash-lite' } as Env).map((p) => p.name);
    expect(names).toEqual(['groq', 'groq-gpt-oss-120b', 'workersai', 'gemini', 'gemini-3.1-flash-lite']);
  });
  it('Groq max_tokens: 4096 by default, the flag lowers it for count=1 only', async () => {
    const b = capture();
    await buildProviders(base)[0]!.generateRecipes(input(1), { signal: new AbortController().signal }).catch(() => {});
    await buildProviders({ ...base, GROQ_MAX_TOKENS_ONE: '2500' } as Env)[0]!.generateRecipes(input(1), { signal: new AbortController().signal }).catch(() => {});
    await buildProviders({ ...base, GROQ_MAX_TOKENS_ONE: '2500' } as Env)[0]!.generateRecipes(input(3), { signal: new AbortController().signal }).catch(() => {});
    expect(b.map((x) => x.max_tokens)).toEqual([4096, 2500, 4096]);
  });
  it('extra Gemini models omit responseJsonSchema; the main one keeps it', async () => {
    const b = capture();
    const ps = buildProviders({ ...base, GEMINI_EXTRA_MODELS: 'gemini-3.1-flash-lite' } as Env);
    for (const p of ps.filter((x) => x.name.startsWith('gemini'))) await p.generateRecipes(input(1), { signal: new AbortController().signal }).catch(() => {});
    expect(b[0]!.generationConfig.responseJsonSchema).toBeDefined();
    expect(b[1]!.generationConfig.responseJsonSchema).toBeUndefined();
  });
});

describe('AI_PROVIDERS=mock', () => {
  it('never builds a mock outside test/dev, and honours it inside test', async () => {
    const { buildProviders } = await import('../../functions/_lib/providers');
    // QA round 9: staging answered «سمبوسه» with model mock-fixtures while /api/health said mock:false. A fabricated
    // dish may never reach a cook, so a non-test env gets an empty chain (library-only answers) instead.
    expect(buildProviders({ APP_ENV: 'staging', AI_PROVIDERS: 'mock', GROQ_API_KEY: 'k', ZAI_API_KEY: 'k' } as never)).toHaveLength(0);
    expect(buildProviders({ APP_ENV: 'production', AI_PROVIDERS: 'mock' } as never)).toHaveLength(0);
    const test = buildProviders({ APP_ENV: 'test', AI_PROVIDERS: 'mock' } as never);
    expect(test).toHaveLength(1);
    expect(test[0]!.name).toMatch(/mock/);
    expect(buildProviders({ APP_ENV: 'staging', GROQ_API_KEY: 'k' } as never).map((p) => p.name)).toContain('groq');
  });
  it('a staging deploy with no keys answers from the library, never from a mock', async () => {
    const { buildProviders } = await import('../../functions/_lib/providers');
    expect(buildProviders({ APP_ENV: 'staging' } as never)).toHaveLength(0);
  });
});
