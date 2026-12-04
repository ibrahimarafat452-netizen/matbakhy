// Provider error classification:
//   EXHAUSTED   daily quota used up -> park the provider until its reset (all users), next provider serves
//   RATE_LIMIT  per-minute throttle -> short cooldown
//   UNAVAILABLE transient (5xx, network, capacity) -> one retry on the same provider, then next provider
//   CONFIG      bad key / model retired / billing precondition -> park for an hour, owner must act
//   BAD_INPUT   our request was rejected -> provider health untouched
// Sources: https://ai.google.dev/gemini-api/docs/rate-limits (RPD resets at midnight Pacific), https://ai.google.dev/gemini-api/docs/troubleshooting,
// https://console.groq.com/docs/rate-limits and /docs/errors, https://developers.cloudflare.com/workers-ai/platform/errors/ (3036 daily neurons, 3040 capacity).
// The Gemini error JSON shape follows the documented google.rpc shape; it is NOT yet confirmed with live responses.
import { ProviderError } from './errors';

const MIN = 60_000, HOUR = 3_600_000;
export const nextUtcMidnightMs = (now: number) => { const d = new Date(now); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1) - now; };
export function nextPacificMidnightMs(now: number): number {
  const f = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date(now));
  const g = (t: string) => Number(f.find((p) => p.type === t)?.value ?? 0) % 24;
  return 24 * HOUR - ((g('hour') * 60 + g('minute')) * 60 + g('second')) * 1000;
}
export function parseDurationMs(s: unknown): number | undefined {
  if (typeof s !== 'string') return undefined;
  let t = 0, any = false;
  for (const m of s.matchAll(/(\d+(?:\.\d+)?)(ms|h|m|s)/g)) { any = true; t += Number(m[1]) * ({ ms: 1, s: 1000, m: MIN, h: HOUR } as Record<string, number>)[m[2]!]!; }
  return any ? Math.round(t) : undefined;
}
const retryAfter = (h?: Headers) => { const v = h?.get('retry-after'); const n = v == null ? NaN : Number(v); return Number.isFinite(n) ? n * 1000 : undefined; };
interface ErrorBody { error?: { message?: unknown; status?: string; details?: { '@type'?: string; retryDelay?: string }[] }; message?: unknown }
const parse = (t: string): ErrorBody | null => { try { return JSON.parse(t) as ErrorBody; } catch { return null; } };
const DAILY = /per\s*day|daily|\b(RPD|TPD)\b|PerDay/i;

export function classifyHttp(provider: string, status: number, headers: Headers | undefined, bodyText: string, now = Date.now()): ProviderError {
  const body = parse(bodyText);
  const msg = String(body?.error?.message ?? body?.message ?? '');
  const details = JSON.stringify(body?.error?.details ?? '');
  if (status === 429) {
    if (provider === 'gemini') {
      const retry = parseDurationMs(body?.error?.details?.find?.((d) => /RetryInfo/.test(d['@type'] || ''))?.retryDelay) ?? retryAfter(headers);
      if (DAILY.test(details) || DAILY.test(msg)) return new ProviderError('EXHAUSTED', 'gemini daily quota', nextPacificMidnightMs(now));
      return new ProviderError('RATE_LIMIT', 'gemini rate limit', retry ?? MIN);
    }
    if (provider === 'groq') {
      const remaining = headers?.get('x-ratelimit-remaining-requests');
      if ((remaining != null && Number(remaining) === 0) || DAILY.test(msg)) return new ProviderError('EXHAUSTED', 'groq daily limit', Math.max(retryAfter(headers) ?? 0, parseDurationMs(headers?.get('x-ratelimit-reset-requests')) ?? 0) || 30 * MIN); // retry-after is the authoritative wait for a daily (TPD/RPD) 429; the reset-requests header alone parked a TPD-exhausted model for only ~3 min
      return new ProviderError('RATE_LIMIT', 'groq rate limit', retryAfter(headers) ?? MIN);
    }
    if (DAILY.test(msg) || (provider === 'openrouter' && /per[-\s]*day|daily/i.test(msg + bodyText))) return new ProviderError('EXHAUSTED', `${provider} daily limit`, nextUtcMidnightMs(now)); // OpenRouter free-model limits reset on the UTC day
    return new ProviderError('RATE_LIMIT', `${provider} 429`, retryAfter(headers) ?? MIN);
  }
  if (status === 400 && (body?.error?.status === 'FAILED_PRECONDITION' || /location is not supported|API key not valid|API_KEY_INVALID|API key expired|key.*(invalid|revoked)|billing.*(required|enabled)/i.test(msg + details)))
    return new ProviderError('CONFIG', `${provider} 400 key/region/precondition`, HOUR);
  if (status === 402) return new ProviderError('EXHAUSTED', `${provider} 402 credits/quota`, HOUR);
  if (status === 401 || status === 403) return new ProviderError('CONFIG', `${provider} ${status} key/project/permission`, HOUR);
  if (status === 404) return new ProviderError('CONFIG', `${provider} 404 model not found/retired`, HOUR);
  if (status === 408 || status === 498 || status >= 500) return new ProviderError('UNAVAILABLE', `${provider} ${status}`);
  return new ProviderError('BAD_INPUT', `${provider} ${status}`);
}

export function classifyWorkersAi(e: unknown, now = Date.now()): ProviderError {
  const m = String((e as Error)?.message ?? e ?? '');
  const code = (m.match(/\b(3\d{3}|5\d{3})\b/) ?? [])[1];
  if (code === '3036') return new ProviderError('EXHAUSTED', 'workersai daily neurons (3036)', nextUtcMidnightMs(now));
  if (code === '3040') return new ProviderError('UNAVAILABLE', 'workersai capacity (3040)');
  if (code === '5016') return new ProviderError('CONFIG', 'workersai: model license not accepted on the account (5016)', HOUR); // never auto-accept
  if (code === '5028') return new ProviderError('CONFIG', 'workersai: model deprecated (5028)', HOUR);
  if (code === '5035') return new ProviderError('CONFIG', 'workersai: model needs paid plan (5035)', HOUR);
  if (code === '3007' || code === '3008') return new ProviderError('UNAVAILABLE', 'workersai timeout');
  if (code === '3006') return new ProviderError('BAD_INPUT', 'workersai request too large (3006)');
  if (!code && /daily free allocation|neurons/i.test(m)) return new ProviderError('EXHAUSTED', 'workersai daily neurons', nextUtcMidnightMs(now));
  if (/429|rate limit/i.test(m)) return new ProviderError('RATE_LIMIT', 'workersai 429', MIN);
  return new ProviderError('UNAVAILABLE', 'workersai');
}
