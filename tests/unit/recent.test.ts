import { describe, expect, it } from 'vitest';
import { pushRecent, readRecent } from '../../src/ui/hooks/recentDishes';
const mk = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } }; };
describe('recent dishes memory', () => {
  it('keeps order, de-duplicates and caps at 40', () => {
    const s = mk();
    pushRecent(['أ', 'ب'], s); pushRecent(['أ', 'ج'], s);
    expect(readRecent(s)).toEqual(['ب', 'أ', 'ج']);
    pushRecent(Array.from({ length: 50 }, (_, i) => `d${i}`), s);
    expect(readRecent(s)).toHaveLength(40);
    expect(readRecent(s).at(-1)).toBe('d49');
  });
  it('survives corrupt storage', () => { const s = mk(); s.setItem('matbakhy:recent:v1', '{bad'); expect(readRecent(s)).toEqual([]); });
});
