// AUDIT 950460f - PROVIDER CHAIN with the REAL adapters (buildProviders) and a mocked network. No real provider is called.
import { describe, expect, it, afterEach } from 'vitest';
import { handleGenerate } from '../../functions/_lib/handler';
import { buildProviders } from '../../functions/_lib/providers';
import { mockValidRecipes } from '../../functions/_lib/mock';
import { memKv } from '../helpers/kv';
import { validBody, postGenerate, cookieFrom } from '../helpers/stubs';
import { onRequestGet as quotaGet } from '../../functions/api/quota';
import type { Env } from '../../functions/_lib/types';
import type { GenerateRequest } from '../../src/lib/recipe-engine/schema';

const REQ = validBody({ ingredients: [{ name: 'فراخ' }, { name: 'رز' }], count: 1 });
const goodRecipes = (mut?: (r: any) => any) => mockValidRecipes(REQ as unknown as GenerateRequest, 1).map((r) => (mut ? mut(r) : r));
const NAMES = ['groq', 'groq-gpt-oss-120b', 'workersai', 'openrouter', 'zai', 'gemini'] as const;
type Name = (typeof NAMES)[number];
type Behave = 'ok' | '429' | '429-daily' | '401' | '404' | '500' | 'hang' | 'garbage' | 'empty' | 'badschema' | 'haram-name' | 'haram-tip' | 'network';

