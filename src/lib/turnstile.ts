// Cloudflare Turnstile client. Active only when VITE_TURNSTILE_SITE_KEY is set at build time
// (the site key is public by design; the secret stays server-side). When unset — local dev,
// mock runs, tests — every function is a no-op and requests go out without a token.
// Flow: lazy-load api.js once, render one managed widget offscreen, execute per request,
// reset after each use (tokens are single-use and expire).
const SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined;
const SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

interface TurnstileApi {
  render(el: HTMLElement, opts: { sitekey: string; callback: (t: string) => void; 'error-callback': () => void; 'expired-callback': () => void }): string;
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
let widgetId: string | null = null;

/** Returns a fresh single-use token, or null when Turnstile is not configured or unavailable. */
export async function getTurnstileToken(): Promise<string | null> {
  if (!SITE_KEY) return null;
  try {
    await loadScript();
    const api = window.turnstile;
    if (!api) return null;
    return await new Promise<string>((resolve, reject) => {
      if (!widgetEl) {
        widgetEl = document.createElement('div');
        widgetEl.style.cssText = 'position:fixed;bottom:0;inset-inline-end:0;z-index:60';
        widgetEl.setAttribute('aria-hidden', 'true');
        document.body.appendChild(widgetEl);
      }
      if (widgetId !== null) api.reset(widgetId);
      widgetId = api.render(widgetEl, {
        sitekey: SITE_KEY,
        callback: (t) => resolve(t),
        'error-callback': () => reject(new Error('turnstile challenge failed')),
        'expired-callback': () => reject(new Error('turnstile token expired')),
      });
      api.execute(widgetId);
    });
  } catch {
    return null; // a failed challenge must not crash the flow; the server will answer CHALLENGE_REQUIRED
  }
}

/** Drop the widget so the next token request starts a fresh challenge. */
export function resetTurnstile(): void {
  if (widgetId !== null && window.turnstile) {
    try {
      window.turnstile.remove?.(widgetId);
    } catch {
      /* already gone */
    }
  }
  widgetId = null;
}
