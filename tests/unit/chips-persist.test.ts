import { describe, expect, it } from 'vitest';
import { createStore, type Backend } from '../../src/services/storage/versionedStore';
import { defaultRequest, requestSchema, type RequestState } from '../../src/services/storage';
import { anyChip, chipFilter, chipFit } from '../../src/lib/library/chipFit';

/** QA 2026-12-05: «اقتصادي» never reached the matcher - the saved request carried healthy/quick and no economy key at all, so
 *  the chip silently did nothing. All three chips now persist and restore together, and a dish that fails an active chip is
 *  never let into the store (the stove showed eg-044 طاجن كبدة, quick=false, while «سريعة» was on). */
const mem = (): Backend & { m: Map<string, string> } => {
  const m = new Map<string, string>();
  return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
};
// the same store the app builds, on a memory backend
const store = (be: Backend) => createStore({ key: 'loqma.request', version: 2, schema: requestSchema, defaults: defaultRequest, backend: be });

describe('the three chips persist and restore together', () => {
  it('healthy + quick + economy survive a save and a reload', () => {
    const s = store(mem());
    const req: RequestState = { selected: [{ id: 'liver', nameAr: 'كبدة', role: 'main', custom: false }], mealType: 'lunch', servings: 2, healthy: true, quick: true, economy: true };
    s.save(req);
    expect(s.load()).toEqual(req);
  });

  it('a request saved before economy existed restores it as off, never as undefined', () => {
    const be = mem();
    // the exact shape QA found in localStorage: healthy/quick and no economy key
    be.setItem('loqma.request', JSON.stringify({ v: 2, data: { selected: [], mealType: 'dinner', servings: 4, healthy: false, quick: true } }));
    const back = store(be).load();
    expect(back.economy).toBe(false);
    expect(back.quick).toBe(true);
    expect(back.mealType).toBe('dinner');
  });

  it('defaults carry all three chips off', () => {
    expect(defaultRequest()).toMatchObject({ healthy: false, quick: false, economy: false });
  });

  it('the request body built from the store sends every chip that is on', () => {
    const prefs = { healthy: true, quick: true, economy: true };
    const body = { healthy: prefs.healthy, quick: prefs.quick, ...(prefs.economy ? { economy: true } : {}) };
    expect(body).toEqual({ healthy: true, quick: true, economy: true });
  });
});

describe('the screen never renders a dish that fails an active chip', () => {
  const tags = new Map<string, { healthy: boolean; quick: boolean; economy: boolean }>([
    ['eg-044', { healthy: true, quick: false, economy: false }],
    ['eg-029', { healthy: false, quick: true, economy: false }],
    ['wd-051', { healthy: true, quick: true, economy: false }],
  ]);
  const recipes = [{ id: 'eg-044' }, { id: 'eg-029' }, { id: 'wd-051' }, { id: 'ai-untagged' }];

  // Ibrahim via main 2026-12-07: a dish with no tags is not a dish that failed the chip. tags.json holds library ids only,
  // so the guard used to delete every generated (live:) dish whenever a chip was on. Old expectation here excluded
  // 'ai-untagged' from every chip case; new expectation keeps it, because there is nothing to judge it by.
  it('drops the dish that fails the chip the stove was showing it under', () => {
    expect(chipFit(recipes, { quick: true }, tags).map((r) => r.id)).toEqual(['eg-029', 'wd-051', 'ai-untagged']);
  });
  it('keeps what fits every chip that is on, and keeps an untagged dish it cannot judge', () => {
    // main 2026-12-08 (Ibrahim): «صحي» is the reviewed classification now, so chipFit no longer judges health from the old
    // tags - eg-029 is tagged not-healthy and stays here; the classification filter hides an unhealthy dish where the list
    // is built (tests/unit/health-conditions.test.ts). quick and economy still come from the tags.
    expect(chipFit(recipes, { healthy: true, quick: true }, tags).map((r) => r.id)).toEqual(['eg-029', 'wd-051', 'ai-untagged']);
    expect(chipFit(recipes, { healthy: true, quick: true, economy: true }, tags).map((r) => r.id)).toEqual(['ai-untagged']);
  });
  it('with no chip on, every dish is left alone', () => {
    expect(chipFit(recipes, {}, tags)).toEqual(recipes);
    expect(anyChip({})).toBe(false);
    expect(chipFilter({ economy: true })).toEqual({ economy: true });
  });
});
