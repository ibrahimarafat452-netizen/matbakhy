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

  // Rule changed 2026-12-14 (Ibrahim via main): the token stopped depending on the dish AI flag. The server demands a token
  // on the AI path whatever DISH_AI_ENABLED says (handler.ts, commit 843cd8b), and gating the mint on that flag dead-ended a
  // real cook in 403 CHALLENGE_REQUIRED and a «محتاجين نتأكد إنك مش روبوت» screen. What still holds, and is what this test now
  // guards: importing the module and sitting on the browse path mounts nothing, and a mint that cannot load the script puts
  // no widget on the page.
  it('mounts nothing on the browse path, and a tap with no loadable script waits the script budget, then answers null', async () => {
    vi.resetModules();
    vi.stubEnv('VITE_TURNSTILE_SITE_KEY', 'test-site-key');
    const m = await import('@/lib/turnstile');
    const body = (globalThis.document as unknown as { body: { appendChild: ReturnType<typeof vi.fn> } }).body;
    expect(body.appendChild).not.toHaveBeenCalled(); // the import alone adds nothing to the page
    let done = false;
    const p = m.getTurnstileToken().then((t) => { done = true; return t; });
    await vi.advanceTimersByTimeAsync(2_900);
    expect(done).toBe(false); // the script budget, not an instant give-up
    await vi.advanceTimersByTimeAsync(400);
    expect(await p).toBeNull();
    expect(done).toBe(true);
    expect(body.appendChild).not.toHaveBeenCalled(); // no script, no widget, nothing on the page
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
