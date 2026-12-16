// POST /api/note: rating-screen written note (low ratings 1-3 stars). Stored as internal KV feedback (nt:),
// never served back into the app (only /internal/notes, key-gated). Abuse protection mirrors /api/report:
// 5 notes per device per day (main 8:10 AM), URLs stripped, text capped at 280 chars, device cookie required.
import { corsHeaders, json, newRequestId } from '../_lib/http';
import { takeBudget, gateClass } from '../_lib/gate';
import { ensureDevice, deviceCookie, signDevice, dayKey } from '../_lib/quota';
import type { Env } from '../_lib/types';

interface PagesContext<E> {
  request: Request;
  env: E;
}

const MAX_PER_DAY = 5;
const stripUrls = (t: string) => t.replace(/\S*(https?:\/\/|www\.)\S*/gi, ' ').replace(/\s+/g, ' ').trim();

export const onRequestPost = async ({ request, env }: PagesContext<Env>) => {
  const headers = { ...corsHeaders(env, request) };
  let body: unknown;
  try { body = await request.json(); } catch { return json({ error: { code: 'INVALID_REQUEST' } }, 400, headers); }
  const b = body as Record<string, unknown>;
  const stars = typeof b.stars === 'number' && Number.isInteger(b.stars) && b.stars >= 1 && b.stars <= 5 ? b.stars : 0;
  const text = typeof b.text === 'string' ? stripUrls(b.text).slice(0, 280) : '';
  const suggestion = b.kind === 'suggestion'; // app-wide suggestion from settings (2026-12-04): text only, no stars
  if ((!stars && !suggestion) || !text) return json({ error: { code: 'INVALID_REQUEST' } }, 400, headers);
  if (!env.QUOTA_KV) return json({ error: { code: 'AI_UNAVAILABLE' } }, 503, headers);

  // shared write budget: per-IP cap + one global daily cap for all feedback (docs/KV-BUDGET.md); each accepted entry spends 2 writes
  const gate = await takeBudget(env, request, gateClass(env, 'fb'), 2);
  if (!gate.ok) return json({ error: { code: 'RATE_LIMITED' } }, 429, headers);

  const device = await ensureDevice(request, env);
  const now = Date.now();
  const countKey = `nt:c:${device.id}:${dayKey(now)}`;
  const used = Number(await env.QUOTA_KV.get(countKey)) || 0;
  if (used >= MAX_PER_DAY) return json({ error: { code: 'RATE_LIMITED' } }, 429, headers);

  const dishId = typeof b.dishId === 'string' && /^[\w:.-]{1,40}$/.test(b.dishId) ? b.dishId : undefined;
  const dishName = dishId && typeof b.dishName === 'string' ? stripUrls(b.dishName).slice(0, 60) : undefined;
  const entry = suggestion ? { kind: 'suggestion', text, ts: new Date(now).toISOString() } : { stars, text, ts: new Date(now).toISOString(), ...(dishId ? { dishId, dishName } : {}) };
  // one write for the entry, one for the per-device counter (5/day cap keeps this tiny against the 1,000/day budget)
  const noteKey = `nt:${dayKey(now)}:${newRequestId()}`;
  await env.QUOTA_KV.put(noteKey, JSON.stringify(entry), { expirationTtl: 90 * 86400 });
  await env.QUOTA_KV.put(countKey, String(used + 1), { expirationTtl: 3 * 86400 });
  // main 2026-12-16 (Ibrahim via main): the owner's notes view reads ONE key instead of listing the whole nt: prefix on
  // every visit. This index holds the newest keys; a lost update (two notes in the same instant) only means the view
  // shows one fewer row - the entry itself is never lost, and the view rebuilds the index if it is missing.
  await pushNoteIndex(env, noteKey);

  return json({ ok: true }, 200, {
    ...headers,
    ...(device.isNew ? { 'set-cookie': deviceCookie(device, env, await signDevice(device.id, env)) } : {}),
  });
};

export const NOTE_INDEX_KEY = 'nt:idx';
const NOTE_INDEX_MAX = 200;
/** Newest-first list of note keys. Never throws: a missing index only costs the viewer one rebuild. */
async function pushNoteIndex(env: Env, noteKey: string): Promise<void> {
  try {
    const raw = await env.QUOTA_KV!.get(NOTE_INDEX_KEY);
    const list = raw ? (JSON.parse(raw) as unknown[]) : [];
    const next = [noteKey, ...list.filter((k) => k !== noteKey)].slice(0, NOTE_INDEX_MAX);
    await env.QUOTA_KV!.put(NOTE_INDEX_KEY, JSON.stringify(next), { expirationTtl: 90 * 86400 });
  } catch { /* the entry is stored; the index rebuilds on the next view */ }
}

export const onRequestOptions = ({ request, env }: PagesContext<Env>) =>
  new Response(null, {
    status: 204,
    headers: {
      ...corsHeaders(env, request),
      'access-control-allow-methods': 'POST, OPTIONS',
      'access-control-allow-headers': 'content-type',
      'access-control-max-age': '86400',
    },
  });
