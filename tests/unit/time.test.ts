import { describe, expect, it } from 'vitest';
import { cairoTime } from '@/lib/time';

describe('cairoTime', () => {
  it('renders UTC midnight as 2:00 AM Cairo in winter (UTC+2)', () => {
    expect(cairoTime(Date.UTC(2026, 0, 16) / 1000)).toBe('2:00 ص');
  });
  it('renders UTC midnight as 3:00 AM Cairo during Egypt DST (UTC+3)', () => {
    expect(cairoTime(Date.UTC(2026, 6, 16) / 1000)).toBe('3:00 ص');
  });
});
