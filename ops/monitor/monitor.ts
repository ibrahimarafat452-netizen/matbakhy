// Scheduled monitor (separate free Worker with a cron trigger; NOT part of the Pages deploy, nothing here is deployed yet).
// Reads three daily counters from the quota KV, alerts once per metric per day at >= 80% of its limit, and sends one daily line.
// Reads only: it writes at most 3 small dedup keys per day (KV free allows 1,000 writes/day).
import { dayKey } from '../../functions/_lib/quota';

export interface KVLike {
  get(k: string): Promise<string | null>;
  put(k: string, v: string, o?: { expirationTtl?: number }): Promise<void>;
}
export interface MonitorEnv {
  QUOTA_KV: KVLike;
  GLOBAL_DAILY_CAP?: string;     // same value as the app (300 proposed). Empty/0 = metric not limited, reported only.
  KV_WRITES_LIMIT?: string;      // 1000 (documented: https://developers.cloudflare.com/kv/platform/limits/)
  HEDGE_DAILY_BUDGET?: string;   // ESTIMATE, not a platform limit: hedged requests/day we accept before provider calls near capacity
  ALERT_PERCENT?: string;        // default 80
  ALERT_WEBHOOK_URL?: string;    // Telegram sendMessage URL or any JSON webhook (secret)
  ALERT_CHAT_ID?: string;        // Telegram chat id (secret)
  DAILY_LINE_HOUR_CAIRO?: string; // default 22
}
export interface Reading { metric: 'kvw' | 'global' | 'hedge'; used: number; limit: number; pct: number; limitKind: 'documented' | 'configured' | 'estimate' }

// m:<kind>:<yyyy-mm-dd> uses the app's fixed UTC+2 day (see functions/_lib/handler.ts and chain.ts); q:g uses the Cairo yyyyMMdd day.
export const mDay = (ts: number) => new Date(ts + 2 * 3600_000).toISOString().slice(0, 10);
const num = (v: string | null | undefined) => Number(v) || 0;

export async function readAll(env: MonitorEnv, ts: number): Promise<Reading[]> {
  const [kvw, g, h] = await Promise.all([
    env.QUOTA_KV.get(`m:kvw:${mDay(ts)}`),
    env.QUOTA_KV.get(`q:g:${dayKey(ts)}`),
    env.QUOTA_KV.get(`m:hedge:${mDay(ts)}`),
  ]);
  const mk = (metric: Reading['metric'], used: number, limit: number, limitKind: Reading['limitKind']): Reading =>
    ({ metric, used, limit, pct: limit > 0 ? Math.round((used / limit) * 100) : 0, limitKind });
  return [
    mk('kvw', num(kvw), num(env.KV_WRITES_LIMIT) || 1000, 'documented'),
    mk('global', num(g), num(env.GLOBAL_DAILY_CAP), 'configured'),
    mk('hedge', num(h), num(env.HEDGE_DAILY_BUDGET) || 150, 'estimate'),
  ];
}

export const overThreshold = (r: Reading, env: MonitorEnv) => r.limit > 0 && r.used * 100 >= r.limit * (num(env.ALERT_PERCENT) || 80) // exact, no rounding;
const line = (r: Reading) => `${r.metric} ${r.used}/${r.limit || 'n/a'} (${r.limit ? r.pct + '%' : 'no limit set'}, ${r.limitKind})`;

export async function notify(env: MonitorEnv, text: string, fetcher: typeof fetch = fetch): Promise<boolean> {
  if (!env.ALERT_WEBHOOK_URL) { console.warn('monitor: no ALERT_WEBHOOK_URL set, message not sent:', text); return false; }
  try {
    const res = await fetcher(env.ALERT_WEBHOOK_URL, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: env.ALERT_CHAT_ID, text }),
    });
    return res.ok;
  } catch { return false; }
}

/** One cron run. Returns what it did so tests (and logs) can show the evidence. */
export async function run(env: MonitorEnv, ts: number, fetcher: typeof fetch = fetch) {
  const readings = await readAll(env, ts);
  const sent: string[] = [];
  for (const r of readings.filter((x) => overThreshold(x, env))) {
    const mark = `ops:alert:${r.metric}:${mDay(ts)}`;
    if (await env.QUOTA_KV.get(mark)) continue; // once per metric per day
    if (await notify(env, `Matbakhy alert: ${line(r)}`, fetcher)) {
      await env.QUOTA_KV.put(mark, '1', { expirationTtl: 2 * 86400 });
      sent.push(`alert:${r.metric}`);
    }
  }
  const cairoHour = new Date(ts + 2 * 3600_000).getUTCHours();
  if (cairoHour === (Number(env.DAILY_LINE_HOUR_CAIRO) || 22)) {
    const mark = `ops:daily:${mDay(ts)}`;
    if (!(await env.QUOTA_KV.get(mark))) {
      if (await notify(env, `Matbakhy daily ${mDay(ts)}: ${readings.map(line).join(' | ')}`, fetcher)) {
        await env.QUOTA_KV.put(mark, '1', { expirationTtl: 2 * 86400 });
        sent.push('daily');
      }
    }
  }
  return { readings, sent };
}

export default {
  async scheduled(_e: unknown, env: MonitorEnv) { console.info(JSON.stringify(await run(env, Date.now()))); },
};
