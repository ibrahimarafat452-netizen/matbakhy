// Cloudflare Turnstile client (invisible mode). Active only when VITE_TURNSTILE_SITE_KEY is set at
// build time (the site key is public; the secret stays server-side). When unset (local dev, mock
// runs, tests) every function is a no-op and requests go out without a token.
//
// Design: every mint renders a FRESH widget in a hidden container, waits for its callback, then
// removes it. A failed or stalled widget is thrown away and re-rendered (silent retry), so a stuck
// widget can never poison later mints. A token is pre-minted in the background on page load and
// again right after each use, so a tap usually finds one ready. Tokens are single-use and expire
// after ~5 min, so a prefetched one is only reused while fresh. Nothing here ever shows UI.
const SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined;
const SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
const ATTEMPT_TIMEOUT_MS = 20_000; // one widget attempt (non-interactive)
const INTERACTIVE_TIMEOUT_MS = 25_000; // once Cloudflare asks the person to tap, give them time to tap. Was 90_000:
// a card the person did not notice held the loader for a minute and a half with no way out (main 2026-12-15,
// chatevent-01M9XF2QWT0000000000000000). Past this the request goes out without a token and the library answers.
const PREFETCH_RETRY_MS = 3_000; // one quiet retry after a failed mint, before the 30s backoff starts biting
const PROMPT_AR = 'سندس محتاجة تتأكد إنك مش روبوت. دوس على المربع هنا';
const WAIT_BUDGET_MS = 5_000; // longest a tap waits for a token before sending without one: a library answer needs no
// token, so making everyone stare at the loader for 20s was wrong (manual walk 2026-12-04: 25s to a library result).
// Without a token the server serves the library and answers 403 for an AI-only request, and that 403 is the retry
// path the UI already shows, so nothing is lost.
const SHORT_WAIT_BUDGET_MS = 900; // once a mint has failed on this device, a tap waits this long at most: the widget that
// just timed out will not answer in the next five seconds either (measured 2026-12-04: «غيّرهم» spent 5.0s waiting on a
// mint that had already timed out; the request itself answered in 0.9s).
const MINT_BACKOFF_MS = 30_000; // after a failed mint, stop retrying for this long (doubling up to 5 min), then try again
const MINT_BACKOFF_MAX_MS = 300_000;
const SCRIPT_WAIT_MS = 3_000; // script not loaded after this: send without a token (the server decides; library serving does not need one)
const MAX_ATTEMPTS = 3; // fresh widgets per mint
const TOKEN_TTL_MS = 240_000; // prefetched token is dropped after 4 min (Turnstile expires at 5)

interface TurnstileApi {
  render(el: HTMLElement, opts: { sitekey: string; callback: (t: string) => void; 'error-callback': (code?: unknown) => boolean | void; 'expired-callback': () => void; 'timeout-callback'?: () => void; appearance?: string; 'before-interactive-callback'?: () => void; 'after-interactive-callback'?: () => void }): string | undefined;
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

/** Hidden, non-interactive container: can never cover or capture taps on the app UI. */
function makeContainer(): HTMLElement {
  const el = document.createElement('div');
  el.style.cssText = 'position:fixed;left:0;bottom:0;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none;z-index:-1';
  el.setAttribute('aria-hidden', 'true');
  document.body.appendChild(el);
  return el;
}

/** item 3 (Ibrahim, via main 2026-12-06): a tap that needs a token may show the Arabic card. `promptWanted` is set by the tap;
 *  a silent prefetch already in flight is upgraded through `pendingReveal`; `challengeLive` is true while the card is on screen
 *  so the 25s Loading timeout does not cut the person's 90s window. */
let promptWanted = false;
let pendingReveal: (() => void) | null = null;
let challengeLive = false;
export function isTurnstileChallengeLive(): boolean { return challengeLive; }

let lastError: string | null = null;
const note = (code: unknown): void => {
  lastError = String(code ?? 'error').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 24) || 'error';
  try { console.warn('[turnstile] mint failed:', lastError); } catch { /* console may be missing */ }
};
/** Last failure code of a mint (Turnstile's own error code, or timeout/render/script). null when the last mint worked. */
export function getTurnstileLastError(): string | null {
  return lastError;
}

