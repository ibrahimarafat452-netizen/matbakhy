// Response helpers: security headers, CORS restricted to the app origin, typed error bodies.
// All user-facing error text comes from the single strings module (Egyptian Arabic).
import { t } from '../../src/lib/strings';
import type { ApiError, ErrorCode, QuotaInfo, RateLimitReason } from './engine';
import type { Env } from './types';

export function securityHeaders(): Record<string, string> {
  return {
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer',
    'cache-control': 'no-store',
  };
}

export function corsHeaders(env: Env, request: Request): Record<string, string> {
  const origin = request.headers.get('origin');
  const allowed = env.ALLOWED_ORIGIN;
  if (origin && allowed && origin === allowed) {
    return {
      'access-control-allow-origin': origin,
      vary: 'origin',
    };
  }
  return {};
}

export function json(body: unknown, status: number, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', ...securityHeaders(), ...headers },
  });
}

export function apiError(
  code: ErrorCode,
  requestId: string,
  status: number,
  extra: { hint?: string; quota?: QuotaInfo; reason?: RateLimitReason; headers?: Record<string, string> } = {},
): Response {
  const body: ApiError = { error: { code, message: t.api.errors[code], requestId, ...(extra.hint ? { hint: extra.hint } : {}), ...(extra.reason ? { reason: extra.reason } : {}) }, ...(extra.quota ? { quota: extra.quota } : {}) };
  return json(body, status, extra.headers);
}

/** Request ID for logs: short, random, safe to log. */
export const newRequestId = () => crypto.randomUUID().slice(0, 8);

/**
 * Structured log line. NEVER log prompts, recipe text, ingredient names, keys or cookie values:
 * codes, counts, ids and timings only (no user strings).
 */
export function log(event: string, fields: Record<string, string | number | boolean | undefined>): void {
  const clean: Record<string, string | number | boolean> = {};
  for (const [k, v] of Object.entries(fields)) if (v !== undefined) clean[k] = v;
  console.log(JSON.stringify({ event, ...clean }));
}
