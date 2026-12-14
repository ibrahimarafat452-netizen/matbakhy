import { describe, expect, it } from 'vitest';
import { greetingFor, ingChip, periodOf, servChip, W } from '../../src/ui/components/world/worldCopy';

// Ibrahim via main 2026-12-14 (point 11): the numerals a cook reads are Latin digits now - Arabic-Indic 5 is a closed
// circle that read as a zero. Only the digit form changed here; the plural rules are untouched.

describe('world copy', () => {
  it('plural chips follow the approved copy', () => {
    // main 2026-12-05: Arabic-Indic digits in the chips; 1 and 2 stay words («مكون واحد»، «مكونين»، «فرد واحد»، «فردين»)
    expect([1, 2, 3, 10, 11].map(ingChip)).toEqual(['مكون واحد', 'مكونين', '3 مكونات', '10 مكونات', '11 مكون']);
    expect([1, 2, 5, 11].map(servChip)).toEqual(['فرد واحد', 'فردين', '5 أفراد', '11 فرد']);
  });
  it('periods cover the 24 hours with the approved boundaries', () => {
    expect([0, 4, 5, 11, 12, 16, 17, 23].map(periodOf)).toEqual(['night', 'night', 'morning', 'morning', 'noon', 'noon', 'evening', 'evening']);
  });
  it('greeting alternates by day', () => {
    expect(greetingFor(8, 0)).toBe(W.greet.morning[0]);
    expect(greetingFor(8, 1)).toBe(W.greet.morning[1]);
  });
  it('copy never uses forbidden words', () => {
    const all = JSON.stringify(W);
    for (const bad of ['الفار', 'الفأر', 'أكلة النهارده']) expect(all.includes(bad), bad).toBe(false);
  });
});
