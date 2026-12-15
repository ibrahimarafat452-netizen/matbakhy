// main 2026-12-15 (chatevent-01M9XF2QWT0000000000000000): nobody may be held on the loading screen by a robot check
// they did not notice. Locks the 20-25s band Ibrahim approved, the single quiet retry, and the on-screen wording.
import { describe, it, expect } from 'vitest';
import { getTurnstileConfig } from '@/lib/turnstile';
import { S } from '@/ui/strings/ar';

describe('turnstile timings', () => {
  it('holds a person on the robot check for at most 25s', () => {
    const { interactiveTimeoutMs } = getTurnstileConfig();
    expect(interactiveTimeoutMs).toBeGreaterThanOrEqual(20_000);
    expect(interactiveTimeoutMs).toBeLessThanOrEqual(25_000);
  });

  it('retries a failed mint once in the background, before the backoff', () => {
    const { prefetchRetryMs } = getTurnstileConfig();
    expect(prefetchRetryMs).toBeGreaterThan(0);
    expect(prefetchRetryMs).toBeLessThan(30_000);
  });

  it('tells the person it is their turn while the card is up', () => {
    expect(S.loading.verify).toContain('دوس');
    expect(S.loading.verify).not.toMatch(/token|Turnstile|CAPTCHA/);
  });
});