/** One fresh widget -> one token. Always removes its widget and container.
 *  `allowPrompt` = this mint is for something the person just asked for, so a challenge may be shown.
 *  Background prefetches pass false: a robot check must never appear on the home screen before anyone asked
 *  for a recipe (QA pass 2026-12-03: the card sat over the world home on a flagged browser). */
function attempt(api: TurnstileApi, allowPrompt: boolean): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const el = makeContainer();
    let widgetId: string | undefined;
    let done = false;
    const cleanup = () => {
      if (pendingReveal === reveal) pendingReveal = null;
      if (revealed) challengeLive = false;
      try {
        api.remove?.(widgetId ?? el);
      } catch {
        /* already gone */
      }
      el.remove();
    };
    const finish = (fn: () => void) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      cleanup();
      fn();
    };
    let timer = setTimeout(() => { note('timeout'); finish(() => reject(new Error('turnstile attempt timed out'))); }, ATTEMPT_TIMEOUT_MS);
    // Cloudflare needs a tap (a hidden 1px widget can never get one, which is how a phone ends up with a silent timeout):
    // reveal the widget in a centered card with a clear Arabic prompt, and give the person time to tap it.
    let revealed = false;
    const reveal = () => {
      if (!allowPrompt && !promptWanted) { pendingReveal = reveal; return; } // silent prefetch: a tap that needs it will ask visibly
      if (revealed || done) return;
      revealed = true; challengeLive = true;
      clearTimeout(timer);
      timer = setTimeout(() => { note('timeout'); finish(() => reject(new Error('turnstile attempt timed out'))); }, INTERACTIVE_TIMEOUT_MS);
      el.style.cssText = 'position:fixed;inset:auto 0 24px 0;margin:0 auto;width:min(340px,92vw);padding:14px;background:#fff;color:#222;border-radius:16px;box-shadow:0 8px 32px rgba(0,0,0,.35);z-index:2147483000;direction:rtl;text-align:center;font:600 15px/1.5 system-ui,sans-serif';
      el.removeAttribute('aria-hidden');
      el.setAttribute('role', 'dialog');
      if (!el.querySelector('[data-ts-prompt]')) {
        const msg = document.createElement('div');
        msg.setAttribute('data-ts-prompt', '1');
        msg.textContent = PROMPT_AR;
        msg.style.marginBottom = '8px';
        el.prepend(msg);
      }
    };
    try {
      widgetId = api.render(el, {
        sitekey: SITE_KEY!,
        appearance: 'interaction-only',
        'before-interactive-callback': reveal,
        callback: (t) => finish(() => resolve(t)),
        'error-callback': (code?: unknown) => { note(code); finish(() => reject(new Error('turnstile error'))); return true; },
        'expired-callback': () => finish(() => reject(new Error('turnstile expired'))),
        'timeout-callback': () => finish(() => reject(new Error('turnstile interactive timeout'))),
      });
    } catch (e) {
      note('render');
      finish(() => reject(e instanceof Error ? e : new Error('turnstile render failed')));
    }
  });
}

async function mint(allowPrompt: boolean): Promise<string | null> {
  try {
    await loadScript();
  } catch {
    return null;
  }
  const api = window.turnstile;
  if (!api) return null;
  for (let i = 0; i < MAX_ATTEMPTS; i++) {
    try {
      return await attempt(api, allowPrompt);
    } catch {
      /* silent retry with a brand-new widget */
    }
  }
  return null;
}

