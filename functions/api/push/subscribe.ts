// POST /api/push/subscribe {endpoint, meals?, times?}: stores one subscription for the meal-reminder cron.
// times = {breakfast:'HH:MM', lunch, dinner} (Cairo wall clock, what the settings pickers show). Each picked minute is rounded
// to the cron's 5-minute step and indexed as one key per meal (pv2:<HHMM>:<meal>:<id>, endpoint in the key's metadata), so the cron
// lists exactly the keys due now with ONE list per run (before 2026-12-16 it listed one prefix per meal). A meta key
// (ps:<bucket>:<id>) remembers the mask and slots to detect changes and delete stale keys.
// Writes: 1 meta + 1 per changed meal slot; 0 for a repeat call; refresh about every 20 days (TTL 45 days). All writes pass the push budget (gate.ts).
// No device id, no keys, no user data is stored: the push-service URL, the meal mask, the slots and a timestamp.
import { corsHeaders, json } from '../../_lib/http';
import { takeBudget, gateClass } from '../../_lib/gate';
import { dayKey } from '../../_lib/quota';
import { validEndpoint } from '../../_lib/webpush';
import { MEALS, MEAL_BIT, bucketOf, legacyTimeKey, subKey, timeKey, wantedSlots, type Meal } from '../../_lib/pushSchedule';
import type { Env } from '../../_lib/types';

export const SUB_TTL_SEC = 45 * 86400;
const REFRESH_MS = 20 * 86400_000;

export async function subId(endpoint: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint));
  return [...new Uint8Array(d)].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('');
}

type Meta = { e?: string; m?: number; t?: number; s?: Partial<Record<Meal, number>> };

export const onRequestPost = async ({ request, env }: { request: Request; env: Env }) => {
  const headers = corsHeaders(env, request);
  if (env.REMINDERS_PUSH !== '1' || !env.QUOTA_KV) return json({ error: { code: 'NOT_FOUND' } }, 404, headers);
  let b: { endpoint?: unknown; meals?: unknown; times?: unknown };
  try { b = (await request.json()) as typeof b; } catch { return json({ error: { code: 'INVALID_REQUEST' } }, 400, headers); }
  if (!validEndpoint(b.endpoint)) return json({ error: { code: 'INVALID_REQUEST' } }, 400, headers);
  const wanted = Array.isArray(b.meals) ? b.meals.filter((m): m is Meal => (MEALS as unknown[]).includes(m)) : MEALS;
  const mask = wanted.reduce((a, m) => a | MEAL_BIT[m], 0);
  if (!mask) return json({ error: { code: 'INVALID_REQUEST' } }, 400, headers);
  const times = b.times && typeof b.times === 'object' ? (b.times as Partial<Record<Meal, unknown>>) : undefined;
  const slots = wantedSlots(wanted, times);

  const id = await subId(b.endpoint);
  const key = subKey(bucketOf(id), id);
  const now = Date.now();
  let cur: Meta | null;
  try { const raw = await env.QUOTA_KV.get(key); cur = raw ? JSON.parse(raw) : null; } catch { return json({ error: { code: 'AI_UNAVAILABLE' } }, 503, headers); }
  const same = (a?: Partial<Record<Meal, number>>) => MEALS.every((m) => (a?.[m] ?? null) === (slots[m] ?? null));
  if (cur && cur.m === mask && same(cur.s) && typeof cur.t === 'number' && now - cur.t < REFRESH_MS) return json({ ok: true, unchanged: true }, 200, headers); // 0 writes

  // counted per subscription id, not per IP: one phone changing its own meal times is the only thing that spends it
  const gate = await takeBudget(env, request, gateClass(env, 'ps'), 1, now, id);
  if (!gate.ok) {
    // main 2026-12-04: the account-wide cap is what decides how many people the reminder can carry, so every trip
    // leaves a trace with real demand behind it: the Cairo day, how many devices changed a time that day, and how
    // many times the cap was hit. A trip is rare, so the two writes it costs are affordable; a normal call writes none.
    if (gate.reason === 'global') await logCapTrip(env, now, id);
    return json({ error: { code: 'RATE_LIMITED' } }, 429, headers);
  }
  // KV write budget gone (free plan: 1,000/day, account-wide): answer a quiet 503 instead of an unhandled 500. The client
  // treats any non-ok as "try again later" and shows nothing; the local reminder keeps working.
  try {
    for (const m of MEALS) {
      const slot = slots[m];
      if (slot !== undefined && !(cur && same(cur.s) && cur.s?.[m] === slot && now - (cur.t ?? 0) < REFRESH_MS)) await env.QUOTA_KV.put(timeKey(m, slot, id), '1', { expirationTtl: SUB_TTL_SEC, metadata: { e: b.endpoint } });
      const old = cur?.s?.[m];
      if (old !== undefined && old !== slot) await env.QUOTA_KV.delete(timeKey(m, old, id)); // a moved or switched-off meal must not fire at its old minute
      // main 2026-12-16: the pre-pv2 key for this meal is dropped here too, so a phone that changes a time never carries both
      if (slot !== undefined) await env.QUOTA_KV.delete(legacyTimeKey(m, slot, id));
    }
    const meta: Meta = { e: b.endpoint, m: mask, t: now, s: slots };
    await env.QUOTA_KV.put(key, JSON.stringify(meta), { expirationTtl: SUB_TTL_SEC });
  } catch { return json({ error: { code: 'AI_UNAVAILABLE' } }, 503, headers); }
  return json({ ok: true, slots }, 200, headers);
};

export const onRequestOptions = ({ request, env }: { request: Request; env: Env }) =>
  new Response(null, { status: 204, headers: { ...corsHeaders(env, request), 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400' } });

/** One line per account-cap trip: the Cairo day, how many devices changed a time that day, and the running trip count. Never throws. */
async function logCapTrip(env: Env, now: number, id: string): Promise<void> {
  const kv = env.QUOTA_KV;
  const day = dayKey(now);
  let trips = 1;
  let devices = 0;
  if (kv) {
    try {
      trips = (Number(await kv.get(`wb:trips:ps:${day}`)) || 0) + 1;
      await kv.put(`wb:trips:ps:${day}`, String(trips), { expirationTtl: 3 * 86400 });
    } catch { /* the log line still carries the day */ }
    try {
      const list = await kv.list?.({ prefix: 'wb:sub:ps:' });
      devices = (list?.keys ?? []).filter((k) => k.name.endsWith(`:${day}`)).length;
    } catch { /* a missing device count must not hide the trip */ }
  }
  console.error(JSON.stringify({ event: 'push_cap_tripped', day, trips, devices, device: id.slice(0, 8) }));
}
