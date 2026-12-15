import { beforeEach, describe, expect, it } from 'vitest';
import { cacheableFresh, cairoDayOf, clearResultsCache, readCachedResults, resultsCacheKey, writeCachedResults } from '../../src/ui/lib/resultsCache';
import type { GenerateResponse } from '../../src/contract/schema';

// Ibrahim via main 2026-12-15 (7:54 PM): the results page asked the server again for the same fridge - 10 openings, 10
// POSTs, the same three dishes. These are the rules the cache has to keep, each one written because breaking it is silent:
// a wrong key serves someone else's page, a missing day serves yesterday, and a cached «غيّرها» makes the button dead.
const base = {
  ingredients: [{ id: 'chicken', name: 'فراخ' }, { id: 'rice', name: 'رز' }],
  pantry: ['salt'],
  mealType: 'dinner',
  servings: 3,
  prefs: { healthy: true, hearty: true },
  step: 0,
  now: new Date('2026-12-15T12:00:00Z'),
  build: 'abc123',
};

const key = (over: Partial<typeof base> = {}) => resultsCacheKey({ ...base, ...over });

describe('the results cache key is the request', () => {
  it('is stable for the same fridge, and ignores the order the picks were tapped', () => {
    expect(key()).toBe(key());
    expect(key({ ingredients: [...base.ingredients].reverse() })).toBe(key());
    expect(key({ pantry: ['salt'] })).toBe(key());
  });

  it('changes when anything that decides the answer changes', () => {
    const k = key();
    expect(key({ mealType: 'lunch' })).not.toBe(k);
    expect(key({ servings: 4 })).not.toBe(k);
    expect(key({ prefs: { healthy: true, hearty: false } })).not.toBe(k); // hearty off is a different page
    expect(key({ step: 1 })).not.toBe(k);
    expect(key({ ingredients: [{ id: 'chicken', name: 'فراخ' }] })).not.toBe(k);
    expect(key({ pantry: [] })).not.toBe(k);
    expect(key({ build: 'def456' })).not.toBe(k); // a deploy that changes the library starts a new key
  });

  it('dies with the Cairo day', () => {
    const late = new Date('2026-12-15T21:59:00Z'); // 23:59 in Cairo
    const after = new Date('2026-12-15T22:01:00Z'); // 00:01 the next Cairo day
    expect(cairoDayOf(late)).toBe('2026-12-15');
    expect(cairoDayOf(after)).toBe('2026-12-16');
    expect(key({ now: late })).not.toBe(key({ now: after }));
  });
});

describe('only a fresh page is cacheable', () => {
  it('caches an opening with nothing excluded, never a «غيّرها»', () => {
    expect(cacheableFresh([])).toBe(true);
    expect(cacheableFresh(['طبق'])).toBe(false);
  });
});

describe('the stored answer', () => {
  beforeEach(() => clearResultsCache());

  const body = { recipes: [{ id: 'x', name: 'طبق' }], metadata: { model: 'library', attempts: 0, requestId: 'r' }, quota: { limit: 3, used: 0, remaining: 3, resetAt: 0 } } as unknown as GenerateResponse;

  it('comes back whole, and only under its own key', () => {
    expect(readCachedResults(key())).toBeNull();
    writeCachedResults(key(), body);
    expect(readCachedResults(key())?.recipes).toEqual(body.recipes);
    expect(readCachedResults(key({ step: 9 }))).toBeNull();
  });

  it('drops a corrupt entry instead of throwing at the cook', () => {
    const k = key();
    // a half-written value from a killed tab: nothing in memory, garbage on disk
    (globalThis as { sessionStorage?: Storage }).sessionStorage?.setItem('matbakhy:results:v1:' + k, '{not json');
    expect(() => readCachedResults(k)).not.toThrow();
    expect(readCachedResults(k)).toBeNull();
  });
});

describe('the build fingerprint is read once per page load', () => {
  it('does not change when the app adds a stylesheet after boot', async () => {
    const { buildFingerprint, resetBuildFingerprint } = await import('../../src/ui/lib/resultsCache');
    resetBuildFingerprint();
    let urls = ['/assets/index-aaa.js', '/assets/index-bbb.css'];
    (globalThis as { document?: unknown }).document = {
      querySelectorAll: () => urls.map((u) => ({ src: u, href: u })),
    };
    const first = buildFingerprint();
    expect(first).not.toBe('');
    urls = [...urls, '/assets/fonts-late.css']; // what the app does after boot
    expect(buildFingerprint()).toBe(first);
    resetBuildFingerprint();
    expect(buildFingerprint()).not.toBe(first);
    delete (globalThis as { document?: unknown }).document;
  });
});
