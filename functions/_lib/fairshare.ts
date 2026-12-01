// Adaptive fair-share quota (owner-approved 2026-12-01): 3 guaranteed generations per device
// per Cairo day, plus up to 4 extra from the general pool when capacity allows (device cap 7).
// The extra tier closes first under pressure; the guaranteed tier is funded by a reserved pool
// drawn ONLY from Groq + Workers AI + OpenRouter budgets (Gemini free tier is never reserved;
// it sits last in the chain with immediate cutoff on 429). All state is read-increment-write
// in KV: best-effort, never exact (the accepted race documented in quota.ts applies here too).
//
// Design from the lead (2026-12-01):
//   extraAllowance(slice) = clamp(floor(remainingGeneral * SAFETY / max(devicesSeen, DEVICE_FLOOR)), 0, MAX_EXTRA)
//   deviceLimit = guaranteed + extraAlreadyConsumed  (extra given is never withdrawn), cap DEVICE_CAP
//   guaranteed drops to GUARANTEED_MIN when the reserved pool cannot cover new devices
//   4 Cairo time slices with carry-over; recompute per slice, nothing stored per device.
import { resetAtSec } from './quota';
import type { Env } from './types';

export const GUARANTEED = 3;
export const GUARANTEED_MIN = 2;
export const MAX_EXTRA = 4;
export const DEVICE_CAP = 7;
export const DEVICE_FLOOR = 30; // never divide by fewer devices than this
export const DAY_START_DEVICES = 100; // assumed until the real count exceeds it
export const SAFETY = 0.85; // never plan to spend the last 15% of capacity
export const PRESSURE_CLOSE = 0.15; // extra tier closes when general pool falls below 15%
export const SLICES_PER_DAY = 4;
export const CACHE_HIT_DAILY_MAX = 10; // free cached results per device per day

/** Provider daily budgets (generations/day), measured 2026-12-01 on the owner's keys. */
export interface ProviderBudget {
  name: string;
  dailyBudget: number;
  reservedEligible: boolean; // only Groq / Workers AI / OpenRouter fund the reserved pool
}
export const DEFAULT_BUDGETS: ProviderBudget[] = [
  { name: 'groq', dailyBudget: 240, reservedEligible: true },
  { name: 'workers-ai', dailyBudget: 170, reservedEligible: true },
  { name: 'openrouter', dailyBudget: 50, reservedEligible: true },
  { name: 'gemini', dailyBudget: 20, reservedEligible: false }, // 20 RPD free tier, last resort only
];

export type QuotaTier = 'guaranteed' | 'extra' | 'closed';

export interface FairShareConfig {
  budgets: ProviderBudget[];
  guaranteed: number;
  guaranteedMin: number;
  maxExtra: number;
  deviceCap: number;
  deviceFloor: number;
  dayStartDevices: number;
  safety: number;
  pressureClose: number;
  slicesPerDay: number;
  /** Test/dev override: skip the capacity math and offer this many extra (still capped by maxExtra). */
  fixedAllowance?: number;
}
export const defaultConfig = (): FairShareConfig => ({
  budgets: DEFAULT_BUDGETS,
  guaranteed: GUARANTEED,
  guaranteedMin: GUARANTEED_MIN,
  maxExtra: MAX_EXTRA,
  deviceCap: DEVICE_CAP,
  deviceFloor: DEVICE_FLOOR,
  dayStartDevices: DAY_START_DEVICES,
  safety: SAFETY,
  pressureClose: PRESSURE_CLOSE,
  slicesPerDay: SLICES_PER_DAY,
});

/** Env overrides (e2e/dev determinism); production runs on the measured defaults. */
export const configFromEnv = (env: Env): FairShareConfig => {
  const cfg = defaultConfig();
  if (env.QUOTA_GUARANTEED) cfg.guaranteed = Math.max(1, Number(env.QUOTA_GUARANTEED) || cfg.guaranteed);
  if (env.QUOTA_DEVICE_CAP) cfg.deviceCap = Math.max(cfg.guaranteed, Number(env.QUOTA_DEVICE_CAP) || cfg.deviceCap);
  if (env.QUOTA_MAX_EXTRA !== undefined) cfg.maxExtra = Math.max(0, Number(env.QUOTA_MAX_EXTRA) || 0);
  if (env.FAIRSHARE_FIXED_ALLOWANCE !== undefined) cfg.fixedAllowance = Math.max(0, Number(env.FAIRSHARE_FIXED_ALLOWANCE) || 0);
  return cfg;
};

/** Which 6h Cairo slice (0..3) the instant falls in. */
export const sliceIndex = (now: number, slicesPerDay = SLICES_PER_DAY): number => {
  const end = resetAtSec(now) * 1000; // next midnight Cairo (ms)
  // Two days back lands inside the PREVIOUS day for any 23-25h day, so its next midnight is today's start.
  const start = resetAtSec(end - 2 * 86_400_000) * 1000;
  const sliceLen = (end - start) / slicesPerDay; // handles 23/25h days
  return Math.min(slicesPerDay - 1, Math.max(0, Math.floor((now - start) / sliceLen)));
};

