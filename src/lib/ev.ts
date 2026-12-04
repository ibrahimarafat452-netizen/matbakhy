// Anonymous usage counters. OFF unless the build has VITE_EV=1 (and the server has EV_ENABLED=1).
// No cookies, no device id. Sends event NAMES plus a source tag (?src= or ?utm_source=, kept from the first visit).
// Events are queued and sent as ONE beacon after a short idle, so counting costs one KV write per visit.
const ON = import.meta.env.VITE_EV === '1';
const K_FIRST = 'matbakhy:ev:first';
const K_SRC = 'matbakhy:ev:src';
const K_LAST = 'matbakhy:ev:last';

export type EvName = 'first_open' | 'return_visit' | 'ingredients_pick' | 'generate';
let queue: EvName[] = [];
let timer: ReturnType<typeof setTimeout> | undefined;

const ls = {
  get: (k: string): string | null => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* storage blocked: skip */ } },
};
const today = () => new Date().toISOString().slice(0, 10);

export function flushEv(): void {
  if (timer) { clearTimeout(timer); timer = undefined; }
  if (!queue.length) return;
  const body = JSON.stringify({ e: queue, src: ls.get(K_SRC) ?? 'direct' });
  queue = [];
  try { navigator.sendBeacon('/api/ev', new Blob([body], { type: 'text/plain' })); } catch { /* never surface */ }
}

export function ev(n: EvName): void {
  if (!ON || queue.includes(n)) return;
  queue.push(n);
  if (!timer) timer = setTimeout(flushEv, 4000);
}

export function initEv(): void {
  if (!ON || typeof window === 'undefined') return;
  const p = new URLSearchParams(window.location.search);
  const first = ls.get(K_FIRST);
  if (!first) {
    const s = (p.get('src') ?? p.get('utm_source') ?? '').toLowerCase();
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
