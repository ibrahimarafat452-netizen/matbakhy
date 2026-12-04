import { describe, expect, it } from 'vitest';
import { dayKey, resetAtSec } from '../../functions/_lib/quota';
import { cairoTime } from '@/lib/time';

// The quota day is the Africa/Cairo calendar day: reset at midnight Cairo, DST-aware (Egypt: UTC+2 winter,
// UTC+3 from the last Friday of April to the last Thursday of October).

describe('dayKey (Africa/Cairo calendar day)', () => {
  it('counts 22:30 UTC as the next Cairo day in winter (00:30 Cairo)', () => {
    expect(dayKey(Date.UTC(2026, 0, 15, 22, 30))).toBe('20260116');
  });
  it('counts 21:30 UTC as the same Cairo day in winter (23:30 Cairo)', () => {
    expect(dayKey(Date.UTC(2026, 0, 15, 21, 30))).toBe('20260115');
  });
  it('counts 21:30 UTC as the next Cairo day in summer DST (00:30 Cairo)', () => {
    expect(dayKey(Date.UTC(2026, 6, 15, 21, 30))).toBe('20260716');
  });
});

describe('resetAtSec (midnight Africa/Cairo, DST-aware)', () => {
  it('January: next Cairo midnight is 22:00 UTC (UTC+2)', () => {
    const now = Date.UTC(2026, 0, 15, 15, 0); // 17:00 Cairo
    expect(resetAtSec(now)).toBe(Date.UTC(2026, 0, 15, 22, 0) / 1000);
  });
  it('July: next Cairo midnight is 21:00 UTC (UTC+3, DST)', () => {
    const now = Date.UTC(2026, 6, 15, 15, 0); // 18:00 Cairo
    expect(resetAtSec(now)).toBe(Date.UTC(2026, 6, 15, 21, 0) / 1000);
  });
  it('just after midnight Cairo still targets the following midnight', () => {
    const now = Date.UTC(2026, 0, 15, 22, 0, 1); // 00:00:01 Cairo
    expect(resetAtSec(now)).toBe(Date.UTC(2026, 0, 16, 22, 0) / 1000);
  });
  it('renders for the user as 12:00 AM Cairo (designer copy: بعد منتصف الليل بتوقيت القاهرة)', () => {
    expect(cairoTime(resetAtSec(Date.UTC(2026, 0, 15, 15, 0)))).toBe('12:00 ص');
    expect(cairoTime(resetAtSec(Date.UTC(2026, 6, 15, 15, 0)))).toBe('12:00 ص');
  });
});
