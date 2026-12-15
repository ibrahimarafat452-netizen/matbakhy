// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Turnstile client (invisible mode): a FRESH widget per mint, removed after use; silent retry with a new
// widget on error/timeout; background prefetch; single-use tokens never shared; nothing visible.
// Node env with a hand-stubbed DOM (module touches createElement, head/body.appendChild, style, remove).

type Cb = { callback: (t: string) => void; 'error-callback': () => void };
interface Api { render: ReturnType<typeof vi.fn>; remove: ReturnType<typeof vi.fn>; widgets: Cb[] }

function installDom() {
  const body = { appendChild: vi.fn((n: unknown) => n) };
  const documentStub = {
    readyState: 'loading',
    createElement: (tag: string) => (tag === 'script' ? ({} as { onload?: () => void }) : { style: { cssText: '' }, setAttribute: vi.fn(), remove: vi.fn() }),
    head: { appendChild: (n: { onload?: () => void }) => { queueMicrotask(() => n.onload?.()); return n; } },
    body,
  };
  const windowStub: { turnstile?: unknown; addEventListener: (e: string, f: () => void) => void } = { addEventListener: vi.fn() };
  Object.assign(globalThis, { document: documentStub, window: windowStub });
  return windowStub;
}
function installApi(w: { turnstile?: unknown }): Api {
  const api: Api = { widgets: [], render: vi.fn(), remove: vi.fn() };
  api.render.mockImplementation((_el: unknown, o: Cb) => { api.widgets.push(o); return `w${api.widgets.length}`; });
  w.turnstile = api;
  return api;
}
async function load(dishAI = true) {
  vi.resetModules();
  vi.stubEnv('VITE_TURNSTILE_SITE_KEY', 'test-site-key');
  // the background prefetch waits for /api/health to say the dish AI is on (2026-12-05): these tests model the on state unless told otherwise
  vi.stubGlobal('fetch', vi.fn(async () => ({ json: async () => ({ ok: true, dishAI }) })));
  const m = await import('@/lib/turnstile');
  if (dishAI) { m.prefetchTurnstile(); await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); }
  return m;
}
const flush = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };

