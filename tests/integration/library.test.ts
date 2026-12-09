// Handler-level library coverage (owner 2026-12-02 design, all behind env flags): strong match short-circuit,
// quota accounting flag, closest-options fallback on quota refusal and on chain failure, inert-by-default.
import { describe, expect, it, vi, afterEach } from 'vitest';
afterEach(() => { vi.unstubAllGlobals(); });
import { handleGenerate } from '../../functions/_lib/handler';
import { ProviderError } from '../../functions/_lib/errors';
import { mockValidRecipes } from '../../functions/_lib/mock';
import { dayKey } from '../../functions/_lib/quota';
import type { Env } from '../../functions/_lib/types';
import type { GenerateRequest, GenerateResponse, ApiError } from '../../src/lib/recipe-engine/schema';
import type { LibraryIndexEntry } from '../../src/contract/library';
import { memKv } from '../helpers/kv';
import { StubProvider, validBody, postGenerate, cookieFrom } from '../helpers/stubs';

const bodyJson = async (r: Response) => (await r.json()) as ApiError;
const makeEnv = (over: Record<string, string> = {}): Env => ({
  APP_ENV: 'test',
  DEVICE_SECRET: 'test-secret',
  IP_SALT: 'test-salt',
  ALLOWED_ORIGIN: 'https://loqma.pages.dev',
  QUOTA_KV: memKv(),
  ...over,
});

const libRecipe = mockValidRecipes(validBody({ ingredients: [{ name: 'أرز' }] }) as unknown as GenerateRequest, 1)[0]!;
const dish = (id: string, reviewed = true) => ({
  id, name: libRecipe.name, recipe: libRecipe, reviewed, source: 'pipeline', addedAt: '2026-12-02T00:00:00.000Z',
});
const kosharyEntry: LibraryIndexEntry = { id: 'eg-001', name: 'كشري', coreIds: ['rice', 'lentils'], reviewed: true, hasContent: true };
const bodyRiceLentils = () => validBody({ ingredients: [{ name: 'أرز' }, { name: 'عدس' }], count: 1 });

const okProvider = () => new StubProvider('stub', 'm-ok', [
  (input) => ({ recipes: mockValidRecipes(input.request, input.count) }),
]);
const failingProvider = () => new StubProvider('bad', 'm-bad', [
  () => Promise.reject(new ProviderError('UNAVAILABLE', '500')),
]);

