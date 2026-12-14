// The kitchen world is the product, so it is ON unless a build says VITE_WORLD=0 (Ibrahim via main, 2026-12-14).
// The incident this guards: a plain `npm run build` (no flags) rendered the old plain home on production, because the
// flag defaulted to off. A missing flag must never mean "the old screen".
import { describe, expect, it } from 'vitest';
import { WORLD, worldOn } from '../../src/ui/components/world/worldFlag';

describe('the kitchen world is the default', () => {
  it('no flag at all (a plain `npm run build`): the world is on', () => {
    expect(worldOn(undefined)).toBe(true);
    expect(worldOn('')).toBe(true);
    expect(WORLD).toBe(true); // this test runs with no VITE_WORLD set, i.e. the default build
  });
  it('only an explicit VITE_WORLD=0 turns it off', () => {
    expect(worldOn('0')).toBe(false);
  });
  it('an explicit VITE_WORLD=1 stays on', () => {
    expect(worldOn('1')).toBe(true);
  });
});
