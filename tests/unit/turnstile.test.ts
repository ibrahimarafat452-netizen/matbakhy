// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The Turnstile module (src/lib/turnstile.ts) itself: one widget rendered once, reset+execute
// per mint, single-use tokens serialized, and a stuck challenge capped by the 30s timeout so
// /loading can always reach its error state (the stall the module was written to fix).
// Runs in the node env with a hand-stubbed DOM: the module only touches createElement,
// head/body.appendChild, style.cssText and setAttribute.

type Callbacks = {
  callback: (t: string) => void;
  'error-callback': () => void;
  'expired-callback': () => void;
};

interface MockTurnstile {
  render: ReturnType<typeof vi.fn>;
  execute: ReturnType<typeof vi.fn>;
  reset: ReturnType<typeof vi.fn>;
  remove: ReturnType<typeof vi.fn>;
  fire: (t: string) => void;
  fireError: () => void;
}

function installDom() {
  const scripts: Array<{ onload?: () => void; onerror?: () => void }> = [];
  const headChildren: unknown[] = [];
  const documentStub = {
    createElement: (tag: string) => {
      if (tag === 'script') {
        const s: { onload?: () => void; onerror?: () => void; src?: string } = {};
        scripts.push(s);
        return s;
      }
      return { style: { cssText: '' }, setAttribute: vi.fn() };
    },
    head: {
      appendChild: (node: { onload?: () => void }) => {
        headChildren.push(node);
        queueMicrotask(() => node.onload?.()); // jsdom would not run the script; resolve it here
        return node;
      },
    },
    body: { appendChild: vi.fn((node: unknown) => node) },
  };
  const windowStub: { turnstile?: unknown } = {};
  Object.assign(globalThis, { document: documentStub, window: windowStub });
  return { windowStub };
}

function installTurnstileApi(windowStub: { turnstile?: unknown }): MockTurnstile {
  let opts: Callbacks | null = null;
  const api: MockTurnstile = {
    render: vi.fn((_el: unknown, o: Callbacks) => {
      opts = o;
      return 'widget-1';
    }),
    execute: vi.fn(),
    reset: vi.fn(),
    remove: vi.fn(),
    fire: (t) => opts?.callback(t),
    fireError: () => opts?.['error-callback'](),
  };
  windowStub.turnstile = api;
  return api;
}

async function loadModule() {
  vi.resetModules();
  vi.stubEnv('VITE_TURNSTILE_SITE_KEY', 'test-site-key');
  return await import('@/lib/turnstile');
}

describe('turnstile token minting', () => {
  beforeEach(() => {
    vi.unstubAllEnvs();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    delete (globalThis as Record<string, unknown>).document;
    delete (globalThis as Record<string, unknown>).window;
  });

  it('mints on one widget: render once, delayed execute first, reset+execute per re-mint', async () => {
    vi.useFakeTimers();
    const { windowStub } = installDom();
    const api = installTurnstileApi(windowStub);
    const mod = await loadModule();

    const p1 = mod.getTurnstileToken();
    await vi.advanceTimersByTimeAsync(0); // script load
    expect(api.execute).not.toHaveBeenCalled(); // fresh widget: no synchronous execute (it is dropped)
    expect(api.reset).not.toHaveBeenCalled(); // and no reset to abort the widget's init
    await vi.advanceTimersByTimeAsync(2_000);
    expect(api.execute).toHaveBeenCalledTimes(1);
    api.fire('tok-1');
    await expect(p1).resolves.toBe('tok-1');

    const p2 = mod.getTurnstileToken();
    await vi.advanceTimersByTimeAsync(0);
    expect(api.reset).toHaveBeenCalledTimes(1); // re-mint re-arms the solved widget
    expect(api.execute).toHaveBeenCalledTimes(2);
    api.fire('tok-2');
    await expect(p2).resolves.toBe('tok-2');

    expect(api.render).toHaveBeenCalledTimes(1); // the original stall: re-render killed the callback
    expect(api.remove).not.toHaveBeenCalled();
  });

  it('serializes concurrent mints so single-use tokens are never shared', async () => {
    vi.useFakeTimers();
    const { windowStub } = installDom();
    const api = installTurnstileApi(windowStub);
    const mod = await loadModule();

    const p1 = mod.getTurnstileToken();
    const p2 = mod.getTurnstileToken();
    await vi.advanceTimersByTimeAsync(2_000);
    expect(api.execute).toHaveBeenCalledTimes(1); // second mint waits for the first
    api.fire('tok-1');
    await expect(p1).resolves.toBe('tok-1');

    await vi.advanceTimersByTimeAsync(0);
    expect(api.execute).toHaveBeenCalledTimes(2);
    api.fire('tok-2');
    await expect(p2).resolves.toBe('tok-2');
  });

  it('a stuck challenge times out as null and the next mint re-arms the same widget', async () => {
    vi.useFakeTimers();
    const { windowStub } = installDom();
    const api = installTurnstileApi(windowStub);
    const mod = await loadModule();

    const p1 = mod.getTurnstileToken();
    await vi.advanceTimersByTimeAsync(2_000); // script load + first execute
    expect(api.execute).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(30_000); // challenge never settles
    await expect(p1).resolves.toBeNull(); // failure surfaces as null, never a hang
    expect(api.remove).not.toHaveBeenCalled(); // widget kept; re-mint re-arms it
    const staleExecuteCalls = api.execute.mock.calls.length;

    const p2 = mod.getTurnstileToken();
    await vi.advanceTimersByTimeAsync(0);
    expect(api.render).toHaveBeenCalledTimes(1); // same widget
    expect(api.reset).toHaveBeenCalledTimes(1);
    expect(api.execute).toHaveBeenCalledTimes(staleExecuteCalls + 1);
    api.fire('tok-2');
    await expect(p2).resolves.toBe('tok-2');

    await vi.advanceTimersByTimeAsync(30_000); // mint-1 retry timers must not leak into later mints
    expect(api.execute).toHaveBeenCalledTimes(staleExecuteCalls + 1);
  });

  it('an errored challenge resolves null instead of crashing the generate flow', async () => {
    vi.useFakeTimers();
    const { windowStub } = installDom();
    const api = installTurnstileApi(windowStub);
    const mod = await loadModule();

    const p = mod.getTurnstileToken();
    await vi.advanceTimersByTimeAsync(2_000);
    expect(api.execute).toHaveBeenCalledTimes(1);
    api.fireError();
    await expect(p).resolves.toBeNull();
  });

  it('is a no-op without a site key', async () => {
    installDom();
    vi.resetModules();
    vi.stubEnv('VITE_TURNSTILE_SITE_KEY', '');
    const mod = await import('@/lib/turnstile');
    await expect(mod.getTurnstileToken()).resolves.toBeNull();
    expect(mod.turnstileEnabled).toBe(false);
  });
});
