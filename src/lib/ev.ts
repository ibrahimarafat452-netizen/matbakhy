// Anonymous usage counters. OFF unless the build has VITE_EV=1 (and the server has EV_ENABLED=1).
// No cookies, no personal data. Sends event NAMES plus a source tag (?src=, kept from the first visit) and
// one random device id made here (main 2026-12-16) so unique devices can be counted; the id never leaves this beacon.
// Events are queued and sent as ONE beacon after a short idle, so counting costs one KV write per visit.
const ON = import.meta.env.VITE_EV === '1';
const K_FIRST = 'matbakhy:ev:first';
const K_SRC = 'matbakhy:ev:src';
const K_LAST = 'matbakhy:ev:last';

export type EvName = 'first_open' | 'return_visit' | 'ingredients_pick' | 'generate' | 'dishes_shown';

/** What a dishes_shown event carries (Ibrahim via main 2026-12-17): how many dishes reached the screen, which source
 *  served them, and how many ingredients the cook had picked. Counts only - no dish name, no id, no ingredient name. */
export type DishesShown = { n: number; from: 'library' | 'server'; ing: number };

/** The payload for one show. `model` is the store's resultsModel, and only ONE value means the phone served it:
 *  `library-phone` (useRecipes sets it on both phone paths). The server's own library answers call themselves
 *  `library-closest`, so counting on a `library-` prefix would have filed server dishes under the phone's library. */
export function dishesShownPayload(count: number, model: string | null | undefined, ingredients: number): DishesShown {
  const clamp = (v: number) => Math.max(0, Math.min(50, Math.round(v) || 0));
  return { n: clamp(count), from: model === 'library-phone' ? 'library' : 'server', ing: clamp(ingredients) };
}

let queue: EvName[] = [];
let shown: DishesShown | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;

const ls = {
  get: (k: string): string | null => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* storage blocked: skip */ } },
};
const today = () => new Date().toISOString().slice(0, 10);

export function flushEv(): void {
  if (timer) { clearTimeout(timer); timer = undefined; }
  if (!queue.length) return;
  // main 2026-12-16 (Ibrahim via main): an anonymous random id, made on this device and stored only here, so the owner can
  // tell unique devices from page views. No account, no phone, no location, and it is never sent anywhere but this beacon.
  const body = JSON.stringify({ e: queue, src: ls.get(K_SRC) ?? 'direct', d: deviceId(), ...(shown ? { p: shown } : {}) });
  queue = [];
  shown = null;
  try { navigator.sendBeacon('/api/ev', new Blob([body], { type: 'text/plain' })); } catch { /* never surface */ }
}

const K_DEV = 'matbakhy:dev:v1';
/** A random id for this browser profile only. Clearing site data makes a new one - that is expected, not a bug. */
function deviceId(): string {
  const have = ls.get(K_DEV);
  if (have && /^[0-9a-f-]{36}$/.test(have)) return have;
  let id = '';
  try { id = crypto.randomUUID(); } catch { id = 'x' + Math.random().toString(16).slice(2) + Date.now().toString(16); }
  ls.set(K_DEV, id);
  return id;
}

/** Queue one event. Fire-and-forget: nothing is awaited and nothing can throw. An event name counts once per beacon,
 *  so `p` is the payload of the first show in that window. */
export function ev(n: EvName, p?: DishesShown): void {
  if (!ON || queue.includes(n)) return;
  queue.push(n);
  if (n === 'dishes_shown' && p && !shown) shown = p;
  if (!timer) timer = setTimeout(flushEv, 4000);
}

export function initEv(): void {
  if (!ON || typeof window === 'undefined') return;
  const p = new URLSearchParams(window.location.search);
  const first = ls.get(K_FIRST);
  if (!first) {
    // main 2026-12-16 (Ibrahim via main): the app never carries a UTM anywhere, so the source tag is the app's own ?src= only
    const s = (p.get('src') ?? '').toLowerCase();
    if (/^[a-z0-9_-]{1,24}$/.test(s)) ls.set(K_SRC, s);
    ls.set(K_FIRST, today());
    ev('first_open');
  } else if (ls.get(K_LAST) !== today() && first !== today()) {
    ev('return_visit');
  }
  ls.set(K_LAST, today());
  window.addEventListener('pagehide', flushEv);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushEv(); });
}
