// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// N4: if the Turnstile script has not loaded within 3s, the tap goes on without a token (the server decides).
describe('turnstile script that never loads', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    const documentStub = {
      readyState: 'loading',
      createElement: () => ({}),
      head: { appendChild: (n: unknown) => n }, // onload never fires
      body: { appendChild: vi.fn() },
    };
    Object.assign(globalThis, { document: documentStub, window: { addEventListener: vi.fn() } });
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); });

  it('returns null after 3s, not 20s', async () => {
    vi.resetModules();
    vi.stubEnv('VITE_TURNSTILE_SITE_KEY', 'test-site-key');
    const m = await import('@/lib/turnstile');
    let done = false;
    const p = m.getTurnstileToken().then((t) => { done = true; return t; });
    await vi.advanceTimersByTimeAsync(2_900);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(200);
    expect(await p).toBeNull();
    expect(done).toBe(true);
  });
});
