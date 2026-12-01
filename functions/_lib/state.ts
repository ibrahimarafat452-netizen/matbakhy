// Provider health shared by all requests, stored in KV. KV is eventually consistent, so this is best-effort by design:
// a stale read costs at most one extra failed call to a parked provider; correctness never depends on it.
import type { KV } from './types';
import type { ProviderErrorCode } from './errors';

export interface ProviderState { fails: number; openUntil: number; parked?: 'exhausted' | 'config' | 'rate' | undefined; reason?: string }
const HOUR = 3_600_000;
// Exhausted providers are re-probed at least every 2 hours so a mis-parked provider recovers; CONFIG parks up to 26h.
const MAX = { exhausted: 2 * HOUR, config: 26 * HOUR, rate: 5 * 60_000 };
const TRANSIENT_OPEN = 3, BAD_OUTPUT_OPEN = 5;

export class ProviderHealth {
  constructor(private kv: KV | undefined, private now: () => number = Date.now) {}
  private mem = new Map<string, ProviderState>();
  private async load(name: string): Promise<ProviderState> {
    const key = `ph:${name}`;
    try { const raw = await this.kv?.get(key); if (raw) return JSON.parse(raw) as ProviderState; } catch { /* fall through to memory */ }
    return this.mem.get(key) ?? { fails: 0, openUntil: 0 };
  }
  private async save(name: string, s: ProviderState, ttlSec: number) {
    const key = `ph:${name}`; this.mem.set(key, s);
    try { await this.kv?.put(key, JSON.stringify(s), { expirationTtl: Math.max(60, Math.ceil(ttlSec)) }); } catch { /* memory copy still protects this isolate */ }
  }
  async allowed(name: string): Promise<{ ok: boolean; reason?: string }> {
    const s = await this.load(name);
    return s.openUntil > this.now() ? { ok: false, reason: s.parked ?? 'open' } : { ok: true };
  }
  async reportOk(name: string) { const s = await this.load(name); if (s.fails || s.openUntil) await this.save(name, { fails: 0, openUntil: 0 }, 3600); }
  async reportFail(name: string, code: ProviderErrorCode, retryAfterMs?: number) {
    const s = await this.load(name); const now = this.now();
    if (code === 'EXHAUSTED') { s.parked = 'exhausted'; s.openUntil = now + Math.max(1000, Math.min(MAX.exhausted, retryAfterMs ?? HOUR)); }
    else if (code === 'CONFIG') { s.parked = 'config'; s.openUntil = now + Math.max(1000, Math.min(MAX.config, retryAfterMs ?? HOUR)); }
    else if (code === 'RATE_LIMIT') { s.parked = 'rate'; s.openUntil = now + Math.max(1000, Math.min(MAX.rate, retryAfterMs ?? 60_000)); }
    else if (code === 'BAD_INPUT') return;
    else { // UNAVAILABLE / TIMEOUT / BAD_OUTPUT: breaker opens only after consecutive failed REQUESTS (each already retried), 5s growing to 30s
      s.fails += 1; s.parked = undefined;
      const th = code === 'BAD_OUTPUT' ? BAD_OUTPUT_OPEN : TRANSIENT_OPEN;
      if (s.fails >= th) s.openUntil = now + Math.min(30_000, 5_000 * 2 ** (s.fails - th));
    }
    s.reason = code;
    await this.save(name, s, Math.max(60, (s.openUntil - now) / 1000 + 3600));
  }
}
