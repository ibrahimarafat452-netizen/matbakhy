// Cron worker «matbakhy-push»: sends the empty meal push. A separate Worker because Pages Functions have no cron.
// It binds the SAME KV namespace as the Pages project and only READS it: 1 list + up to PUSH_MAX_PER_RUN gets per run,
// zero KV writes (no last-sent marker: the (day, meal, bucket) schedule is deterministic and the push Topic makes a
// rare duplicate replace itself on the phone). Dead subscriptions are not deleted here (that would be a KV op in the
// cron); they expire by TTL. Set PUSH_PRUNE=1 to delete 404/410 endpoints (uses the delete quota, not the write quota).
import { dueSlot, subKey, ttlSeconds, MEAL_BIT } from '../functions/_lib/pushSchedule';
import { parseJwk, sendEmptyPush, validEndpoint } from '../functions/_lib/webpush';

interface KVNs {
  get(k: string): Promise<string | null>;
  delete(k: string): Promise<void>;
  list(o: { prefix: string; limit?: number }): Promise<{ keys: { name: string }[] }>;
}
export interface PushEnv { REMINDERS_PUSH?: string; VAPID_PRIVATE_JWK?: string; VAPID_SUBJECT?: string; PUSH_MAX_PER_RUN?: string; PUSH_PRUNE?: string; QUOTA_KV?: KVNs }

export async function runScheduled(env: PushEnv, nowMs = Date.now(), fetchFn: typeof fetch = fetch): Promise<{ sent: number; skipped: string }> {
  if (env.REMINDERS_PUSH !== '1') return { sent: 0, skipped: 'flag-off' };
  const jwk = parseJwk(env.VAPID_PRIVATE_JWK);
  if (!jwk || !env.QUOTA_KV) return { sent: 0, skipped: 'not-configured' };
  const slot = dueSlot(nowMs);
  if (!slot) return { sent: 0, skipped: 'no-slot' };
  // Free-plan budget: 50 subrequests per invocation, and each subscriber costs 2 (one KV get + one push).
  // So one run can serve 24 subscribers (1 list + 24 gets + 24 pushes = 49), never 40.
  const max = Math.min(24, Math.max(1, Number(env.PUSH_MAX_PER_RUN) || 24));
  const { keys } = await env.QUOTA_KV.list({ prefix: subKey(slot.bucket, ''), limit: 1000 });
  // P4: a bucket holding more than one run's budget is served in rotating slices, so every subscriber is reached within
  // ceil(n/max) runs instead of the same first `max` on every run. Subscribers are already spread over 12 buckets at
  // subscribe time (bucketOf), so this only matters past ~288 subscribers per meal.
  const pages = Math.max(1, Math.ceil(keys.length / max));
  const page = pages > 1 ? Math.floor(nowMs / 60_000) % pages : 0;
  const slice = keys.slice(page * max, page * max + max);
  const ttl = ttlSeconds(nowMs);
  const topic = `${slot.meal.slice(0, 1)}${slot.day.replace(/-/g, '')}`; // e.g. d20261203, max 32 chars
  const subject = env.VAPID_SUBJECT || 'mailto:admin@matbakhy.pages.dev';
  let sent = 0;
  for (const k of slice) {
    let v: { e?: string; m?: number } | null;
    try { const raw = await env.QUOTA_KV.get(k.name); v = raw ? JSON.parse(raw) : null; } catch { continue; }
    if (!v || !validEndpoint(v.e) || !((v.m ?? 7) & MEAL_BIT[slot.meal])) continue;
    const r = await sendEmptyPush(v.e, jwk, subject, { ttlSec: ttl, topic }, fetchFn);
    if (r === 'ok') sent++;
    if (r === 'gone' && env.PUSH_PRUNE === '1') { try { await env.QUOTA_KV.delete(k.name); } catch { /* expires by TTL anyway */ } }
  }
  return { sent, skipped: '' };
}

export default {
  async scheduled(_e: unknown, env: PushEnv, ctx: { waitUntil(p: Promise<unknown>): void }) { ctx.waitUntil(runScheduled(env).then((r) => console.info(JSON.stringify({ event: 'push_run', ...r })))); },
};
