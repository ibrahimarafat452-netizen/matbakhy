// Provider output fixtures: Gemini candidates envelope + truncated (max_tokens-cut) JSON.
// Fixtures are synthetic but shaped exactly like the provider payloads the adapters parse.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GeminiProvider } from '../../functions/_lib/providers';
import { normalizeAiOutput } from '@/lib/recipe-engine/normalize';
import { aiOutputSchema } from '@/lib/recipe-engine/schema';
import { ProviderError } from '../../functions/_lib/errors';

const envelope = { recipes: [{ name: 'فراخ بالبطاطس', steps: [{ order: 1, instruction: 'اقطع' }] }] };

const geminiResponse = (text: string) =>
  new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }), { status: 200, headers: { 'content-type': 'application/json' } });

const input = { system: 's', user: 'u', schema: {}, request: {} as never, count: 3, attempt: 1 };

afterEach(() => vi.unstubAllGlobals());

describe('Gemini candidates envelope fixture', () => {
  it('parses candidates[0].content.parts[].text and feeds the normalizer', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => geminiResponse(JSON.stringify(envelope))));
    const p = new GeminiProvider('fake-key', 'gemini-3.8-flash');
    const raw = await p.generateRecipes(input, { signal: AbortSignal.timeout(1000) });
    const out = aiOutputSchema.safeParse(normalizeAiOutput(raw));
    expect(out.success).toBe(true);
    expect(out.success && out.data.recipes[0]).toMatchObject({ name: 'فراخ بالبطاطس' });
  });

  it('joins multi-part text', async () => {
    const multi = new Response(
      JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"recipes": [' }, { text: ']}' }] } }] }),
      { status: 200 },
    );
    vi.stubGlobal('fetch', vi.fn(async () => multi));
    const p = new GeminiProvider('fake-key', 'gemini-3.8-flash');
    await expect(p.generateRecipes(input, { signal: AbortSignal.timeout(1000) })).resolves.toEqual({ recipes: [] });
  });
});

describe('truncated / max_tokens-cut JSON fixture', () => {
  const truncated = '{"recipes": [{"name": "فراخ بالبط';

  it('provider rejects truncated JSON as BAD_OUTPUT, never crashes', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => geminiResponse(truncated)));
    const p = new GeminiProvider('fake-key', 'gemini-3.8-flash');
    const err = await p.generateRecipes(input, { signal: AbortSignal.timeout(1000) }).then(
      () => null,
      (e: unknown) => e,
    );
    expect(err).toBeInstanceOf(ProviderError);
    expect((err as ProviderError).code).toBe('BAD_OUTPUT');
  });

  it('normalizer passes truncated strings through; the envelope schema rejects them', () => {
    const out = normalizeAiOutput(truncated);
    expect(out).toBe(truncated); // no repair invented
    expect(aiOutputSchema.safeParse(out).success).toBe(false);
  });
});
