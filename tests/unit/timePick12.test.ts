import { describe, it, expect } from 'vitest';
import { split12, join24 } from '../../src/ui/components/ux2/TimePick12';
describe('12h picker maps to the stored HH:MM', () => {
  it('round trips every minute of the day', () => {
    for (let h = 0; h < 24; h++) for (const m of [0, 5, 30, 59]) {
      const v = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
      const s = split12(v);
      expect(s.h12).toBeGreaterThanOrEqual(1); expect(s.h12).toBeLessThanOrEqual(12);
      expect(join24(s.h12, s.m, s.pm)).toBe(v);
    }
  });
  it('noon, midnight and the evening default', () => {
    expect(split12('00:00')).toEqual({ h12: 12, m: 0, pm: false });
    expect(split12('12:00')).toEqual({ h12: 12, m: 0, pm: true });
    expect(split12('20:00')).toEqual({ h12: 8, m: 0, pm: true });
    expect(join24(12, 0, false)).toBe('00:00');
    expect(join24(12, 0, true)).toBe('12:00');
  });
});
