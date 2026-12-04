import { describe, expect, it } from 'vitest';
import { classifyHttp, classifyWorkersAi, nextUtcMidnightMs, parseDurationMs } from '../../functions/_lib/classify';

const h = (o: Record<string, string>) => new Headers(o);
const DAY = 24 * 3_600_000;

describe('parseDurationMs', () => {
  it('parses google-style durations', () => {
    expect(parseDurationMs('7.66s')).toBe(7660);
    expect(parseDurationMs('2m59.56s')).toBe(179_560);
    expect(parseDurationMs('1h2m')).toBe(3_720_000);
    expect(parseDurationMs('250ms')).toBe(250);
    expect(parseDurationMs('garbage')).toBeUndefined();
    expect(parseDurationMs(undefined)).toBeUndefined();
  });
});

describe('classifyHttp', () => {
  it('gemini 429 with daily quota wording -> EXHAUSTED until Pacific midnight', () => {
    const body = JSON.stringify({ error: { message: 'Quota exceeded', details: [{ '@type': 'type.googleapis.com/google.rpc.QuotaFailure', violations: [{ quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier' }] }] } });
    const e = classifyHttp('gemini', 429, h({}), body);
    expect(e.code).toBe('EXHAUSTED');
    expect(e.retryAfterMs).toBeGreaterThan(0);
    expect(e.retryAfterMs!).toBeLessThanOrEqual(DAY);
  });
  it('gemini 429 with only a RetryInfo delay -> RATE_LIMIT with that delay', () => {
    const body = JSON.stringify({ error: { message: 'Too many requests', details: [{ '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay: '7.66s' }] } });
    const e = classifyHttp('gemini', 429, h({}), body);
    expect(e.code).toBe('RATE_LIMIT');
    expect(e.retryAfterMs).toBe(7660);
  });
  it('groq 429 with requests-remaining 0 -> EXHAUSTED using the reset header', () => {
    const e = classifyHttp('groq', 429, h({ 'x-ratelimit-remaining-requests': '0', 'x-ratelimit-reset-requests': '2m30s' }), '{}');
    expect(e.code).toBe('EXHAUSTED');
    expect(e.retryAfterMs).toBe(150_000);
  });
  it('groq 429 without daily signals -> RATE_LIMIT honoring retry-after', () => {
    const e = classifyHttp('groq', 429, h({ 'retry-after': '2', 'x-ratelimit-remaining-requests': '40' }), '{}');
    expect(e.code).toBe('RATE_LIMIT');
    expect(e.retryAfterMs).toBe(2000);
  });
  it('generic 429 with daily wording -> EXHAUSTED until UTC midnight', () => {
    const e = classifyHttp('workersai', 429, h({}), JSON.stringify({ error: { message: 'daily limit reached' } }));
    expect(e.code).toBe('EXHAUSTED');
    expect(e.retryAfterMs).toBeLessThanOrEqual(DAY);
  });
  it('auth and model problems are CONFIG, credits are EXHAUSTED', () => {
    expect(classifyHttp('gemini', 401, h({}), '{}').code).toBe('CONFIG');
    expect(classifyHttp('gemini', 403, h({}), '{}').code).toBe('CONFIG');
    expect(classifyHttp('gemini', 404, h({}), '{}').code).toBe('CONFIG');
    expect(classifyHttp('groq', 402, h({}), '{}').code).toBe('EXHAUSTED');
    expect(classifyHttp('gemini', 400, h({}), JSON.stringify({ error: { status: 'FAILED_PRECONDITION', message: 'User location is not supported' } })).code).toBe('CONFIG');
  });
  it('server and capacity errors are UNAVAILABLE, other 4xx are BAD_INPUT', () => {
    expect(classifyHttp('groq', 500, h({}), '{}').code).toBe('UNAVAILABLE');
    expect(classifyHttp('groq', 498, h({}), '{}').code).toBe('UNAVAILABLE');
    expect(classifyHttp('gemini', 408, h({}), '{}').code).toBe('UNAVAILABLE');
    expect(classifyHttp('gemini', 400, h({}), JSON.stringify({ error: { message: 'Invalid JSON payload' } })).code).toBe('BAD_INPUT');
  });
});

describe('classifyWorkersAi', () => {
  it('maps the documented error codes', () => {
    expect(classifyWorkersAi(new Error('Error 3036: daily free allocation of 10,000 neurons exceeded')).code).toBe('EXHAUSTED');
    expect(classifyWorkersAi(new Error('Error 3040: capacity temporarily exceeded')).code).toBe('UNAVAILABLE');
    expect(classifyWorkersAi(new Error('Error 5016: model terms of service not accepted')).code).toBe('CONFIG');
    expect(classifyWorkersAi(new Error('Error 5028: model deprecated')).code).toBe('CONFIG');
    expect(classifyWorkersAi(new Error('Error 5035: model requires a paid plan')).code).toBe('CONFIG');
    expect(classifyWorkersAi(new Error('Error 3006: request too large')).code).toBe('BAD_INPUT');
    expect(classifyWorkersAi(new Error('429 rate limit')).code).toBe('RATE_LIMIT');
    expect(classifyWorkersAi(new Error('something else')).code).toBe('UNAVAILABLE');
  });
  it('3036 parks until UTC midnight', () => {
    const e = classifyWorkersAi('error 3036');
    expect(e.retryAfterMs).toBeGreaterThan(0);
    expect(e.retryAfterMs!).toBeLessThanOrEqual(DAY);
  });
});

describe('nextUtcMidnightMs', () => {
  it('is the distance to the next UTC midnight', () => {
    const noon = Date.UTC(2026, 11, 1, 12, 0, 0);
    expect(nextUtcMidnightMs(noon)).toBe(12 * 3_600_000);
  });
});

describe('groq daily 429 parking time', () => {
  it('uses retry-after (976 s) over the short reset-requests header (2m52s)', () => {
    const h = new Headers({ 'retry-after': '976', 'x-ratelimit-reset-requests': '2m52.8s', 'x-ratelimit-remaining-requests': '998' });
    const e = classifyHttp('groq', 429, h, JSON.stringify({ error: { message: 'Rate limit reached for model on tokens per day (TPD): Limit 200000, Used 199000' } }));
    expect(e.code).toBe('EXHAUSTED');
    expect(e.retryAfterMs).toBe(976_000);
  });
  it('a per-minute TPM 429 stays RATE_LIMIT', () => {
    const h = new Headers({ 'retry-after': '23', 'x-ratelimit-remaining-requests': '999' });
    expect(classifyHttp('groq', 429, h, JSON.stringify({ error: { message: 'Rate limit reached on tokens per minute (TPM)' } })).code).toBe('RATE_LIMIT');
  });
});