// --- prefetch + serialization ---------------------------------------------------------------
let ready: { token: string; at: number } | null = null;
let inflightMint: Promise<string | null> | null = null;
// A mint that keeps failing (a phone behind a carrier NAT, a datacenter IP, a challenge script that never calls back)
// should cost the person nothing: back off the background retries, and let a tap send at once instead of waiting out
// a budget for a token that is not coming (measured 2026-12-04: «غيّرهم» spent 5.0s waiting on a mint that had just
// timed out; the request itself answered in 0.9s).
let mintBackoffUntil = 0;
let backoffStep = 0;
/** Counters for the diagnostics hook (see getTurnstileStats); never sent anywhere automatically. */
const stats = { minted: 0, failed: 0 };

let prefetchRetryTimer: ReturnType<typeof setTimeout> | null = null;

function startMint(allowPrompt = false): Promise<string | null> {
  if (!inflightMint) {
    inflightMint = mint(allowPrompt)
      .then((t) => {
        if (t) {
          stats.minted += 1;
          lastError = null;
          backoffStep = 0;
          mintBackoffUntil = 0;
          ready = { token: t, at: Date.now() };
        } else {
          stats.failed += 1;
          backoffStep = Math.min(backoffStep + 1, 5);
          mintBackoffUntil = Date.now() + Math.min(MINT_BACKOFF_MS * 2 ** (backoffStep - 1), MINT_BACKOFF_MAX_MS);
          // One quiet retry before the backoff bites: a widget that failed once often answers on the next render, and the
          // person should not be the one who discovers that. Only the first failure of a run retries (main 2026-12-15).
          if (backoffStep === 1 && !prefetchRetryTimer) {
            prefetchRetryTimer = setTimeout(() => {
              prefetchRetryTimer = null;
              mintBackoffUntil = 0;
              void startMint(false);
            }, PREFETCH_RETRY_MS);
          }
        }
        return t;
      })
      .finally(() => {
        inflightMint = null;
      });
  }
  return inflightMint;
}

// While the server says the dish AI is off, a background token buys nothing (the library answers without one) and a phone
// that cannot mint only fills its console with warnings: no background mint. Read once from /api/health at runtime; when it
// reads true the prefetch starts by itself. A tap that needs a token still mints on demand (getTurnstileToken).
let dishAiOn: boolean | null = null;
let healthAsked = false;
function askHealth(): void {
  if (healthAsked) return;
  healthAsked = true;
  void fetch('/api/health').then((r) => r.json()).then((j: { dishAI?: boolean }) => { dishAiOn = j.dishAI === true; if (dishAiOn) prefetchTurnstile(); }).catch(() => { healthAsked = false; dishAiOn = null; });
}

/** Start a background mint now (page load, or right after a token was used). Safe to call often. */
export function prefetchTurnstile(): void {
  if (!SITE_KEY || typeof document === 'undefined') return;
  if (dishAiOn !== true) { askHealth(); return; }
  if (ready && Date.now() - ready.at < TOKEN_TTL_MS) return;
  if (Date.now() < mintBackoffUntil) return; // the last mint failed; wait out the backoff instead of hammering it
  void startMint();
}

function takeReady(): string | null {
  const t = ready?.token ?? null;
  ready = null; // single use
  queueMicrotask(prefetchTurnstile); // have the next one ready for the next tap
  return t;
}