describe('turnstile token minting', () => {
  let api: Api;
  beforeEach(() => { vi.useFakeTimers(); api = installApi(installDom()); });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

  // Rule changed 2026-12-14 (Ibrahim via main): the token stopped being the dish AI's switch. The server demands a token on
  // the AI path whatever DISH_AI_ENABLED says, so with the dish AI off a tap minted nothing and every generate ended in 403
  // CHALLENGE_REQUIRED and a dead «محتاجين نتأكد إنك مش روبوت» screen. The browse path keeps its guarantee: the background
  // prefetch still waits for the health flag, so no widget is added to the page until the cook taps generate.
  it('with the dish AI off: no background prefetch, but a generate tap still mints a token', async () => {
    const m = await load(false);
    m.prefetchTurnstile();
    await flush();
    expect(api.render).not.toHaveBeenCalled();
    const p = m.getTurnstileToken();
    await flush();
    expect(api.render).toHaveBeenCalledTimes(1);
    api.widgets[0]!.callback('tok-off');
    expect(await p).toBe('tok-off');
  });

  it('renders a fresh widget per mint, resolves its token, removes the widget', async () => {
    const m = await load();
    const p = m.getTurnstileToken();
    await flush();
    expect(api.render).toHaveBeenCalledTimes(1);
    api.widgets[0]!.callback('tok-1');
    expect(await p).toBe('tok-1');
    expect(api.remove).toHaveBeenCalledWith('w1');
  });

  it('an errored widget is discarded and a brand-new widget is tried (silent retry)', async () => {
    const m = await load();
    const p = m.getTurnstileToken();
    await flush();
    api.widgets[0]!['error-callback']();
    await flush();
    expect(api.render).toHaveBeenCalledTimes(2);
    api.widgets[1]!.callback('tok-2');
    expect(await p).toBe('tok-2');
  });

  it('a stalled widget times out per attempt; after all attempts fail the mint resolves null', async () => {
    const m = await load();
    const p = m.getTurnstileToken();
    for (let i = 0; i < 8; i++) { await flush(); await vi.advanceTimersByTimeAsync(13_000); }
    expect(await p).toBeNull();
    expect(api.render.mock.calls.length).toBeGreaterThanOrEqual(3);
    // main 2026-12-15: the app now retries a failed mint once in the background, so a retry widget can still be mounted
    // when the loop ends. Let it run its attempts out, then require that every widget was removed (no leak).
    await vi.advanceTimersByTimeAsync(65_000);
    await flush();
    expect(api.remove.mock.calls.length).toBe(api.render.mock.calls.length); // no leaked widgets
  });

  it('prefetch mints in the background; the next call returns that token without a new challenge, once', async () => {
    const m = await load();
    m.prefetchTurnstile();
    await flush();
    api.widgets[0]!.callback('pre-1');
    await flush();
    const before = api.render.mock.calls.length;
    const t = await m.getTurnstileToken();
    expect(t).toBe('pre-1');
    await flush();
    // single use: a refill mint starts for the next tap, the used token is never handed out twice
    expect(api.render.mock.calls.length).toBe(before + 1);
    api.widgets[1]!.callback('pre-2');
    await flush();
    expect(await m.getTurnstileToken()).toBe('pre-2');
  });

  it('resetTurnstile drops a cached token so the next request mints fresh', async () => {
    const m = await load();
    m.prefetchTurnstile();
    await flush();
    api.widgets[0]!.callback('stale');
    await flush();
    m.resetTurnstile();
    const p = m.getTurnstileToken();
    await flush();
    api.widgets[1]!.callback('fresh');
    expect(await p).toBe('fresh');
  });

  it('counts minted and failed mints for diagnostics', async () => {
    const m = await load();
    const p = m.getTurnstileToken();
    await flush();
    api.widgets[0]!.callback('x');
    await p;
    expect(m.getTurnstileStats().minted).toBe(1);
  });

  it('after a failed mint a tap sends at once instead of waiting out the budget (measured 5.0s on «غيّرهم»)', async () => {
    const m = await load();
    const first = m.getTurnstileToken();
    // drive real time forward until the mint has actually given up (3 attempts x 20s)
    for (let i = 0; i < 80 && m.getTurnstileStats().failed === 0; i++) { await flush(); await vi.advanceTimersByTimeAsync(1_000); }
    expect(m.getTurnstileStats().failed).toBe(1);
    expect(await first).toBeNull(); // the tap itself already gave up at its 5s budget
    const rendersAfterFailure = api.render.mock.calls.length;
    let done = false;
    const second = m.getTurnstileToken();
    void second.then(() => { done = true; });
    await flush();
    await vi.advanceTimersByTimeAsync(50);
    expect(done).toBe(true); // no 5s stare: the request goes out now
    expect(await second).toBeNull();
    expect(api.render.mock.calls.length).toBe(rendersAfterFailure); // no new widget spun up for this tap
  });

  // main 2026-12-15 (chatevent-01M9XF2QWT0000000000000000): the 900ms short budget is gone with the 5s one. A tap that
  // lands on a mint already in flight now waits for that check inside the same 25s window, then sends without a token.
  it('a tap during a mint that is still retrying after an earlier failure waits for the check, then sends without one', async () => {
    const m = await load();
    void m.getTurnstileToken();
    for (let i = 0; i < 80 && m.getTurnstileStats().failed === 0; i++) { await flush(); await vi.advanceTimersByTimeAsync(1_000); }
    await vi.advanceTimersByTimeAsync(30_500); // backoff over, a fresh background mint is now in flight and will also time out
    m.prefetchTurnstile();
    await flush();
    let done = false;
    const p = m.getTurnstileToken();
    void p.then(() => { done = true; });
    await flush();
    await vi.advanceTimersByTimeAsync(950);
    await flush();
    expect(done).toBe(false); // the check is still running: no silent 1s give-up any more
    await vi.advanceTimersByTimeAsync(26_000);
    await flush();
    expect(done).toBe(true);
    expect(await p).toBeNull();
  });

  // main 2026-12-15 (chatevent-01M9XF2QWT0000000000000000): a failed mint now gets one quiet retry of its own, 3s later,
  // so the person is not the one who discovers the failure. The backoff still holds after that second failure.
  it('retries a failed mint once on its own, then stays quiet during the backoff', async () => {
    const m = await load();
    void m.getTurnstileToken();
    for (let i = 0; i < 80 && m.getTurnstileStats().failed === 0; i++) { await flush(); await vi.advanceTimersByTimeAsync(1_000); }
    expect(m.getTurnstileStats().failed).toBe(1);
    const before = api.render.mock.calls.length;
    m.prefetchTurnstile();
    await flush();
    expect(api.render.mock.calls.length).toBe(before); // backed off
    await vi.advanceTimersByTimeAsync(3_500);
    await flush();
    expect(api.render.mock.calls.length).toBe(before + 1); // the one quiet retry
    for (let i = 0; i < 80 && m.getTurnstileStats().failed === 1; i++) { await flush(); await vi.advanceTimersByTimeAsync(1_000); }
    expect(m.getTurnstileStats().failed).toBe(2);
    const after = api.render.mock.calls.length;
    m.prefetchTurnstile();
    await flush();
    expect(api.render.mock.calls.length).toBe(after); // second failure doubles the backoff: quiet again
  });

  // main 2026-12-15 (chatevent-01M9XF2QWT0000000000000000): the old rule was a 5s silent budget before the card. It is
  // gone: a tap with no ready token starts the check at once and the person gets the card. The outer bound is the 25s
  // interactive window, after which the request goes out without a token and the server serves the library.
  // This harness installs no widget API at all, so it covers the "nothing to wait for" case: the tap must resolve to null
  // instead of hanging. The card's own 25s window is covered in turnstile-tap-prompt.test.ts (the harness that renders a
  // widget) and by the band asserted in turnstile-timings.test.ts.
  it('a tap with no token gives up at the 25s cap and sends without one', async () => {
    const m = await load();
    const p = m.getTurnstileToken();
    let done = false;
    void p.then(() => { done = true; });
    await flush();
    await vi.advanceTimersByTimeAsync(26_000); // past the 25s cap: never a hang, the request goes out without a token
    expect(done).toBe(true);
    expect(await p).toBeNull();
  });
});

describe('turnstile diagnostics', () => {
  it('records the error-callback code for the phone test (console + header), clears on success', async () => {
    vi.useFakeTimers();
    const api = installApi(installDom());
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const m = await load();
    const p = m.getTurnstileToken();
    await flush();
    (api.widgets[0]!['error-callback'] as (c?: unknown) => void)('300030');
    await flush();
    expect(m.getTurnstileLastError()).toBe('300030');
    api.widgets[1]!.callback('ok');
    expect(await p).toBe('ok');
    expect(m.getTurnstileLastError()).toBeNull();
    vi.useRealTimers();
  });
});