describe('library strong match', () => {
  it('serves the stored dish with no provider call and no quota use (flags: LIBRARY_ENABLED only)', async () => {
    const p = okProvider();
    const res = await handleGenerate(postGenerate(bodyRiceLentils()), makeEnv({ LIBRARY_ENABLED: '1' }), {
      providers: [p], libraryIndex: [kosharyEntry], libraryDishes: { 'eg-001': dish('eg-001') },
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as GenerateResponse;
    expect(body.metadata.model).toBe('library');
    expect(body.recipes[0]!.matchStatus).toBe('unknown');
    expect(body.quota).toMatchObject({ used: 0, remaining: 5 });
    expect(p.calls).toBe(0);
  });

  it('uses one of the 5/day when LIBRARY_COUNTS_QUOTA=1 (owner decision pending, default off)', async () => {
    const p = okProvider();
    const res = await handleGenerate(postGenerate(bodyRiceLentils()), makeEnv({ LIBRARY_ENABLED: '1', LIBRARY_COUNTS_QUOTA: '1' }), {
      providers: [p], libraryIndex: [kosharyEntry], libraryDishes: { 'eg-001': dish('eg-001') },
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as GenerateResponse;
    expect(body.metadata.model).toBe('library');
    expect(body.quota.used).toBe(1);
  });

  // reviewed is provenance, not a serving gate (owner decision via main, 2026-12-04): a static dish with a recipe
  // serves whatever its badge says; a live intake dish is generated and must never reach a cook unread.
  it('serves a static dish whatever its badge says, and a live intake dish only behind LIBRARY_SERVE_UNREVIEWED=1', async () => {
    const staticIdx = [{ ...kosharyEntry, reviewed: false }];
    const p1 = okProvider();
    const res1 = await handleGenerate(postGenerate(bodyRiceLentils()), makeEnv({ LIBRARY_ENABLED: '1' }), { providers: [p1], libraryIndex: staticIdx, libraryDishes: { 'eg-001': dish('eg-001', false) } });
    expect(((await res1.json()) as GenerateResponse).metadata.model).toBe('library');
    expect(p1.calls).toBe(0);
    const liveIdx: LibraryIndexEntry[] = [{ ...kosharyEntry, id: 'live:eg-001', reviewed: false }];
    const liveDishes = { 'live:eg-001': dish('live:eg-001', false) };
    const gated = okProvider();
    const res2 = await handleGenerate(postGenerate(bodyRiceLentils()), makeEnv({ LIBRARY_ENABLED: '1' }), { providers: [gated], libraryIndex: liveIdx, libraryDishes: liveDishes });
    expect(((await res2.json()) as GenerateResponse).metadata.model).not.toBe('library');
    expect(gated.calls).toBe(1);
    const open = okProvider();
    const res3 = await handleGenerate(postGenerate(bodyRiceLentils()), makeEnv({ LIBRARY_ENABLED: '1', LIBRARY_SERVE_UNREVIEWED: '1' }), { providers: [open], libraryIndex: liveIdx, libraryDishes: liveDishes });
    expect(((await res3.json()) as GenerateResponse).metadata.model).toBe('library');
    expect(open.calls).toBe(0);
  });

  it('is inert without LIBRARY_ENABLED (default): the AI chain serves', async () => {
    const p = okProvider();
    const res = await handleGenerate(postGenerate(bodyRiceLentils()), makeEnv(), {
      providers: [p], libraryIndex: [kosharyEntry], libraryDishes: { 'eg-001': dish('eg-001') },
    });
    expect(res.status).toBe(200);
    expect(((await res.json()) as GenerateResponse).metadata.model).toBe('m-ok');
    expect(p.calls).toBe(1);
  });
});

describe('library closest-options fallback', () => {
  const nearEntry: LibraryIndexEntry = { id: 'eg-001', name: 'كشري', coreIds: ['rice', 'lentils', 'fava'], defIds: ['rice', 'lentils'], reviewed: true, hasContent: true };
  const deps = (p: StubProvider) => ({ providers: [p], libraryIndex: [nearEntry], libraryDishes: { 'eg-001': dish('eg-001') } });

  it('serves closest dishes instead of 503 when the chain fails', async () => {
    const p = failingProvider();
    const res = await handleGenerate(postGenerate(bodyRiceLentils()), makeEnv({ LIBRARY_ENABLED: '1' }), deps(p));
    expect(res.status).toBe(200);
    const body = (await res.json()) as GenerateResponse;
    expect(body.metadata.model).toBe('library-closest');
    expect(body.recipes[0]!.matchStatus).toBe('needs_small_addition');
    expect(body.recipes[0]!.optionalAdditions).toContain('فول');
    expect(p.calls).toBeGreaterThan(0); // the chain was genuinely tried first
  });

  it('stores an AI dish unreviewed, so a repeat still goes to the AI until it is reviewed', async () => {
    const env = makeEnv({ LIBRARY_ENABLED: '1' });
    const p = okProvider();
    const first = await handleGenerate(postGenerate(bodyRiceLentils()), env, deps(p));
    expect(first.status).toBe(200);
    const second = await handleGenerate(postGenerate(bodyRiceLentils()), env, deps(p));
    expect(second.status).toBe(200);
    expect(((await second.json()) as GenerateResponse).metadata.model).not.toBe('library'); // quarantine: not served back yet
    expect(p.calls).toBe(2);
    // ...and the staging preview flag is what lets the stored dish serve
    const preview = { ...env, LIBRARY_SERVE_UNREVIEWED: '1' }; // same KV: the stored dish lives there
    const third = await handleGenerate(postGenerate(bodyRiceLentils()), preview, deps(p));
    expect(((await third.json()) as GenerateResponse).metadata.model).toBe('library');
  });

  it('serves closest dishes instead of 429 when the device is at its daily cap', async () => {
    const env = makeEnv({ LIBRARY_ENABLED: '1' });
    const p = failingProvider(); // nothing valid -> nothing stored, so the repeat still needs the chain
    const first = await handleGenerate(postGenerate(bodyRiceLentils()), env, deps(p));
    const cookie = cookieFrom(first);
    const id = cookie.split('=')[1]!.split('.')[0]!;
    await env.QUOTA_KV!.put(`q:d:${id}:${dayKey(Date.now())}`, '5', { expirationTtl: 90000 });
    const res = await handleGenerate(postGenerate(bodyRiceLentils(), { cookie }), env, deps(p));
    expect(res.status).toBe(200);
    const body = (await res.json()) as GenerateResponse;
    expect(body.metadata.model).toBe('library-closest');
    expect(body.quota).toMatchObject({ used: 5, remaining: 0 });
  });

  it('falls back to the plain error when no dish is close enough', async () => {
    const p = failingProvider();
    const far = [{ ...nearEntry, coreIds: ['fava', 'onion', 'tomato'] }];
    const res = await handleGenerate(postGenerate(bodyRiceLentils()), makeEnv({ LIBRARY_ENABLED: '1' }), {
      providers: [p], libraryIndex: far, libraryDishes: { 'eg-001': dish('eg-001') },
    });
    expect(res.status).toBe(503);
    expect(((await res.json()) as ApiError).error.code).toBe('AI_UNAVAILABLE');
  });
});

describe('library intake', () => {
  it('stores the validated AI generation so the library grows', async () => {
    const env = makeEnv({ LIBRARY_ENABLED: '1' });
    const res = await handleGenerate(postGenerate(bodyRiceLentils()), env, { providers: [okProvider()], libraryIndex: [] });
    expect(res.status).toBe(200);
    const raw = await env.QUOTA_KV!.get('lib:index');
    expect(raw).toBeTruthy();
    const idx = JSON.parse(raw!) as LibraryIndexEntry[];
    expect(idx.length).toBe(1);
    expect(idx[0]!.id.startsWith('live:')).toBe(true);
    // stored in ONE batch key for the generation (free-tier write budget), and unreviewed
    expect(idx[0]!.batch).toBeTruthy();
    expect(idx[0]!.reviewed).toBe(false);
    const batch = JSON.parse((await env.QUOTA_KV!.get(`lib:batch:${idx[0]!.batch}`))!) as Record<string, { id: string; reviewed: boolean; sources?: string[] }>;
    expect(batch[idx[0]!.id]!.id).toBe(idx[0]!.id);
    expect(batch[idx[0]!.id]!.reviewed).toBe(false);
    expect(batch[idx[0]!.id]!.sources).toBeUndefined();
  });
});

describe('production secrets', () => {
  it('refuses to serve generate when DEVICE_SECRET or IP_SALT is missing', async () => {
    for (const over of [{ DEVICE_SECRET: undefined }, { IP_SALT: undefined }]) {
      const env = makeEnv({ APP_ENV: 'production', ...over } as unknown as Record<string, string>);
      const res = await handleGenerate(postGenerate(validBody({ ingredients: [{ name: 'أرز' }], count: 1 })), env);
      const json = (await res.json()) as ApiError;
      expect(res.status, JSON.stringify(over)).toBe(503);
      expect(json.error.code).toBe('AI_UNAVAILABLE');
    }
  });
  it('with both set but no real provider, production answers from the library and never from a mock', async () => {
    // main 2026-12-03: a mock provider in production would serve a fabricated dish. With no key configured the chain is
    // empty, the request falls to the library, and only when the library has nothing does the user get a typed error.
    const res = await handleGenerate(postGenerate(validBody({ ingredients: [{ name: 'أرز' }], count: 1 })), makeEnv({ APP_ENV: 'production' }));
    expect([200, 403, 422, 503]).toContain(res.status); // 403: production without TURNSTILE_SECRET refuses the AI path (R6)
    const body = (await res.clone().json()) as { metadata?: { model?: string } };
    if (res.status === 200) expect(body.metadata?.model).toMatch(/^library/);
    expect(JSON.stringify(body)).not.toMatch(/mock/i);
  });
});

describe('runtime halal gate on the serve path', () => {
  it('withholds a dish whose text mentions pork, even when the file itself is clean-flagged', async () => {
    const { loadLibraryDish } = await import('../../functions/_lib/library');
    const dirty = { ...dish('wd-004'), name: 'كاربونارا بالجامبون' };
    expect(await loadLibraryDish(makeEnv(), 'wd-004', { 'wd-004': dirty })).toBeNull();
  });
  it('serves the same dish once the haram text is gone', async () => {
    const { loadLibraryDish } = await import('../../functions/_lib/library');
    const clean = { ...dish('wd-004'), name: 'كاربونارا بالبسطرمة' };
    expect(await loadLibraryDish(makeEnv(), 'wd-004', { 'wd-004': clean })).not.toBeNull();
  });
});

describe('library burst (lib burst): library serves do not hit the strict AI burst', () => {
  it('12 library swaps within a minute all return 200 with zero KV writes; the AI path stays limited', async () => {
    const env = makeEnv({ LIBRARY_ENABLED: '1', QUOTA_PER_DAY: '50' });
    let puts = 0;
    const kv = env.QUOTA_KV!;
    const origPut = kv.put.bind(kv);
    kv.put = ((...a: Parameters<typeof origPut>) => { puts++; return origPut(...a); }) as typeof kv.put;
    const deps = { providers: [okProvider()], libraryIndex: [kosharyEntry], libraryDishes: { 'eg-001': dish('eg-001') } };
    const first = await handleGenerate(postGenerate(bodyRiceLentils()), env, deps);
    expect(first.status).toBe(200);
    const cookie = cookieFrom(first);
    for (let i = 0; i < 12; i++) {
      const res = await handleGenerate(postGenerate(bodyRiceLentils(), { cookie }), env, deps);
      expect(res.status).toBe(200);
      expect(((await res.json()) as GenerateResponse).metadata.model).toBe('library');
    }
    expect(puts).toBe(0);
    // AI path (no library match) on the same device: the strict 6/min limit still applies
    const aiBody = () => validBody({ ingredients: [{ name: 'بطاطس' }], count: 1 });
    const aiDeps = { ...deps, providers: [okProvider(), okProvider(), okProvider(), okProvider(), okProvider(), okProvider(), okProvider(), okProvider()] };
    const reasons: (string | undefined)[] = [];
    for (let i = 0; i < 8; i++) {
      const r = await handleGenerate(postGenerate(aiBody(), { cookie }), env, aiDeps);
      if (r.status === 429) reasons.push((await bodyJson(r)).error.reason);
    }
    expect(reasons).toContain('BURST');
  });
});

describe('an empty library is «no dish», a down provider is «busy» (main 2026-12-08)', () => {
  // بطاطس is not in this index at all: the library really did look and found nothing for the pick.
  const potatoOnly = () => validBody({ ingredients: [{ name: 'بطاطس' }], count: 1 });
  const deps = (providers: StubProvider[]) => ({ providers, libraryIndex: [kosharyEntry], libraryDishes: { 'eg-001': dish('eg-001') } });
  it('لبنة لوحدها: the answer holds the لبنة dish, never the unrelated one', async () => {
    const labneh: LibraryIndexEntry = { id: 'lb-001', name: 'لبنة بالخيار', coreIds: ['labneh'], reviewed: true, hasContent: true };
    const res = await handleGenerate(postGenerate(validBody({ ingredients: [{ name: 'لبنة' }], mealType: 'dinner', count: 3 })), makeEnv({ LIBRARY_ENABLED: '1', LIBRARY_MULTI: '1' }), { providers: [], libraryIndex: [kosharyEntry, labneh], libraryDishes: { 'eg-001': dish('eg-001'), 'lb-001': dish('lb-001') } } as never);
    expect(res.status).toBe(200);
    const body = (await res.json()) as GenerateResponse;
    const ids = body.recipes.map((r) => r.id);
    expect(ids, 'the لبنة dish must be served').toContain('lb-001');
    expect(ids, 'the unrelated dish must never pad the page').not.toContain('eg-001');
  });
  it('no dish in the library and no provider to try: 422 NO_VALID_RECIPES, never a 503', async () => {
    const res = await handleGenerate(postGenerate(potatoOnly()), makeEnv({ LIBRARY_ENABLED: '1', LIBRARY_MULTI: '1' }), deps([]) as never);
    expect(res.status).toBe(422);
    expect(((await res.json()) as ApiError).error.code).toBe('NO_VALID_RECIPES');
  });
  it('a provider that was really tried and failed: 503 AI_UNAVAILABLE', async () => {
    const p = failingProvider();
    const res = await handleGenerate(postGenerate(potatoOnly()), makeEnv({ LIBRARY_ENABLED: '1', LIBRARY_MULTI: '1' }), deps([p]) as never);
    expect(res.status).toBe(503);
    expect(((await res.json()) as ApiError).error.code).toBe('AI_UNAVAILABLE');
    expect(p.calls).toBeGreaterThan(0);
  });
});

describe('production without a QUOTA_KV binding', () => {
  const prodNoKv = (over: Record<string, string> = {}) => ({ APP_ENV: 'production', DEVICE_SECRET: 'test-secret', IP_SALT: 'test-salt', ALLOWED_ORIGIN: 'https://loqma.pages.dev', LIBRARY_ENABLED: '1', TURNSTILE_SECRET: 'ts', ...over }) as unknown as Env;
  it('refuses the AI path with 503 AI_UNAVAILABLE and never calls a provider', async () => {
    const p = okProvider();
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ success: true }), { status: 200 })); // R6: production always needs TURNSTILE_SECRET; siteverify is stubbed
    const res = await handleGenerate(postGenerate(validBody({ ingredients: [{ name: 'بطاطس' }] }), { 'x-turnstile-token': 'good' }), prodNoKv(), { providers: [p], libraryIndex: [], libraryDishes: {} });
    expect(res.status).toBe(503);
    expect(((await res.json()) as ApiError).error.code).toBe('AI_UNAVAILABLE');
    expect(p.calls).toBe(0);
  });
  it('the library still serves', async () => {
    const p = okProvider();
    const res = await handleGenerate(postGenerate(bodyRiceLentils()), prodNoKv(), { providers: [p], libraryIndex: [kosharyEntry], libraryDishes: { 'eg-001': dish('eg-001') } });
    expect(res.status).toBe(200);
    expect(((await res.json()) as GenerateResponse).metadata.model).toBe('library');
    expect(p.calls).toBe(0);
  });
});
