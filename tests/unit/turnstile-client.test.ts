import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Client-side Turnstile wiring: every generate attempt carries a fresh single-use token,
// CHALLENGE_REQUIRED triggers exactly one reset+fresh-token retry, typed errors otherwise pass through.

let tokenSeq = 0;
vi.mock('@/lib/turnstile', () => ({
  turnstileEnabled: true,
  getTurnstileToken: vi.fn(async () => `token-${++tokenSeq}`),
  resetTurnstile: vi.fn(),
}));

import { generateRecipes, ApiError } from '@/lib/api/client';
import { getTurnstileToken, resetTurnstile } from '@/lib/turnstile';

const okRes = () => ({
  ok: true,
  status: 200,
  json: async () => ({ recipes: [], metadata: { model: 'mock', attempts: 1, requestId: 'r1' }, quota: { limit: 5, remaining: 4, used: 1, resetAt: 0 } }),
  clone() { return this; },
});
const errRes = (status: number, code: string) => ({
  ok: false,
  status,
  json: async () => ({ error: { code, message: code } }),
  clone() { return this; },
});

const req = {
  ingredients: [{ id: 'chicken', nameAr: 'فراخ', role: 'main' as const }],
  servings: 2,
  mealType: 'lunch' as const,
  difficulty: 'any' as const,
  light: false,
  within30: false,
  previousNames: [],
};

describe('generateRecipes Turnstile flow', () => {
  beforeEach(() => {
    tokenSeq = 0;
    vi.clearAllMocks();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('sends a fresh x-turnstile-token on the attempt', async () => {
    const fetchMock = vi.fn(async () => okRes());
    vi.stubGlobal('fetch', fetchMock);
    await generateRecipes(req as never);
    expect(getTurnstileToken).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(((fetchMock.mock.calls[0] as unknown[])[1] as RequestInit).headers).toMatchObject({ 'x-turnstile-token': 'token-1' });
  });

  it('on CHALLENGE_REQUIRED resets the widget and retries once with a fresh token', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(errRes(403, 'CHALLENGE_REQUIRED')).mockResolvedValueOnce(okRes());
    vi.stubGlobal('fetch', fetchMock);
    const out = await generateRecipes(req as never);
    expect(out.metadata.requestId).toBe('r1');
    expect(resetTurnstile).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(((fetchMock.mock.calls[0] as unknown[])[1] as RequestInit).headers).toMatchObject({ 'x-turnstile-token': 'token-1' });
    expect(((fetchMock.mock.calls[1] as unknown[])[1] as RequestInit).headers).toMatchObject({ 'x-turnstile-token': 'token-2' });
  });

  it('a second CHALLENGE_REQUIRED surfaces the typed error (no infinite loop)', async () => {
    const fetchMock = vi.fn(async () => errRes(403, 'CHALLENGE_REQUIRED'));
    vi.stubGlobal('fetch', fetchMock);
    await expect(generateRecipes(req as never)).rejects.toMatchObject({ code: 'CHALLENGE_REQUIRED', status: 403 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('non-challenge 4xx does not retry', async () => {
    const fetchMock = vi.fn(async () => errRes(429, 'RATE_LIMITED'));
    vi.stubGlobal('fetch', fetchMock);
    await expect(generateRecipes(req as never)).rejects.toBeInstanceOf(ApiError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(resetTurnstile).not.toHaveBeenCalled();
  });
});