const env = (o: Record<string, string> = {}): Env => ({ APP_ENV: 'staging', DEVICE_SECRET: 's', IP_SALT: 'i', ALLOWED_ORIGIN: 'https://matbakhy.pages.dev', QUOTA_KV: memKv(), LIBRARY_ENABLED: '1',
  GROQ_API_KEY: 'k1', GROQ_EXTRA_MODELS: 'openai/gpt-oss-120b', CF_ACCOUNT_ID: 'acc', CF_AI_TOKEN: 'k2', OPENROUTER_API_KEY: 'k3', ZAI_API_KEY: 'k4', GEMINI_API_KEY: 'k5',
  BURST_PER_MIN: '99', ...o }) as Env;

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });
const calls: Name[] = [];
/** which provider does this URL/body belong to */
const who = (url: string, body: any): Name => url.includes('groq.com') ? (String(body?.model).includes('120b') ? 'groq-gpt-oss-120b' : 'groq') : url.includes('cloudflare.com') ? 'workersai' : url.includes('openrouter') ? 'openrouter' : url.includes('z.ai') ? 'zai' : 'gemini';
const wrap = (n: Name, recipes: unknown, extra: Record<string, unknown> = {}) => {
  const text = JSON.stringify({ recipes, ...extra });
  return n === 'gemini' ? { candidates: [{ content: { parts: [{ text }] } }] } : { choices: [{ message: { content: text } }] };
};
const respond = (n: Name, b: Behave, signal: AbortSignal | undefined): Promise<Response> => {
  const j = (o: unknown, status = 200, h: Record<string, string> = {}) => Promise.resolve(new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', ...h } }));
  switch (b) {
    case 'ok': return j(wrap(n, goodRecipes()));
    case '429': return j({ error: { message: 'rate limit reached, try again in 10s' } }, 429, { 'retry-after': '10' });
    case '429-daily': return j(n === 'workersai' ? { errors: [{ code: 3036, message: 'daily free allocation neurons exhausted 3036' }] } : { error: { message: 'Rate limit reached per day (RPD)' } }, 429);
    case '401': return j({ error: { message: 'invalid key' } }, 401);
    case '404': return j({ error: { message: 'model not found' } }, 404);
    case '500': return j({ error: { message: 'internal' } }, 500);
    case 'network': return Promise.reject(new TypeError('fetch failed'));
    case 'garbage': return Promise.resolve(new Response(n === 'gemini' ? JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"recipes": [ {' }] } }] }) : JSON.stringify({ choices: [{ message: { content: '{"recipes": [ {' } }] }), { status: 200 }));
    case 'empty': return j(n === 'gemini' ? { candidates: [] } : { choices: [{ message: { content: '' } }] });
    case 'badschema': return j(wrap(n, [{ name: 'x' }]));
    case 'haram-name': return j(wrap(n, goodRecipes((r) => ({ ...r, name: 'فراخ بالنبيذ' }))));
    case 'haram-tip': return j(wrap(n, goodRecipes((r) => ({ ...r, tips: ['ضيف شوية نبيذ أحمر'] }))));
    case 'hang': return new Promise((_, rej) => signal?.addEventListener('abort', () => rej(new DOMException('aborted', 'AbortError'))));
  }
};
const install = (plan: Partial<Record<Name, Behave | Behave[]>>) => {
  calls.length = 0; const seen: Record<string, number> = {};
  globalThis.fetch = (async (url: any, init: any) => {
    const body = init?.body ? JSON.parse(String(init.body)) : {}; const n = who(String(url), body); calls.push(n);
    const p = plan[n] ?? 'ok'; const i = (seen[n] = (seen[n] ?? -1) + 1); const b = Array.isArray(p) ? p[Math.min(i, p.length - 1)]! : p;
    return respond(n, b, init?.signal);
  }) as typeof fetch;
};
const run = (e: Env, deps: Record<string, unknown> = {}, cookie = '') => handleGenerate(postGenerate(REQ, cookie ? { cookie } : {}), e, { budgets: { perProviderMs: 300, overallMs: 4000 }, ...deps } as any);
const model = async (r: Response) => (((await r.json()) as any).metadata?.model ?? '') as string;
const used = async (e: Env, ck: string) => ((await (await quotaGet({ request: new Request('https://x.test/api/quota', { headers: { cookie: ck, origin: 'https://matbakhy.pages.dev' } }), env: e } as any)).json()) as any).used as number;

describe('C1 chain order built from env', () => {
  it('order = groq(20b), groq(120b extra), workersai, openrouter, zai, gemini', () => {
    const got = buildProviders(env()).map((p) => p.name); console.log('AUDIT chain order:', got.join(' > ')); expect(got).toEqual([...NAMES]);
  });
  it('models: groq openai/gpt-oss-20b, workersai @cf/openai/gpt-oss-20b, gemini default gemini-3.8-flash', () => {
    const m = Object.fromEntries(buildProviders(env()).map((p) => [p.name, p.model])); console.log('AUDIT models', JSON.stringify(m));
    expect(m.groq).toBe('openai/gpt-oss-20b'); expect(m.workersai).toBe('@cf/openai/gpt-oss-20b');
  });
  it('a provider with no key is left out (no key = no slot), mock only when nothing is configured', () => {
    expect(buildProviders(env({ GROQ_API_KEY: '', OPENROUTER_API_KEY: '', ZAI_API_KEY: '', GROQ_EXTRA_MODELS: '' })).map((p) => p.name)).toEqual(['workersai', 'gemini']);
    // QA round 9: a non-test env never gets a mock; no keys means library-only answers
    expect(buildProviders({ APP_ENV: 'staging' } as Env).map((p) => p.name)).toEqual([]);
    expect(buildProviders({ APP_ENV: 'test' } as Env).map((p) => p.name)).toEqual(['mock']);
  });
  it('FINDING: production with NO keys silently runs the MOCK provider (fake dishes served as real)', () => {
    const names = buildProviders({ APP_ENV: 'production' } as Env).map((p) => p.name); console.log('AUDIT prod no-keys chain:', names); expect(names).not.toContain('mock'); // desired; FAILS if mock
  });
});

describe('C2 every provider answers alone (adapter + backend + validator)', () => {
  it.each(NAMES.map((n, i) => [n, i] as const))('%s serves a valid dish when all providers before it fail with 500', async (n, i) => {
    const plan: any = {}; for (const x of NAMES.slice(0, i)) plan[x] = '500'; install(plan);
    const r = await run(env()); const b: any = await r.json();
    console.log('AUDIT position', i, n, 'status', r.status, 'model', b.metadata?.model, 'calls', calls.join('>'));
    expect(r.status).toBe(200); expect(b.recipes.length).toBeGreaterThan(0);
  });
});

describe('C2b adapters of providers 4-6 in isolation (maxAttempts raised to 6 to get past the 3-attempt cap)', () => {
  it.each(NAMES.slice(3).map((n, i) => [n, i + 3] as const))('%s adapter: valid JSON answer is parsed and validated (providers before it fail)', async (n, i) => {
    const plan: any = {}; for (const x of NAMES.slice(0, i)) plan[x] = '500'; install(plan);
    const r = await run(env(), { maxAttempts: 6 }); const b: any = await r.json(); expect(r.status).toBe(200); expect(b.metadata.model).toBe(buildProviders(env()).find((p) => p.name === n)!.model);
  });
  it.each(['429', '401', '404', '500', 'garbage', 'empty', 'network'] as Behave[])('openrouter/zai/gemini each fail with %s -> chain still ends in a dish from the last provider', async (k) => {
    install({ groq: '500', 'groq-gpt-oss-120b': '500', workersai: '500', openrouter: k, zai: k }); const r = await run(env(), { maxAttempts: 6 }); expect(r.status).toBe(200); expect(calls[calls.length - 1]).toBe('gemini');
  });
});

describe('C3 failure injection at every position (what the user gets)', () => {
  const kinds: Behave[] = ['429', '429-daily', '401', '404', '500', 'network', 'garbage', 'empty', 'badschema', 'hang'];
  it.each(kinds)('first provider fails with %s -> second answers, no 5xx to the user', async (k) => {
    install({ groq: k }); const r = await run(env()); console.log('AUDIT first-fails', k, 'status', r.status, 'model', await r.clone().json().then((b: any) => b.metadata?.model), 'calls', calls.join('>'));
    expect(r.status).toBe(200);
  });
  it.each(kinds)('first TWO providers fail with %s -> third answers', async (k) => {
    install({ groq: k, 'groq-gpt-oss-120b': k }); const r = await run(env()); console.log('AUDIT first-two-fail', k, 'status', r.status, 'calls', calls.join('>')); expect(r.status).toBe(200);
  });
  it('FIRST THREE fail (500) -> the 4th..6th are never tried (maxAttempts=3 default) and the user does not get an AI dish', async () => {
    install({ groq: '500', 'groq-gpt-oss-120b': '500', workersai: '500' }); const r = await run(env()); const b: any = await r.clone().json();
    console.log('AUDIT first-three-fail status', r.status, 'model', b.metadata?.model, 'calls', calls.join('>')); expect(calls).toContain('openrouter'); // desired: chain reaches provider 4; FAILS
  });
  it('all six fail with 500 and the library is empty -> typed 503 within the budget, not a hang', async () => {
    const plan: any = {}; for (const x of NAMES) plan[x] = '500'; install(plan); const t0 = Date.now(); const r = await run(env()); const ms = Date.now() - t0;
    console.log('AUDIT all-fail status', r.status, 'ms', ms, 'calls', calls.join('>')); expect([503, 504]).toContain(r.status); expect(ms).toBeLessThan(5000);
  });
  it('all fail and a library near-miss exists -> 200 library-closest (safe answer, never a raw error)', async () => {
    // fixture name no longer says «بالبسلة»: an ingredient named in the title is defining (scoring.ts isDefining/inTitle), so missing it hides the dish by the zone rule (owner 2026-12-04); peas here is a true secondary.
    const plan: any = {}; for (const x of NAMES) plan[x] = '500'; install(plan); const rec = goodRecipes()[0];
    const r = await run(env({ LIBRARY_MULTI: '' }), { libraryIndex: [{ id: 'n1', name: 'فراخ بالرز', coreIds: ['chicken', 'rice', 'peas'], reviewed: true, hasContent: true, dishType: 'rice', mealTypes: ['lunch'] }], libraryDishes: { n1: { id: 'n1', name: 'فراخ بالرز', recipe: rec, reviewed: true, source: 'pipeline', addedAt: '2026-12-02T00:00:00Z' } } });
    expect(r.status).toBe(200); expect(await model(r)).toBe('library-closest');
  });
  it('all providers hang -> returns at the overall budget with a typed 504/503', async () => {
    const plan: any = {}; for (const x of NAMES) plan[x] = 'hang'; install(plan); const t0 = Date.now(); const r = await run(env()); const ms = Date.now() - t0;
    console.log('AUDIT all-hang status', r.status, 'ms', ms); expect([503, 504]).toContain(r.status); expect(ms).toBeLessThan(6000);
  });
  it('slow first provider (hang) -> hedge starts the next one and its answer is used', async () => {
    install({ groq: 'hang' }); const t0 = Date.now(); const r = await run(env()); console.log('AUDIT hang-first ms', Date.now() - t0, 'calls', calls.join('>')); expect(r.status).toBe(200); expect(calls).toContain('groq-gpt-oss-120b');
  });
  it('malformed JSON from every provider -> typed error / library, never 500, never raw text', async () => {
    const plan: any = {}; for (const x of NAMES) plan[x] = 'garbage'; install(plan); const r = await run(env()); const t = await r.text();
    expect(r.status).not.toBe(500); expect(t).not.toMatch(/recipes": \[ \{|SyntaxError|Unexpected token/);
  });
  it('error text never leaks a key or provider body', async () => {
    const plan: any = {}; for (const x of NAMES) plan[x] = '401'; install(plan); const r = await run(env()); const t = await r.text(); expect(t).not.toMatch(/k1|k2|k3|k4|k5|invalid key|Bearer/);
  });
  it('401/404 (CONFIG) parks the provider: the next request skips it (no repeated calls to a dead key)', async () => {
    install({ groq: '401' }); const e = env(); await run(e); const first = calls.filter((c) => c === 'groq').length; calls.length = 0; await run(e); const second = calls.filter((c) => c === 'groq').length;
    console.log('AUDIT parked groq calls first/second request:', first, second); expect(second).toBe(0);
  });
  it('429 daily on workersai (3036) is classified EXHAUSTED and parked; groq RPD 429 likewise', async () => {
    install({ groq: '429-daily', 'groq-gpt-oss-120b': '429-daily', workersai: '429-daily' }); const e = env(); const r = await run(e); expect(r.status).toBeLessThan(600);
    calls.length = 0; await run(e); console.log('AUDIT after daily-429 second request calls', calls.join('>')); expect(calls.filter((c) => c === 'workersai').length).toBe(0);
  });
});

describe('C4 quota is not consumed on failure; one unit on success', () => {
  it('all fail -> used stays 0 (refunded)', async () => {
    const plan: any = {}; for (const x of NAMES) plan[x] = '500'; install(plan); const e = env(); const r = await run(e); const ck = cookieFrom(r); expect(await used(e, ck)).toBe(0);
  });
  it('success -> used = 1', async () => {
    install({}); const e = env(); const r = await run(e); expect(r.status).toBe(200); expect(await used(e, cookieFrom(r))).toBe(1);
  });
  it('failure then success on retry (provider recovers): used = 1, not 2', async () => {
    install({ groq: ['500', 'ok'], 'groq-gpt-oss-120b': ['500', 'ok'], workersai: ['500', 'ok'], openrouter: ['500', 'ok'], zai: ['500', 'ok'], gemini: ['500', 'ok'] }); const e = env();
    const r1 = await run(e); const ck = cookieFrom(r1); const r2 = await run(e, {}, ck); console.log('AUDIT retry statuses', r1.status, r2.status); expect(await used(e, ck)).toBe(r2.status === 200 ? 1 : 0);
  });
  it('library closest answer after an AI failure is not charged either', async () => {
    const plan: any = {}; for (const x of NAMES) plan[x] = '500'; install(plan); const e = env({ LIBRARY_MULTI: '' }); const rec = goodRecipes()[0];
    const r = await run(e, { libraryIndex: [{ id: 'n1', name: 'فراخ بالرز بالبسلة', coreIds: ['chicken', 'rice', 'peas'], reviewed: true, hasContent: true, dishType: 'rice', mealTypes: ['lunch'] }], libraryDishes: { n1: { id: 'n1', name: 'فراخ بالرز بالبسلة', recipe: rec, reviewed: true, source: 'pipeline', addedAt: '2026-12-02T00:00:00Z' } } });
    expect(await used(e, cookieFrom(r))).toBe(0);
  });
});

describe('C5 no duplicate stored dishes (LIBRARY_MULTI unset: intake on)', () => {
  it('the same AI dish returned twice is stored once; a hedged double answer stores once', async () => {
    install({}); const kv = memKv(); const e = env({ QUOTA_KV: kv as any }); await run(e); await run(e);
    const idx = JSON.parse((await kv.get('lib:index')) ?? '[]') as any[]; console.log('AUDIT stored entries after 2 identical generations:', idx.length, idx.map((x) => x.name)); expect(idx.length).toBe(1);
  });
  it('MULTI=1: AI dishes are not stored at all (intake off)', async () => {
    install({}); const kv = memKv(); const e = env({ QUOTA_KV: kv as any, LIBRARY_MULTI: '1' }); await run(e, { libraryIndex: [] }); expect(await kv.get('lib:index')).toBeNull();
  });
});

describe('C6 halal gate on EVERY provider output', () => {
  it.each(NAMES)('%s answers with a haram NAME -> rejected, nothing stored, not served as 200 dish', async (n) => {
    const plan: any = {}; for (const x of NAMES.slice(0, NAMES.indexOf(n))) plan[x] = '500'; plan[n] = 'haram-name'; for (const x of NAMES.slice(NAMES.indexOf(n) + 1)) plan[x] = 'haram-name'; install(plan);
    const kv = memKv(); const r = await run(env({ QUOTA_KV: kv as any })); const t = await r.text(); expect(t).not.toContain('بالنبيذ'); expect(await kv.get('lib:index')).toBeNull();
  });
  it.each(NAMES)('FINDING H2 per provider: %s answers with a haram term only in TIPS -> must be rejected', async (n) => {
    const plan: any = {}; for (const x of NAMES.slice(0, NAMES.indexOf(n))) plan[x] = '500'; plan[n] = 'haram-tip'; install(plan);
    const kv = memKv(); const r = await run(env({ QUOTA_KV: kv as any })); const t = await r.text(); console.log('AUDIT haram-tip via', n, 'status', r.status, 'served', t.includes('نبيذ'));
    expect(t).not.toContain('نبيذ'); // desired; FAILS until haramText() is wired into chain.ts
  });
});
