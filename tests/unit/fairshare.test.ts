import { describe, expect, it } from 'vitest';
import {
  defaultConfig,
  deviceLimit,
  deviceTier,
  effectiveDevices,
  extraAllowance,
  extraTierClosed,
  generalPoolSize,
  guaranteedFor,
  sliceIndex,
} from '../../functions/_lib/fairshare';

// Lead-mandated device scales: 30 / 100 / 300 / 1000 devices.
// Budgets (measured 2026-12-01): Groq 240 + Workers AI 170 + OpenRouter 50 + Gemini 20 = 480/day.
// Reserved pool = 3 x max(devices, 100) funded by Groq/Workers/OpenRouter only (460 eligible).

// Fixed instants inside one Cairo day (December: UTC+2, no DST).
const SLICE0 = Date.UTC(2026, 11, 1, 22, 0, 0) + 60_000; // 00:01 Cairo
const SLICE2 = Date.UTC(2026, 11, 2, 10, 0, 0); // 12:00 Cairo
const SLICE3 = Date.UTC(2026, 11, 2, 20, 0, 0); // 22:00 Cairo

const allowance = (devicesSeen: number, generalSpentToday = 0, now = SLICE2) =>
  extraAllowance({ now, devicesSeen, generalSpentToday, cfg: defaultConfig() });

describe('sliceIndex', () => {
  it('splits the Cairo day into 4 slices', () => {
    expect(sliceIndex(SLICE0)).toBe(0);
    expect(sliceIndex(Date.UTC(2026, 11, 2, 4, 0, 0))).toBe(1); // 06:00 Cairo
    expect(sliceIndex(SLICE2)).toBe(2);
    expect(sliceIndex(SLICE3)).toBe(3);
  });
});

describe('reserved pool and guaranteed tier', () => {
  it('assumes 100 devices at day start until the real count exceeds it', () => {
    expect(effectiveDevices(5, defaultConfig())).toBe(100);
    expect(effectiveDevices(300, defaultConfig())).toBe(300);
  });
  it('keeps 3 guaranteed while the reserved pool holds (30/100 devices)', () => {
    for (const d of [30, 100]) expect(guaranteedFor(d, defaultConfig())).toBe(3);
  });
  it('drops to 2 guaranteed once 3 x devices exceeds the 460 eligible budget (300/1000)', () => {
    expect(guaranteedFor(300, defaultConfig())).toBe(2); // 900 > 460
    expect(guaranteedFor(1000, defaultConfig())).toBe(2); // 3000 > 460
  });
  it('sizes the general pool after the reserved pool', () => {
    expect(generalPoolSize(100, defaultConfig())).toBe(480 - 300);
  });
});

describe('extraAllowance at the mandated device scales', () => {
  it('30 devices: capped at 4 extra (total 7)', () => {
    expect(allowance(30)).toBe(4);
  });
  it('100 devices: 1 extra (total 4)', () => {
    expect(allowance(100)).toBe(1);
  });
  it('300 devices: no extra, guaranteed only', () => {
    expect(allowance(300)).toBe(0);
  });
  it('1000 devices: no extra, guaranteed only (and guaranteed already dropped to 2)', () => {
    expect(allowance(1000)).toBe(0);
  });
});

describe('slices and carry-over', () => {
  it('later slices recover unspent capacity', () => {
    expect(allowance(30, 0, SLICE0)).toBe(3); // slice target 120 < pool 180
    expect(allowance(30, 0, SLICE3)).toBe(4); // cumulative target = full day
  });
  it('spending earlier shrinks what a slice offers', () => {
    expect(allowance(30, 100, SLICE2)).toBeLessThan(allowance(30, 0, SLICE2));
  });
});

describe('extra tier pressure', () => {
  it('closes when the general pool drops below 15%', () => {
    expect(extraTierClosed({ devicesSeen: 30, generalSpentToday: 100, cfg: defaultConfig() })).toBe(false);
    expect(extraTierClosed({ devicesSeen: 30, generalSpentToday: 160, cfg: defaultConfig() })).toBe(true);
  });
});

describe('device limit and tier', () => {
  it('extra already given is never withdrawn, cap 7', () => {
    expect(deviceLimit(4, 30, defaultConfig())).toBe(7);
    expect(deviceLimit(9, 30, defaultConfig())).toBe(7); // even if more was somehow consumed
    expect(deviceLimit(0, 30, defaultConfig())).toBe(3);
  });
  it('a device inside the guaranteed tier reports guaranteed', () => {
    const t = deviceTier({ usedToday: 2, now: SLICE2, devicesSeen: 30, generalSpentToday: 0, cfg: defaultConfig() });
    expect(t.tier).toBe('guaranteed');
    expect(t.reason).toBeUndefined();
  });
  it('a device consuming available extra reports extra', () => {
    const t = deviceTier({ usedToday: 4, now: SLICE2, devicesSeen: 30, generalSpentToday: 100, cfg: defaultConfig() });
    expect(t.tier).toBe('extra');
  });
  it('reports extra-closed under pressure and device-cap at the ceiling', () => {
    const underPressure = deviceTier({ usedToday: 4, now: SLICE2, devicesSeen: 30, generalSpentToday: 160, cfg: defaultConfig() });
    expect(underPressure).toMatchObject({ tier: 'closed', reason: 'extra-closed' });
    const atCap = deviceTier({ usedToday: 7, now: SLICE2, devicesSeen: 30, generalSpentToday: 0, cfg: defaultConfig() });
    expect(atCap).toMatchObject({ tier: 'closed', reason: 'device-cap' });
  });
});