/** Returns a fresh single-use token, or null when Turnstile is not configured or could not be minted. */
export async function getTurnstileToken(): Promise<string | null> {
  if (!SITE_KEY) return null;
  // main 2026-12-05, launch blocker: the token guards the AI path only, and nothing on the browse path may mount a widget
  // or reveal a challenge. QA saw the panel on /stove four times out of four, over «اختار حلتك!», because a tap-time mint
  // ran while /api/health could not be read and dishAiOn was null.
  // 2026-12-14 (Ibrahim via main): the token is not the dish AI's switch. The server demands a token on the AI path whatever
  // DISH_AI_ENABLED says (handler.ts, commit 843cd8b), so gating the mint on that flag left a real cook with 403
  // CHALLENGE_REQUIRED on every tap and a dead «محتاجين نتأكد إنك مش روبوت» screen whenever the dish AI was off. A token is
  // minted whenever this is called, and this is called from the generate tap only; the background prefetch keeps its own
  // health gate, so nothing is added to the page on the browse path.
  // Never make a real user wait long: use a ready token, else wait for the in-flight/new mint for at most
  // WAIT_BUDGET_MS. The mint keeps running in the background, so the next tap usually finds a token.
  if (ready && Date.now() - ready.at < TOKEN_TTL_MS) return takeReady();
  // The last mint failed and the backoff is still running: send now. Waiting again cannot produce a token, and the
  // server serves the library without one.
  if (Date.now() < mintBackoffUntil) return null;
  const deadline = Date.now() + (lastError ? SHORT_WAIT_BUDGET_MS : WAIT_BUDGET_MS);
  if (!window.turnstile) {
    const loaded = await Promise.race([loadScript().then(() => true, () => false), new Promise<boolean>((r) => setTimeout(() => r(false), SCRIPT_WAIT_MS))]);
    if (!loaded || !window.turnstile) return ready && Date.now() - ready.at < TOKEN_TTL_MS ? takeReady() : null;
  }
  for (let i = 0; i < 2; i++) {
    if (ready && Date.now() - ready.at < TOKEN_TTL_MS) return takeReady();
    const left = deadline - Date.now();
    if (left <= 0) break;
    // item 3: a mint started from a tap may show the Arabic card. An in-flight silent prefetch is upgraded in place.
    promptWanted = true;
    const m = startMint(true);
    pendingReveal?.();
    await Promise.race([m, new Promise<null>((r) => setTimeout(() => r(null), left))]);
    // the short budget ran out while the card is on screen: the person is tapping it, so wait for the mint itself (<= 90s)
    // the card is on screen, so the person is the one tapping: wait for the mint itself, but only for
    // INTERACTIVE_TIMEOUT_MS. A timeout here returns null (the request goes out, the server serves the library)
    // instead of throwing, which used to land the person on an error screen after 90s of loader (main 2026-12-15).
    if (challengeLive) {
      promptWanted = false;
      try { await m; } catch { /* card timed out: send without a token */ }
      return ready && Date.now() - ready.at < TOKEN_TTL_MS ? takeReady() : null;
    }
    promptWanted = false;
  }
  return null;
}

/** Discard any cached token (the server rejected it) so the next request mints a fresh one. */
export function resetTurnstile(): void {
  ready = null;
  // A retry from the UI has to really mint. Without clearing these the 30s+ backoff answered «حاول تاني» with null
  // instantly, so the button looked broken (main 2026-12-15).
  mintBackoffUntil = 0;
  lastError = null;
  if (prefetchRetryTimer) { clearTimeout(prefetchRetryTimer); prefetchRetryTimer = null; }
}

/** A prefetched, still-fresh token, or null. Never mints and never waits (main 2026-12-16, Ibrahim via main): a request
 *  leaves at once and only the AI path, refused with CHALLENGE_REQUIRED, asks for the visible check. */
export function takeReadyToken(): string | null {
  return ready && Date.now() - ready.at < TOKEN_TTL_MS ? takeReady() : null;
}

/** Read-only timings for tests and diagnostics: how long a robot check may hold a person (main 2026-12-15). */
export function getTurnstileConfig(): { interactiveTimeoutMs: number; prefetchRetryMs: number; waitBudgetMs: number } {
  return { interactiveTimeoutMs: INTERACTIVE_TIMEOUT_MS, prefetchRetryMs: PREFETCH_RETRY_MS, waitBudgetMs: WAIT_BUDGET_MS };
}

export function getTurnstileStats(): { minted: number; failed: number } {
  return { ...stats };
}

if (SITE_KEY && typeof window !== 'undefined') {
  // mint in the background on page load, never on tap
  if (document.readyState === 'complete') prefetchTurnstile();
  else window.addEventListener('load', () => prefetchTurnstile(), { once: true });
}
