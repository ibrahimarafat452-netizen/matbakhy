import { describe, expect, it } from 'vitest';
import { greeting } from '../../src/ui/components/home/OpeningScene';

// owner-approved schedule (2026-12-02, final): صباح الفل 5-12, عصارية حلوة 12-17, مساء الفل 17-24, بالهنا 24-5
describe('opening-scene greeting schedule', () => {
  it('hits the four windows at their boundaries', () => {
    expect(greeting(5)).toBe('صباح الفل!');
    expect(greeting(11)).toBe('صباح الفل!');
    expect(greeting(12)).toBe('عصاريّة حلوة!');
    expect(greeting(16)).toBe('عصاريّة حلوة!');
    expect(greeting(17)).toBe('مساء الفل!');
    expect(greeting(23)).toBe('مساء الفل!');
    expect(greeting(0)).toBe('بالهنا!');
    expect(greeting(4)).toBe('بالهنا!');
  });
});
