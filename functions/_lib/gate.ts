// Shared write-budget gate for the small KV-writing endpoints (feedback notes/reports, push subscriptions).
// Free KV allows 1,000 writes/day per account, shared by everything (see docs/KV-BUDGET.md).
//
// Two checks, both cheap in writes:
//  - a per-IP cap per class: the count lives in isolate memory and is written to KV only at count 1 and at the cap
//    (2 writes per IP per day at most). A client hopping between isolates gets at most `ipCap` per isolate.
//  - a global cap per class per Cairo day: read from KV on every call (reads are free: 100k/day), incremented in
//    memory, flushed to KV every `step` accepted calls (so the counter costs 1/step extra writes). A recycled
//    isolate can lose up to step-1 counts, so the real total can overshoot the class cap by a few writes.
// Everything fails closed on a KV read error (the endpoint answers 429) and open on a KV write error.
import { dayKey, ipHash } from './quota';
import type { Env, KV } from './types';

export interface GateClass { name: string; ipCap: number; globalCap: number; step: number; /** when set, the per-caller cap counts per `subject` (a device/subscription id) instead of per IP */ subCap?: number }

/** Defaults sized in docs/KV-BUDGET.md. Env overrides: FB_DAILY_CAP, FB_IP_CAP, PUSH_SUB_DAILY_CAP, PUSH_SUB_IP_CAP. */
export const gateClass = (env: Env, name: 'fb' | 'ps'): GateClass => {
  const n = (v: string | undefined, d: number) => Math.max(1, Number(v) || d);
  return name === 'fb'
    ? { name, ipCap: n(env.FB_IP_CAP, 6), globalCap: n(env.FB_DAILY_CAP, 60), step: 5 }
    : { name, ipCap: n(env.PUSH_SUB_IP_CAP, 3), globalCap: n(env.PUSH_SUB_DAILY_CAP, 40), step: 5, subCap: n(env.PUSH_SUB_DEVICE_CAP, 30) };
};

const mem = new Map<string, number>();
const trim = () => { if (mem.size > 5000) mem.clear(); };
const put = async (kv: KV, key: string, n: number) => { try { await kv.put(key, String(n), { expirationTtl: 3 * 86400 }); } catch { /* memory copy still counts */ } };

export type GateResult = { ok: true } | { ok: false; reason: 'ip' | 'global' | 'unavailable' };

/** Takes one unit of budget for `cls`. `units` is how many KV writes the caller is about to spend. */
export async function takeBudget(env: Env, request: Request, cls: GateClass, units = 1, now = Date.now(), subject?: string): Promise<GateResult> {
  const kv = (globalThis as any).__wrapKV(env.QUOTA_KV);
  if (!kv) return { ok: false, reason: 'unavailable' };
  const day = dayKey(now);
  // main 2026-12-04: mobile carriers in Egypt put thousands of people behind one NAT address, so a per-IP cap
  // punishes a stranger for someone else's traffic. When the caller has a stable id (a push subscription id),
  // the per-caller cap counts that instead, and only that device's own changes spend it.
  const perSubject = !!subject && cls.subCap !== undefined;
  const ipKey = perSubject ? `wb:sub:${cls.name}:${subject}:${day}` : `wb:ip:${cls.name}:${await ipHash(request, env)}:${day}`;
  const perCap = perSubject ? cls.subCap! : cls.ipCap;
  const gKey = `wb:g:${cls.name}:${day}`;
  let ipKv: number; let gKv: number;
  try { ipKv = Number(await kv.get(ipKey)) || 0; gKv = Number(await kv.get(gKey)) || 0; } catch { return { ok: false, reason: 'unavailable' }; }
  const ip = Math.max(ipKv, mem.get(ipKey) ?? 0);
  const g = Math.max(gKv, mem.get(gKey) ?? 0);
  if (ip >= perCap) return { ok: false, reason: 'ip' };
  if (g + units > cls.globalCap) return { ok: false, reason: 'global' };
  mem.set(ipKey, ip + 1);
  mem.set(gKey, g + units);
  trim();
  if (ip === 0 || ip + 1 >= perCap) await put(kv, ipKey, ip + 1);
  if (Math.floor((g + units) / cls.step) > Math.floor(g / cls.step)) await put(kv, gKey, g + units);
  return { ok: true };
}

/** Test helper: forget in-memory counts. */
export const resetGateMemory = () => mem.clear();
