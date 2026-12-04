// Monitor evidence: simulated counter values, in-memory KV (no Cloudflare, no production keys), mock webhook.
import { describe, expect, it } from 'vitest';
import { mDay, run, type KVLike, type MonitorEnv } from '../../ops/monitor/monitor';
import { dayKey } from '../../functions/_lib/quota';

const mem = () => { const m = new Map<string, string>(); return { m, kv: { get: async (k: string) => m.get(k) ?? null, put: async (k: string, v: string) => void m.set(k, v) } as KVLike }; };
const T = Date.UTC(2026, 11, 1, 12, 0); // 14:00 Cairo
const setup = (vals: { kvw?: number; g?: number; h?: number }, over: Partial<MonitorEnv> = {}) => {
  const { m, kv } = mem();
  if (vals.kvw !== undefined) m.set(`m:kvw:${mDay(T)}`, String(vals.kvw));
  if (vals.g !== undefined) m.set(`q:g:${dayKey(T)}`, String(vals.g));
  if (vals.h !== undefined) m.set(`m:hedge:${mDay(T)}`, String(vals.h));
  const calls: string[] = [];
  const fetcher = (async (_u: string, init: RequestInit) => { calls.push(JSON.parse(String(init.body)).text); return { ok: true }; }) as unknown as typeof fetch;
  const env: MonitorEnv = { QUOTA_KV: kv, GLOBAL_DAILY_CAP: '300', ALERT_WEBHOOK_URL: 'https://example.test/hook', ALERT_CHAT_ID: 'c', ...over };
  return { env, calls, fetcher, m };
};

describe('monitor thresholds (80%)', () => {
  it('799/1000 writes: no alert; 800: alert', async () => {
    const a = setup({ kvw: 799 }); expect((await run(a.env, T, a.fetcher)).sent).toEqual([]);
    const b = setup({ kvw: 800 }); expect((await run(b.env, T, b.fetcher)).sent).toEqual(['alert:kvw']);
    expect(b.calls[0]).toContain('kvw 800/1000 (80%, documented)');
  });
  it('global 239/300: none; 240: alert', async () => {
    const a = setup({ g: 239 }); expect((await run(a.env, T, a.fetcher)).sent).toEqual([]);
    const b = setup({ g: 240 }); expect((await run(b.env, T, b.fetcher)).sent).toEqual(['alert:global']);
  });
  it('hedge budget is labelled an estimate; 120/150 alerts', async () => {
    const a = setup({ h: 120 }); const r = await run(a.env, T, a.fetcher);
    expect(r.sent).toEqual(['alert:hedge']); expect(a.calls[0]).toContain('estimate');
  });
  it('alerts once per metric per day; an unset global cap is reported, not alerted', async () => {
    const a = setup({ kvw: 900, g: 500 }, { GLOBAL_DAILY_CAP: undefined });
    expect((await run(a.env, T, a.fetcher)).sent).toEqual(['alert:kvw']);
    expect((await run(a.env, T + 3600_000, a.fetcher)).sent).toEqual([]); // dedup (same day)
  });
  it('does not mark an alert as sent when delivery fails', async () => {
    const a = setup({ kvw: 900 }); const bad = (async () => ({ ok: false })) as unknown as typeof fetch;
    expect((await run(a.env, T, bad)).sent).toEqual([]);
    expect((await run(a.env, T, a.fetcher)).sent).toEqual(['alert:kvw']);
  });
  it('daily line goes out once, at 22:00 Cairo, with all three metrics', async () => {
    const a = setup({ kvw: 100, g: 50, h: 10 }); const t22 = Date.UTC(2026, 11, 1, 20, 7);
    expect((await run(a.env, t22, a.fetcher)).sent).toEqual(['daily']);
    expect(a.calls[0]).toMatch(/kvw 100\/1000.*global 50\/300.*hedge 10\/150/);
    expect((await run(a.env, t22 + 60_000, a.fetcher)).sent).toEqual([]);
  });
  it('writes at most 3 dedup keys a day', async () => {
    const a = setup({ kvw: 900, g: 290, h: 140 }); await run(a.env, T, a.fetcher);
    expect([...a.m.keys()].filter((k) => k.startsWith('ops:')).length).toBe(3);
  });
});
