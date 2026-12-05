// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// main 2026-12-05 (launch blocker): nothing on the browse path may mount a Turnstile widget or reveal a challenge. A token
// is used only when the server has said the dish AI is on; otherwise the request goes without one and the library answers.
describe('turnstile on the browse path', () => {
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
  afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

  it('mints nothing and adds nothing to the page when the server has not said the AI is on', async () => {
    vi.resetModules();
    vi.stubEnv('VITE_TURNSTILE_SITE_KEY', 'test-site-key');
    const m = await import('@/lib/turnstile');
    let done = false;
    const p = m.getTurnstileToken().then((t) => { done = true; return t; });
    await vi.advanceTimersByTimeAsync(0);
    expect(done).toBe(true); // no wait at all: a person cooking is never made to wait on a check
    expect(await p).toBeNull();
    expect((globalThis.document as unknown as { body: { appendChild: ReturnType<typeof vi.fn> } }).body.appendChild).not.toHaveBeenCalled();
  });

  it('waits at most 3s for a script that never loads once the server says the AI is on', async () => {
    vi.resetModules();
    vi.stubEnv('VITE_TURNSTILE_SITE_KEY', 'test-site-key');
    vi.stubGlobal('fetch', vi.fn(async () => ({ json: async () => ({ dishAI: true }) })));
    const m = await import('@/lib/turnstile');
    m.prefetchTurnstile(); // reads /api/health, sees dishAI true
    await vi.advanceTimersByTimeAsync(0);
    let done = false;
    const p = m.getTurnstileToken().then((t) => { done = true; return t; });
    await vi.advanceTimersByTimeAsync(2_900);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(400);
    expect(await p).toBeNull();
    expect(done).toBe(true);
  });
});
