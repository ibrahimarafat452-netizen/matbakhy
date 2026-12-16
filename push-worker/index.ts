// Cron worker «matbakhy-push»: sends the empty meal push. A separate Worker because Pages Functions have no cron.
// It binds the SAME KV namespace as the Pages project and only READS it, zero KV writes in steady state.
//
// main 2026-12-16 (Ibrahim via main): the run used to list THREE prefixes (one per meal) on every 5-minute tick outside
// quiet hours - 204 runs x 3 = 612 list operations a day, 61% of the free 1,000/day list quota with nine devices on the
// account. One prefix now covers all three meals (the minute comes first in the key), so a run costs ONE list: 204 a day.
// The one-off move of the old pt:<meal>:<HHMM>:<id> keys is done here too (a list plus one put and one delete per key,
// at most MIGRATE_PER_RUN keys per run) and while any old key is left the run also lists the three old prefixes, so no
// subscriber misses a push during the changeover.
import { dueMinute, legacyTimePrefix, LEGACY_PREFIX, MIGRATED_KEY, MEALS, mealOfTimeKey, timePrefix, ttlSeconds, type Meal } from '../functions/_lib/pushSchedule';
import { parseJwk, sendEmptyPush, validEndpoint } from '../functions/_lib/webpush';

interface KVKey { name: string; metadata?: { e?: string } | null }
interface KVNs {
  get(k: string): Promise<string | null>;
  put(k: string, v: string, o?: { expirationTtl?: number; metadata?: { e?: string } }): Promise<void>;
  delete(k: string): Promise<void>;
  list(o: { prefix: string; limit?: number }): Promise<{ keys: KVKey[] }>;
}
export interface PushEnv { REMINDERS_PUSH?: string; VAPID_PRIVATE_JWK?: string; VAPID_SUBJECT?: string; PUSH_MAX_PER_RUN?: string; PUSH_PRUNE?: string; QUOTA_KV?: KVNs }

const SUB_TTL_SEC = 45 * 86400; // the subscribe endpoint's own TTL: a migrated key keeps the same lifetime
const MIGRATE_PER_RUN = 50;
const timeKeyOf = (meal: Meal, slotMin: number, id: string): string => timePrefix(slotMin) + `${meal}:${id}`;

/** Moves up to MIGRATE_PER_RUN old keys into the new single-prefix format. Returns the number left, or -1 if unknown. */
async function migrateLegacy(kv: KVNs): Promise<number> {
  let keys: KVKey[];
  try { keys = (await kv.list({ prefix: LEGACY_PREFIX, limit: MIGRATE_PER_RUN })).keys; } catch { return -1; }
  if (!keys.length) { try { await kv.put(MIGRATED_KEY, '1', { expirationTtl: 7 * 86400 }); } catch { /* next run tries again */ } return 0; }
  let done = 0;
  for (const k of keys) {
    const p = k.name.split(':'); // pt:<meal>:<HHMM>:<id>
    if (p.length !== 4 || !(MEALS as string[]).includes(p[1]!)) { try { await kv.delete(k.name); } catch { /* TTL */ } continue; }
    const slotMin = Number(p[2]!.slice(0, 2)) * 60 + Number(p[2]!.slice(2));
    try {
      await kv.put(timeKeyOf(p[1] as Meal, slotMin, p[3]!), '1', { expirationTtl: SUB_TTL_SEC, ...(k.metadata?.e ? { metadata: { e: k.metadata.e } } : {}) });
      await kv.delete(k.name);
      done++;
    } catch { /* leave it: the next run lists the old prefixes anyway */ }
  }
  // the last batch moved: mark the changeover finished so the next run lists one prefix only
  if (done === keys.length) { try { await kv.put(MIGRATED_KEY, '1', { expirationTtl: 7 * 86400 }); } catch { /* next run retries */ } }
  return keys.length - done;
}

export async function runScheduled(env: PushEnv, nowMs = Date.now(), fetchFn: typeof fetch = fetch): Promise<{ sent: number; skipped: string; lists?: number }> {
  if (env.REMINDERS_PUSH !== '1') return { sent: 0, skipped: 'flag-off' };
  const jwk = parseJwk(env.VAPID_PRIVATE_JWK);
  if (!jwk || !env.QUOTA_KV) return { sent: 0, skipped: 'not-configured' };
  const due = dueMinute(nowMs);
  if (!due) return { sent: 0, skipped: 'no-slot' };
  const kv = env.QUOTA_KV;
  // Free-plan budget: 50 subrequests per invocation. Each run lists one prefix (three more only while old keys remain)
  // and sends one push per due subscriber; the endpoint rides in the key metadata, so no KV get is needed. So a run can send ~45.
  const max = Math.min(45, Math.max(1, Number(env.PUSH_MAX_PER_RUN) || 45));
  const ttl = ttlSeconds(nowMs);

  let lists = 0;
  let migrating = false;
  try { migrating = (await kv.get(MIGRATED_KEY)) === null; } catch { /* treat as migrated: one list is the safe path */ }
  if (migrating) { const left = await migrateLegacy(kv); if (left !== 0) migrating = true; }

  let keys: KVKey[] = [];
  try { keys = (await kv.list({ prefix: timePrefix(due.slotMin), limit: 1000 })).keys; lists++; } catch { /* try the old prefixes below */ }
  if (migrating) {
    // the changeover: an old key still fires, so nobody loses a push while the keys move
    for (const meal of MEALS) {
      try { keys = keys.concat((await kv.list({ prefix: legacyTimePrefix(meal, due.slotMin), limit: 1000 })).keys); lists++; } catch { /* skip this meal */ }
    }
  }

  // meal order first (breakfast, lunch, dinner) then the key name: the budget is spent in a stable order, not in list order
  const order = (n: string): number => { const i = MEALS.indexOf(mealOfTimeKey(n) ?? (n.split(':')[1] as Meal)); return i < 0 ? MEALS.length : i; };
  keys.sort((a, b) => order(a.name) - order(b.name) || a.name.localeCompare(b.name));

  let sent = 0;
  let budget = max;
  // a slot holding more than one run's budget is served in rotating slices, so every subscriber is reached within ceil(n/max) runs
  const pages = Math.max(1, Math.ceil(keys.length / budget));
  const page = pages > 1 ? Math.floor(nowMs / 60_000) % pages : 0;
  for (const k of keys.slice(page * budget, page * budget + budget)) {
    const e = k.metadata?.e;
    if (!validEndpoint(e)) continue;
    const meal = mealOfTimeKey(k.name) ?? (k.name.split(':')[1] as Meal);
    const topic = `${String(meal).slice(0, 1)}${due.day.replace(/-/g, '')}`; // e.g. d20261203, max 32 chars
    budget--;
    const r = await sendEmptyPush(e, jwk, env.VAPID_SUBJECT || 'mailto:admin@matbakhy.pages.dev', { ttlSec: ttl, topic }, fetchFn);
    if (r === 'ok') sent++;
    if (r === 'gone' && env.PUSH_PRUNE === '1') { try { await kv.delete(k.name); } catch { /* expires by TTL anyway */ } }
  }
  return { sent, skipped: '', lists };
}

export default {
  async scheduled(_e: unknown, env: PushEnv, ctx: { waitUntil(p: Promise<unknown>): void }) { ctx.waitUntil(runScheduled(env).then((r) => console.info(JSON.stringify({ event: 'push_run', ...r })))); },
};
