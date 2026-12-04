import { describe, expect, it } from 'vitest';
import { greetingFor, ingChip, periodOf, servChip, W } from '../../src/ui/components/world/worldCopy';

describe('world copy', () => {
  it('plural chips follow the approved copy', () => {
    expect([1, 2, 3].map(ingChip)).toEqual(['مكون واحد', 'مكونين', '3 مكونات']);
    expect([1, 2, 5].map(servChip)).toEqual(['فرد واحد', 'فردين', '5 فرد']);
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
