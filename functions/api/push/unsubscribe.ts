// POST /api/push/unsubscribe {endpoint}: removes a subscription. A KV delete is counted in the separate delete quota
// (free: 1,000/day), not in the 1,000 writes/day, but it still goes through the push gate so it cannot be spammed.
import { corsHeaders, json } from '../../_lib/http';
import { takeBudget, gateClass } from '../../_lib/gate';
import { validEndpoint } from '../../_lib/webpush';
import { MEALS, bucketOf, legacyTimeKey, subKey, timeKey } from '../../_lib/pushSchedule';
import { subId } from './subscribe';
import type { Env } from '../../_lib/types';

export const onRequestPost = async ({ request, env }: { request: Request; env: Env }) => {
  const headers = corsHeaders(env, request);
  if (env.REMINDERS_PUSH !== '1' || !env.QUOTA_KV) return json({ error: { code: 'NOT_FOUND' } }, 404, headers);
  let b: { endpoint?: unknown };
  try { b = (await request.json()) as typeof b; } catch { return json({ error: { code: 'INVALID_REQUEST' } }, 400, headers); }
  if (!validEndpoint(b.endpoint)) return json({ error: { code: 'INVALID_REQUEST' } }, 400, headers);
  const id = await subId(b.endpoint);
  const key = subKey(bucketOf(id), id);
  const raw = await env.QUOTA_KV.get(key);
  if (raw === null) return json({ ok: true }, 200, headers);
  let slots: Record<string, number> = {};
  try { slots = (JSON.parse(raw) as { s?: Record<string, number> }).s ?? {}; } catch { /* old record */ }
  const gate = await takeBudget(env, request, gateClass(env, 'ps'), 0, Date.now());
  if (!gate.ok) return json({ error: { code: 'RATE_LIMITED' } }, 429, headers);
  // main 2026-12-16: both key formats go, so an unsubscribed phone cannot be reached through a key left from before the change
  for (const m of MEALS) if (typeof slots[m] === 'number') { await env.QUOTA_KV.delete(timeKey(m, slots[m]!, id)); await env.QUOTA_KV.delete(legacyTimeKey(m, slots[m]!, id)); }
  await env.QUOTA_KV.delete(key);
  return json({ ok: true }, 200, headers);
};

export const onRequestOptions = ({ request, env }: { request: Request; env: Env }) =>
  new Response(null, { status: 204, headers: { ...corsHeaders(env, request), 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400' } });
