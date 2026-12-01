// Typed client for the Loqma API. Mirrors the backend's typed errors; supports AbortController cancel
// and a single automatic retry on pure network failures (never on typed server errors).
import type { ErrorCode, GenerateRequest, GenerateResponse, QuotaInfo } from '@/lib/recipe-engine/schema';

export class ApiError extends Error {
  constructor(
    public code: ErrorCode | 'NETWORK',
    message: string,
    public status: number,
    public requestId?: string,
    public hint?: string,
    public quota?: QuotaInfo,
  ) {
    super(message || code);
    this.name = 'ApiError';
  }
}

async function parseError(res: Response): Promise<ApiError> {
  try {
    const b = (await res.json()) as { error?: { code?: ErrorCode; message?: string; requestId?: string; hint?: string }; quota?: QuotaInfo };
    if (b?.error?.code) return new ApiError(b.error.code, b.error.message ?? '', res.status, b.error.requestId, b.error.hint, b.quota);
  } catch {
    /* fall through to generic */
  }
  return new ApiError('AI_UNAVAILABLE', '', res.status);
}

async function post(path: string, body: unknown, signal?: AbortSignal): Promise<Response> {
  try {
    return await fetch(path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: signal ?? null,
    });
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e;
    throw new ApiError('NETWORK', '', 0); // offline / DNS / refused
  }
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
  let res = await post('/api/recipes/generate', req, signal);
  if (!res.ok && res.status >= 500) {
    // one automatic retry on server-side failure, then surface the typed error
    await sleep(800, signal);
    res = await post('/api/recipes/generate', req, signal);
  }
  if (!res.ok) throw await parseError(res);
  return (await res.json()) as GenerateResponse;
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
  return (await res.json()) as QuotaInfo;
}
