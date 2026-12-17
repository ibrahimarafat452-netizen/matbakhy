// POST /api/ev: usage beacon (event names only). GET /api/ev?key=...&days=7: owner read of daily totals (404 unless EV_VIEW_KEY is set and matches).
import { corsHeaders } from '../_lib/http';
import { parseBeacon, readDays, readDevices, recordDevice, recordEvents, evEnabled } from '../_lib/events';
import type { Env } from '../_lib/types';

interface Ctx { request: Request; env: Env }
const H = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' };

export const onRequestPost = async ({ request, env }: Ctx) => {
  const cors = corsHeaders(env, request);
  if (!evEnabled(env)) return new Response(null, { status: 204, headers: { ...H, ...cors } });
  const parsed = parseBeacon(await request.text());
  if (!parsed) return new Response(null, { status: 400, headers: { ...H, ...cors } });
  try {
    await recordEvents(env, parsed.events, parsed.src, undefined, parsed.p);
    if (parsed.dev) await recordDevice(env, parsed.dev, parsed.events.includes('generate'));
  } catch { /* counting must never surface an error */ }
  return new Response(null, { status: 204, headers: { ...H, ...cors } });
};

export const onRequestGet = async ({ request, env }: Ctx) => {
  const u = new URL(request.url);
  if (!env.EV_VIEW_KEY || u.searchParams.get('key') !== env.EV_VIEW_KEY || !env.QUOTA_KV) return new Response('Not found', { status: 404 });
  const days = Math.min(30, Math.max(1, Number(u.searchParams.get('days') ?? 7) || 7));
  const rows = await readDays(env, days);
  const totals: Record<string, number> = {};
  for (const r of rows) for (const [k, n] of Object.entries(r.c)) totals[k] = (totals[k] ?? 0) + n;
  // main 2026-12-16: unique / returning / reached-a-generation devices, aggregated numbers only.
  const devices = await readDevices(env);
  return new Response(JSON.stringify({ days: rows, totals, devices }, null, 1), { headers: { ...H, 'content-type': 'application/json; charset=utf-8' } });
};

export const onRequestOptions = ({ request, env }: Ctx) =>
  new Response(null, { status: 204, headers: { ...corsHeaders(env, request), 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400' } });