/** Devices assumed seen today until the real distinct count exceeds the assumption. */
export const effectiveDevices = (devicesSeen: number, cfg: FairShareConfig): number =>
  Math.max(devicesSeen, cfg.dayStartDevices);

/** Reserved pool size: guaranteed x assumed devices, funded by reserved-eligible budgets only. */
export const reservedPoolSize = (devicesSeen: number, cfg: FairShareConfig): number =>
  cfg.guaranteed * effectiveDevices(devicesSeen, cfg);

/** Guaranteed tier per device today; drops to the minimum when the reserved pool cannot hold. */
export const guaranteedFor = (devicesSeen: number, cfg: FairShareConfig): number => {
  const eligible = cfg.budgets.filter((b) => b.reservedEligible).reduce((s, b) => s + b.dailyBudget, 0);
  return eligible >= reservedPoolSize(devicesSeen, cfg) ? cfg.guaranteed : cfg.guaranteedMin;
};

/** General pool = everything the reserved pool does not need (all providers, incl. Gemini). */
export const generalPoolSize = (devicesSeen: number, cfg: FairShareConfig): number => {
  const total = cfg.budgets.reduce((s, b) => s + b.dailyBudget, 0);
  return Math.max(0, total - reservedPoolSize(devicesSeen, cfg));
};

/**
 * Extra generations each device may still take this slice. Cumulative slice targets give
 * carry-over: capacity a slice did not spend stays available to later slices.
 */
export function extraAllowance(args: {
  now: number;
  devicesSeen: number;
  generalSpentToday: number;
  cfg?: FairShareConfig;
}): number {
  const cfg = args.cfg ?? defaultConfig();
  if (cfg.fixedAllowance !== undefined) return Math.min(cfg.maxExtra, cfg.fixedAllowance);
  const total = cfg.budgets.reduce((s, b) => s + b.dailyBudget, 0);
  const slice = sliceIndex(args.now, cfg.slicesPerDay);
  const cumulativeTarget = (total * (slice + 1)) / cfg.slicesPerDay;
  const remainingThisSlice = Math.max(0, cumulativeTarget - args.generalSpentToday);
  const remainingGeneral = Math.min(remainingThisSlice, generalPoolSize(args.devicesSeen, cfg) - args.generalSpentToday);
  if (remainingGeneral <= 0) return 0;
  const perDevice = Math.floor((remainingGeneral * cfg.safety) / Math.max(args.devicesSeen, cfg.deviceFloor));
  return Math.min(cfg.maxExtra, Math.max(0, perDevice));
}

/** Extra tier closes under pressure: general pool below PRESSURE_CLOSE of its daily size. */
export function extraTierClosed(args: { devicesSeen: number; generalSpentToday: number; cfg?: FairShareConfig }): boolean {
  const cfg = args.cfg ?? defaultConfig();
  if (cfg.fixedAllowance !== undefined) return cfg.fixedAllowance <= 0;
  const pool = generalPoolSize(args.devicesSeen, cfg);
  if (pool <= 0) return true;
  return pool - args.generalSpentToday < pool * cfg.pressureClose;
}

/** A device's daily limit: guaranteed plus whatever extra it already consumed (never withdrawn). */
export const deviceLimit = (extraConsumed: number, devicesSeen: number, cfg: FairShareConfig): number =>
  Math.min(cfg.deviceCap, guaranteedFor(devicesSeen, cfg) + Math.max(0, extraConsumed));

/** Where a device stands, for /api/quota and the reserve path. */
export function deviceTier(args: {
  usedToday: number;
  now: number;
  devicesSeen: number;
  generalSpentToday: number;
  cfg?: FairShareConfig;
}): { tier: QuotaTier; limit: number; extraAllowance: number; reason?: 'extra-closed' | 'device-cap' } {
  const cfg = args.cfg ?? defaultConfig();
  const guaranteed = guaranteedFor(args.devicesSeen, cfg);
  const extraConsumed = Math.max(0, args.usedToday - guaranteed);
  const limit = deviceLimit(extraConsumed, args.devicesSeen, cfg);
  const allowance = extraAllowance({ now: args.now, devicesSeen: args.devicesSeen, generalSpentToday: args.generalSpentToday, cfg });
  if (args.usedToday < guaranteed) return { tier: 'guaranteed', limit, extraAllowance: allowance };
  const closed = extraTierClosed({ devicesSeen: args.devicesSeen, generalSpentToday: args.generalSpentToday, cfg });
  if (extraConsumed >= allowance || closed) {
    return { tier: 'closed', limit, extraAllowance: allowance, reason: closed ? 'extra-closed' : 'device-cap' };
  }
  return { tier: 'extra', limit, extraAllowance: allowance };
}
