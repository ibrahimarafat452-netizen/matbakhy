import { describe, expect, it } from 'vitest';
import { SPLASH_KEY, markSplashSeen, splashSeen } from '../../src/ui/lib/splashFlag';

const fake = (seed: Record<string, string> = {}) => {
  const m = new Map(Object.entries(seed));
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, has: (k: string) => m.has(k) };
};

describe('the splash shows once per stored session (QA 2026-12-05)', () => {
  it('a clean profile has not seen it', () => {
    expect(splashSeen(fake())).toBe(false);
  });
  it('after it runs the flag is stored and a reload sees it', () => {
    const s = fake(); markSplashSeen(s);
    expect(s.has(SPLASH_KEY)).toBe(true);
    expect(splashSeen(s)).toBe(true);
  });
  it('clearing storage brings it back', () => {
    const s = fake(); markSplashSeen(s);
    expect(splashSeen(fake())).toBe(false);
  });
  it('a storage that throws (private mode) never breaks the app', () => {
    const boom = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); } };
    expect(splashSeen(boom)).toBe(false);
    expect(() => markSplashSeen(boom)).not.toThrow();
  });
});
