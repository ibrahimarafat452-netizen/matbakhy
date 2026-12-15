// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// item 3 (Ibrahim, via main 2026-12-06): a tap that needs a token shows the Arabic card and waits for the person's tap,
// well past the 5s budget; the Loading 25s clock reads isTurnstileChallengeLive() and must not cut it.
// main 2026-12-15 (chatevent-01M9XF2QWT0000000000000000): the card's own window is now 25s, not 90s. Past it the mint
// gives up, the request goes out without a token and the server serves the library - the person is never held.
describe('turnstile tap path shows the card', () => {
  let cb: ((t: string) => void) | undefined, before: (() => void) | undefined;
  const els: { style: { cssText: string }; textContent?: string; remove: () => void; setAttribute: () => void; removeAttribute: () => void; prepend: (n: unknown) => void; querySelector: () => null }[] = [];
  beforeEach(() => {
    vi.useFakeTimers();
    const mk = () => { const e = { style: { cssText: '' }, remove: vi.fn(), setAttribute: vi.fn(), removeAttribute: vi.fn(), prepend: vi.fn(), querySelector: () => null }; els.push(e as never); return e; };
    Object.assign(globalThis, { document: { readyState: 'loading', createElement: mk, head: { appendChild: (n: { onload?: () => void }) => { queueMicrotask(() => n.onload?.()); } }, body: { appendChild: vi.fn() } }, window: { addEventListener: vi.fn(), turnstile: { render: (_e: unknown, o: { callback: (t: string) => void; 'before-interactive-callback': () => void }) => { cb = o.callback; before = o['before-interactive-callback']; return 'w1'; }, remove: vi.fn() } } });
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); els.length = 0; });

  it('reveals on a tap and completes the moment the person taps inside the 25s window', async () => {
    vi.resetModules();
    vi.stubEnv('VITE_TURNSTILE_SITE_KEY', 'k');
    vi.stubGlobal('fetch', vi.fn(async () => ({ json: async () => ({ dishAI: true }) })));
    const m = await import('@/lib/turnstile');
    m.prefetchTurnstile(); await vi.advanceTimersByTimeAsync(0); // silent prefetch in flight
    let out: string | null | undefined;
    const p = m.getTurnstileToken().then((t) => { out = t; return t; });
    await vi.advanceTimersByTimeAsync(10);
    before?.(); // Cloudflare asks for an interaction
    expect(m.isTurnstileChallengeLive()).toBe(true);
    expect(els.some((e) => e.style.cssText.includes('z-index:2147483000'))).toBe(true);
    await vi.advanceTimersByTimeAsync(24_000); // past the 5s budget, still inside the person's 25s window
    expect(out).toBeUndefined();
    expect(m.isTurnstileChallengeLive()).toBe(true);
    cb?.('tok-1');
    expect(await p).toBe('tok-1'); // the tap finishes the request at once, no leftover wait
    expect(m.isTurnstileChallengeLive()).toBe(false);
  });

});
