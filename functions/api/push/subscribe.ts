// POST /api/push/subscribe {endpoint, meals?}: stores one subscription for the meal-reminder cron.
// Writes: 1 KV write for a new subscription or a changed meal list, 1 refresh write about every 20 days (TTL 45 days),
// 0 for a repeat call. All writes pass the shared push budget (gate.ts). DELETE-free: dead endpoints expire by TTL.
// No device id, no keys, no user data is stored: just the push-service URL, the meal mask and a timestamp.
import { corsHeaders, json } from '../../_lib/http';
import { takeBudget, gateClass } from '../../_lib/gate';
import { validEndpoint } from '../../_lib/webpush';
import { MEALS, MEAL_BIT, bucketOf, subKey, type Meal } from '../../_lib/pushSchedule';
import type { Env } from '../../_lib/types';

export const SUB_TTL_SEC = 45 * 86400;
const REFRESH_MS = 20 * 86400_000;

export async function subId(endpoint: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint));
  return [...new Uint8Array(d)].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export const onRequestPost = async ({ request, env }: { request: Request; env: Env }) => {
  const headers = corsHeaders(env, request);
  if (env.REMINDERS_PUSH !== '1' || !env.QUOTA_KV) return json({ error: { code: 'NOT_FOUND' } }, 404, headers);
  let b: { endpoint?: unknown; meals?: unknown };
  try { b = (await request.json()) as typeof b; } catch { return json({ error: { code: 'INVALID_REQUEST' } }, 400, headers); }
  if (!validEndpoint(b.endpoint)) return json({ error: { code: 'INVALID_REQUEST' } }, 400, headers);
  const wanted = Array.isArray(b.meals) ? b.meals.filter((m): m is Meal => (MEALS as unknown[]).includes(m)) : MEALS;
  const mask = wanted.reduce((a, m) => a | MEAL_BIT[m], 0);
  if (!mask) return json({ error: { code: 'INVALID_REQUEST' } }, 400, headers);

  const id = await subId(b.endpoint);
  const key = subKey(bucketOf(id), id);
  const now = Date.now();
  let cur: { m?: number; t?: number } | null;
  try { const raw = await env.QUOTA_KV.get(key); cur = raw ? JSON.parse(raw) : null; } catch { return json({ error: { code: 'AI_UNAVAILABLE' } }, 503, headers); }
  if (cur && cur.m === mask && typeof cur.t === 'number' && now - cur.t < REFRESH_MS) return json({ ok: true, unchanged: true }, 200, headers); // 0 writes

  const gate = await takeBudget(env, request, gateClass(env, 'ps'), 1, now);
  if (!gate.ok) return json({ error: { code: 'RATE_LIMITED' } }, 429, headers);
  // KV write budget gone (free plan: 1,000/day, account-wide): answer a quiet 503 instead of an unhandled 500. The client
  // treats any non-ok as "try again later" and shows nothing; the local reminder keeps working.
  try { await env.QUOTA_KV.put(key, JSON.stringify({ e: b.endpoint, m: mask, t: now }), { expirationTtl: SUB_TTL_SEC }); } catch { return json({ error: { code: 'AI_UNAVAILABLE' } }, 503, headers); }
  return json({ ok: true }, 200, headers);
};

export const onRequestOptions = ({ request, env }: { request: Request; env: Env }) =>
  new Response(null, { status: 204, headers: { ...corsHeaders(env, request), 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400' } });
