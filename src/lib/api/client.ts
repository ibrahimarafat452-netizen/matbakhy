// Typed client for the Loqma API. Mirrors the backend's typed errors; supports AbortController cancel
// and a single automatic retry on pure network failures (never on typed server errors).
import type { ErrorCode, GenerateRequest, GenerateResponse, QuotaInfo, RateLimitReason } from '@/lib/recipe-engine/schema';
import { getTurnstileLastError, getTurnstileToken, resetTurnstile, takeReadyToken, turnstileEnabled } from '@/lib/turnstile';
import { ev } from '@/lib/ev';

export class ApiError extends Error {
  constructor(
    public code: ErrorCode | 'NETWORK',
    message: string,
    public status: number,
    public requestId?: string,
    public hint?: string,
    public quota?: QuotaInfo,
    public reason?: RateLimitReason,
  ) {
    super(message || code);
    this.name = 'ApiError';
  }
}

async function parseError(res: Response): Promise<ApiError> {
  try {
    const b = (await res.json()) as { error?: { code?: ErrorCode; message?: string; requestId?: string; hint?: string; reason?: RateLimitReason }; quota?: QuotaInfo };
    if (b?.error?.code) return new ApiError(b.error.code, b.error.message ?? '', res.status, b.error.requestId, b.error.hint, b.quota, b.error.reason);
  } catch {
    /* fall through to generic */
  }
  return new ApiError('AI_UNAVAILABLE', '', res.status);
}

async function post(path: string, body: unknown, signal?: AbortSignal, turnstileToken?: string | null): Promise<Response> {
  // R9: a hung request must end. 30 s total; the caller's own abort still wins and stays an AbortError.
  const timer = new AbortController();
  const tid = setTimeout(() => timer.abort(), 30000);
  const onAbort = () => timer.abort();
  signal?.addEventListener('abort', onAbort);
  try {
    return await fetch(path, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(turnstileToken ? { 'x-turnstile-token': turnstileToken } : turnstileEnabled && getTurnstileLastError() ? { 'x-turnstile-diag': getTurnstileLastError()! } : {}),
      },
      body: JSON.stringify(body),
      signal: timer.signal,
    });
  } catch {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    throw new ApiError('NETWORK', '', 0); // offline / DNS / refused / timed out
  } finally {
    clearTimeout(tid);
    signal?.removeEventListener('abort', onAbort);
  }
}

/** «في غلطة؟» (owner 6:45 AM): a problem report about a recipe. Stored internally, never shown back. */
export async function reportProblem(input: { recipeId: string; recipeName: string; text: string }): Promise<void> {
  const res = await post('/api/report', input);
  if (!res.ok) throw await parseError(res);
}

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => {
      clearTimeout(t);
      reject(new DOMException('Aborted', 'AbortError'));
    });
  });

export async function generateRecipes(req: GenerateRequest, signal?: AbortSignal): Promise<GenerateResponse> {
  // main 2026-12-16 (chatevent-01M9ZKVR0M0000000000000000, Ibrahim via main): the request never waits for a token any
  // more. It leaves at once with a prefetched token if one is ready, otherwise with none; the server answers the library
  // paths without one, and only a 403 CHALLENGE_REQUIRED asks for the visible check. Server-side protection is unchanged.
  let res = await post('/api/recipes/generate', req, signal, turnstileEnabled ? takeReadyToken() : null);
  if (!res.ok && res.status === 403 && turnstileEnabled) {
    // CHALLENGE_REQUIRED: the AI path needs the check. Mint it now (the card is allowed, capped at 25s) and retry once.
    const err = await parseError(res.clone());
    if (err.code === 'CHALLENGE_REQUIRED') {
      resetTurnstile();
      const minted = await getTurnstileToken();
      if (minted) res = await post('/api/recipes/generate', req, signal, minted);
    }
  }
  if (!res.ok && res.status >= 500) {
    // one automatic retry on server-side failure, then surface the typed error
    await sleep(800, signal);
    res = await post('/api/recipes/generate', req, signal, turnstileEnabled ? takeReadyToken() : null);
  }
  // 404/405 from the host means no function is serving this path at all (measured 2026-12-05: POST /api/recipes/generate
  // answered a bare 405 with an empty body while the Workers incident was on). That is a missing server, not a refusal:
  // treat it like a dropped connection so the library on the phone answers instead of the error screen.
  if (res.status === 404 || res.status === 405) throw new ApiError('NETWORK', '', res.status);
  if (!res.ok) throw await parseError(res);
  ev('generate');
  // A 200 that is not JSON means the request never reached our function: the host answered with the app shell (measured
  // 2026-12-05 during the Workers incident: /api/recipes/generate answered 200 text/html). That is "no server", not a
  // broken answer - it must fall back to the library on the phone like a dropped connection does, instead of the error
  // screen. Without this a user with no API at all saw «حصلت مشكلة» over an empty results page.
  try {
    return (await res.json()) as GenerateResponse;
  } catch {
    throw new ApiError('NETWORK', '', 0);
  }
}

export async function getQuota(signal?: AbortSignal): Promise<QuotaInfo> {
  let res: Response;
  try {
    res = await fetch('/api/quota', { signal: signal ?? null });
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e;
    throw new ApiError('NETWORK', '', 0);
  }
  if (!res.ok) throw await parseError(res);
  try {
    return (await res.json()) as QuotaInfo;
  } catch {
    throw new ApiError('NETWORK', '', 0);
  }
}
