// Cloudflare Turnstile client. Active only when VITE_TURNSTILE_SITE_KEY is set at build time
// (the site key is public by design; the secret stays server-side). When unset — local dev,
// mock runs, tests — every function is a no-op and requests go out without a token.
// Flow: lazy-load api.js once, render one managed widget offscreen ONCE, then reset+execute
// per request (tokens are single-use and expire). A challenge that never settles is capped
// by a timeout so the generate flow always reaches its error state instead of spinning forever.
const SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined;
const SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
const CHALLENGE_TIMEOUT_MS = 30_000;

interface TurnstileApi {
  render(el: HTMLElement, opts: { sitekey: string; execution?: 'render' | 'execute'; callback: (t: string) => void; 'error-callback': () => void; 'expired-callback': () => void }): string | undefined;
  execute(el: HTMLElement | string): void;
  reset(el: HTMLElement | string): void;
  remove?(el: HTMLElement | string): void;
}
declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

export const turnstileEnabled = !!SITE_KEY;

let scriptPromise: Promise<void> | null = null;
function loadScript(): Promise<void> {
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = SCRIPT_SRC;
      s.async = true;
      s.defer = true;
      s.onload = () => resolve();
      s.onerror = () => {
        scriptPromise = null;
        reject(new Error('turnstile script failed to load'));
      };
      document.head.appendChild(s);
    });
  }
  return scriptPromise;
}

let widgetEl: HTMLElement | null = null;
// The compat build of api.js can return undefined from render(); reset/execute/remove
// also accept the container element, so keep that as the fallback target.
let widgetTarget: string | HTMLElement | null = null;
// True right after a fresh render: the widget needs a moment before it accepts execute(),
// so the first mint drives it on a retry schedule instead of one synchronous call.
let widgetFresh = false;
// Bumped per mint so a stale retry timer from an earlier mint never fires execute()
// into a later one.
let mintEpoch = 0;
// execute() fired before the widget initializes is silently dropped; re-issue it on a
// widening schedule inside the challenge window. Extra calls while a challenge runs are
// ignored by the widget.
const FIRST_EXECUTE_DELAYS_MS = [2_000, 8_000, 16_000, 24_000] as const;
// The widget's callbacks are registered once at render; they dispatch to the in-flight mint.
let pending: { resolve: (t: string) => void; reject: (e: Error) => void } | null = null;

function ensureWidget(api: TurnstileApi): string | HTMLElement {
  if (!widgetEl) {
    widgetEl = document.createElement('div');
    widgetEl.style.cssText = 'position:fixed;bottom:0;inset-inline-end:0;z-index:60';
    widgetEl.setAttribute('aria-hidden', 'true');
    document.body.appendChild(widgetEl);
  }
  if (widgetTarget === null) {
    // execution:'execute' is load-bearing: with the default ('render') the challenge
    // auto-starts on render, and the reset we issue to re-arm for this mint aborts it
    // before it can settle — the callback never fires and the mint times out.
    const id = api.render(widgetEl, {
      sitekey: SITE_KEY!,
      execution: 'execute',
      callback: (t) => {
        const p = pending;
        pending = null;
        p?.resolve(t);
      },
      'error-callback': () => {
        const p = pending;
        pending = null;
        p?.reject(new Error('turnstile challenge failed'));
      },
      'expired-callback': () => {
        const p = pending;
        pending = null;
        p?.reject(new Error('turnstile token expired'));
      },
    });
    widgetTarget = id ?? widgetEl;
    widgetFresh = true;
  }
  return widgetTarget;
}

function mintOnce(): Promise<string | null> {
  return (async () => {
    await loadScript();
    const api = window.turnstile;
    if (!api) return null;
    return await new Promise<string>((resolve, reject) => {
      const timer = setTimeout(() => {
        pending = null;
        reject(new Error('turnstile challenge timed out'));
      }, CHALLENGE_TIMEOUT_MS);
      pending = {
        resolve: (t) => {
          clearTimeout(timer);
          resolve(t);
        },
        reject: (e) => {
          clearTimeout(timer);
          reject(e);
        },
      };
      try {
        const target = ensureWidget(api);
        const epoch = ++mintEpoch;
        if (widgetFresh) {
          // First challenge on a fresh widget: execute only, on the retry schedule.
          // A reset() here aborts the widget's own initialization challenge.
          widgetFresh = false;
          for (const ms of FIRST_EXECUTE_DELAYS_MS) {
            setTimeout(() => {
              if (!pending || epoch !== mintEpoch) return;
              try {
                api.execute(target);
              } catch {
                /* retried on the next delay */
              }
            }, ms);
          }
        } else {
          api.reset(target); // re-arm the (solved/expired) widget, then challenge again
          api.execute(target);
        }
      } catch (e) {
        clearTimeout(timer);
        pending = null;
        reject(e instanceof Error ? e : new Error('turnstile render failed'));
      }
    });
  })().catch(() => null); // a failed challenge must not crash the flow; the server answers CHALLENGE_REQUIRED
}

// Tokens are single-use, so concurrent callers must not share one: serialize mints.
let tail: Promise<unknown> = Promise.resolve();

/** Returns a fresh single-use token, or null when Turnstile is not configured or unavailable. */
export function getTurnstileToken(): Promise<string | null> {
  if (!SITE_KEY) return Promise.resolve(null);
  const p = tail.then(mintOnce);
  tail = p.catch(() => undefined);
  return p;
}

/** Drop the widget so the next token request starts a fresh challenge. */
export function resetTurnstile(): void {
  if (widgetTarget !== null && window.turnstile) {
    try {
      window.turnstile.remove?.(widgetTarget);
    } catch {
      /* already gone */
    }
  }
  widgetTarget = null;
}
