import { describe, expect, it } from 'vitest';
import { SPLASH_KEY, markSplashSeen, splashSeen } from '../../src/ui/lib/splashFlag';

const fake = (seed: Record<string, string> = {}) => {
  const m = new Map(Object.entries(seed));
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, has: (k: string) => m.has(k) };
};

describe('the splash shows on every open (owner 2026-12-05)', () => {
  it('a clean profile sees it', () => {
    expect(splashSeen(fake())).toBe(false);
  });
  it('finishing it stores nothing, so the next open shows it again', () => {
    const s = fake(); markSplashSeen(s);
    expect(s.has(SPLASH_KEY)).toBe(false);
    expect(splashSeen(s)).toBe(false);
  });
  it('the old once-per-browser key no longer skips it', () => {
    expect(splashSeen(fake({ 'matbakhy:splash:v1': '1' }))).toBe(false);
  });
  it('only the harness key skips it', () => {
    expect(splashSeen(fake({ [SPLASH_KEY]: '1' }))).toBe(true);
  });
  it('a storage that throws (private mode) never breaks the app', () => {
    const boom = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); } };
    expect(splashSeen(boom)).toBe(false);
    expect(() => markSplashSeen(boom)).not.toThrow();
  });
});
