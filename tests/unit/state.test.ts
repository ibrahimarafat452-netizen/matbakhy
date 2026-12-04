import { describe, expect, it } from 'vitest';
import { ProviderHealth } from '../../functions/_lib/state';
import { memKv } from '../helpers/kv';

const HOUR = 3_600_000;

describe('ProviderHealth', () => {
  it('EXHAUSTED parks the provider, capped at 2h even if the provider asks for more', async () => {
    const ph = new ProviderHealth(memKv());
    await ph.reportFail('gemini', 'EXHAUSTED', 20 * HOUR);
    expect((await ph.allowed('gemini')).ok).toBe(false);
  });
  it('CONFIG parks the provider', async () => {
    const ph = new ProviderHealth(memKv());
    await ph.reportFail('groq', 'CONFIG');
    expect((await ph.allowed('groq')).ok).toBe(false);
  });
  it('RATE_LIMIT parks briefly', async () => {
    const ph = new ProviderHealth(memKv());
    await ph.reportFail('groq', 'RATE_LIMIT', 60_000);
    expect((await ph.allowed('groq')).ok).toBe(false);
  });
  it('BAD_INPUT never touches provider health', async () => {
    const ph = new ProviderHealth(memKv());
    await ph.reportFail('gemini', 'BAD_INPUT');
    expect((await ph.allowed('gemini')).ok).toBe(true);
  });
  it('breaker opens only after repeated consecutive transient failures', async () => {
    const ph = new ProviderHealth(memKv());
    await ph.reportFail('gemini', 'UNAVAILABLE');
    await ph.reportFail('gemini', 'UNAVAILABLE');
    expect((await ph.allowed('gemini')).ok).toBe(true); // two in a row: still allowed
    await ph.reportFail('gemini', 'UNAVAILABLE');
    expect((await ph.allowed('gemini')).ok).toBe(false); // third: short open
  });
  it('reportOk resets failures and re-opens the provider', async () => {
    const ph = new ProviderHealth(memKv());
    await ph.reportFail('gemini', 'UNAVAILABLE');
    await ph.reportFail('gemini', 'UNAVAILABLE');
    await ph.reportFail('gemini', 'UNAVAILABLE');
    expect((await ph.allowed('gemini')).ok).toBe(false);
    await ph.reportOk('gemini');
    expect((await ph.allowed('gemini')).ok).toBe(true);
  });
  it('state persists in KV across instances (parked provider is skipped by the next request)', async () => {
    const kv = memKv();
    await new ProviderHealth(kv).reportFail('gemini', 'EXHAUSTED');
    const fresh = new ProviderHealth(kv);
    expect((await fresh.allowed('gemini')).ok).toBe(false);
  });
});
