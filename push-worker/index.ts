// Cron worker «matbakhy-push»: sends the empty meal push. A separate Worker because Pages Functions have no cron.
// It binds the SAME KV namespace as the Pages project and only READS it: 1 list + up to PUSH_MAX_PER_RUN gets per run,
// zero KV writes (no last-sent marker: the (day, meal, bucket) schedule is deterministic and the push Topic makes a
// rare duplicate replace itself on the phone). Dead subscriptions are not deleted here (that would be a KV op in the
// cron); they expire by TTL. Set PUSH_PRUNE=1 to delete 404/410 endpoints (uses the delete quota, not the write quota).
import { dueMinute, MEALS, timePrefix, ttlSeconds } from '../functions/_lib/pushSchedule';
import { parseJwk, sendEmptyPush, validEndpoint } from '../functions/_lib/webpush';

interface KVNs {
  get(k: string): Promise<string | null>;
  delete(k: string): Promise<void>;
  list(o: { prefix: string; limit?: number }): Promise<{ keys: { name: string; metadata?: { e?: string } | null }[] }>;
}
export interface PushEnv { REMINDERS_PUSH?: string; VAPID_PRIVATE_JWK?: string; VAPID_SUBJECT?: string; PUSH_MAX_PER_RUN?: string; PUSH_PRUNE?: string; QUOTA_KV?: KVNs }

export async function runScheduled(env: PushEnv, nowMs = Date.now(), fetchFn: typeof fetch = fetch): Promise<{ sent: number; skipped: string }> {
  if (env.REMINDERS_PUSH !== '1') return { sent: 0, skipped: 'flag-off' };
  const jwk = parseJwk(env.VAPID_PRIVATE_JWK);
  if (!jwk || !env.QUOTA_KV) return { sent: 0, skipped: 'not-configured' };
  const due = dueMinute(nowMs);
  if (!due) return { sent: 0, skipped: 'no-slot' };
  // Free-plan budget: 50 subrequests per invocation. Each run lists up to 3 prefixes (one per meal, this 5-minute step only)
  // and sends one push per due subscriber; the endpoint rides in the key metadata, so no KV get is needed. So a run can send ~45.
  const max = Math.min(45, Math.max(1, Number(env.PUSH_MAX_PER_RUN) || 45));
  const ttl = ttlSeconds(nowMs);
  const subject = env.VAPID_SUBJECT || 'mailto:admin@matbakhy.pages.dev';
  let sent = 0;
  let budget = max;
  for (const meal of MEALS) {
    if (budget <= 0) break;
    let keys: { name: string; metadata?: { e?: string } | null }[];
    try { keys = (await env.QUOTA_KV.list({ prefix: timePrefix(meal, due.slotMin), limit: 1000 })).keys; } catch { continue; }
    // a slot holding more than one run's budget is served in rotating slices, so every subscriber is reached within ceil(n/max) runs
    const pages = Math.max(1, Math.ceil(keys.length / budget));
    const page = pages > 1 ? Math.floor(nowMs / 60_000) % pages : 0;
    const topic = `${meal.slice(0, 1)}${due.day.replace(/-/g, '')}`; // e.g. d20261203, max 32 chars
    for (const k of keys.slice(page * budget, page * budget + budget)) {
      const e = k.metadata?.e;
      if (!validEndpoint(e)) continue;
      budget--;
      const r = await sendEmptyPush(e, jwk, subject, { ttlSec: ttl, topic }, fetchFn);
      if (r === 'ok') sent++;
      if (r === 'gone' && env.PUSH_PRUNE === '1') { try { await env.QUOTA_KV.delete(k.name); } catch { /* expires by TTL anyway */ } }
    }
  }
  return { sent, skipped: '' };
}

export default {
  async scheduled(_e: unknown, env: PushEnv, ctx: { waitUntil(p: Promise<unknown>): void }) { ctx.waitUntil(runScheduled(env).then((r) => console.info(JSON.stringify({ event: 'push_run', ...r })))); },
};
