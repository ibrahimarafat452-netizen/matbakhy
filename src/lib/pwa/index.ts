// PWA runtime: service-worker registration with an explicit update flow, and the install prompt.
// The user decides when an update activates ("فيه نسخة جديدة" -> SKIP_WAITING -> reload).
import { useEffect, useState } from 'react';

type UpdateState = { waiting: ServiceWorker | null };
const listeners = new Set<(s: UpdateState) => void>();
let state: UpdateState = { waiting: null };
const emit = () => listeners.forEach((l) => l(state));

let reloading = false;
let lastCheck = 0;
/** A returning tab re-checks the worker at most once a minute; a quick app switch must not hammer the network. */
const UPDATE_CHECK_MS = 60_000;
const FRESH_PAGE_MS = 8000;
export function registerSW(): void {
  const registeredAt = Date.now();
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator) || !import.meta.env.PROD) return;
  // A controller change means an update took over - but the FIRST install also fires it when the worker claims the
  // page, and reloading then would loop. Only reload when this page was already controlled.
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloading || !hadController) return;
    reloading = true;
    location.reload();
  });
  // Ask the worker to warm the library once this page is loaded and controlled (main 2026-12-05: the warm needs a
  // lifetime the worker owns, and activation must never be held open for it - that hung reloads).
  const askWarm = () => { try { navigator.serviceWorker.controller?.postMessage('WARM'); } catch { /* no worker yet */ } };
  window.addEventListener('load', () => { setTimeout(askWarm, 1500); }, { once: true });
  navigator.serviceWorker.addEventListener('controllerchange', askWarm);
  void navigator.serviceWorker.register('/sw.js').then((reg) => {
    // (c) main 2026-12-04: check for a new build when the tab comes back into view, so the banner appears sooner
    // instead of only on the next full load. Never auto-activates: the update still waits for the «حدّث» tap.
    lastCheck = Date.now();
    const check = () => {
      if (document.visibilityState !== 'visible') return;
      const now = Date.now();
      if (now - lastCheck < UPDATE_CHECK_MS) return;
      lastCheck = now;
      void reg.update().then(showIfWaiting).catch(() => {});
    };
    document.addEventListener('visibilitychange', check);
    window.addEventListener('focus', check);
    // QA 2026-12-05: a new worker that installs mid-session must NOT take over on its own - that is what the
    // «فيه نسخة جديدة» banner and the «حدّث» tap are for. Only a page that has just loaded (nothing to lose, no
    // ingredients typed yet) hands over at once. Everything else waits for the tap, and applyUpdate() sends the message.
    reg.addEventListener('updatefound', () => {
      const fresh = reg.installing;
      if (!fresh) return;
      fresh.addEventListener('statechange', () => {
        if (fresh.state !== 'installed' || !navigator.serviceWorker.controller) return;
        if (Date.now() - registeredAt < FRESH_PAGE_MS) { try { fresh.postMessage('SKIP_WAITING'); } catch { /* next load */ } return; }
        state = { waiting: fresh };
        emit();
      });
    });
    // The banner must not depend on catching one statechange event: whatever path produced a waiting worker, the
    // registration itself is the source of truth, so re-read it after every update check too.
    const showIfWaiting = () => { if (reg.waiting && !state.waiting) { state = { waiting: reg.waiting }; emit(); } };
    if (reg.waiting) {
      reg.waiting.postMessage('SKIP_WAITING');
      return;
    }
    // and look for a new build straight away instead of only after the first minute
    void reg.update().then(showIfWaiting).catch(() => {});
    // main 2026-12-05: the banner must not depend on catching one updatefound event either - a registration that was
    // already installing when this page asked for an update never fires it here. Reading the registration is local and
    // cheap, so check it every few seconds; that is the only path that cannot be missed.
    window.setInterval(showIfWaiting, 3000);
  });
}

export function applyUpdate(): void {
  // main 2026-12-05: a tap that throws must never be silent - a redundant ServiceWorker object makes postMessage raise
  // InvalidStateError and the button then does nothing at all. Retry a few times too: a worker that has just reached
  // `waiting` can still be finishing its install, and a message sent in that window is dropped.
  // Resolve the waiting worker from the registration at the moment of the tap. A handle captured earlier can be a
  // redundant ServiceWorker object, and a message to that one is answered by a worker that is no longer waiting.
  const send = () => {
    void navigator.serviceWorker.getRegistration().then((reg) => {
      const w = reg?.waiting ?? state.waiting;
      if (!w) return;
      try { w.postMessage('SKIP_WAITING'); } catch (err) { console.warn('[pwa] SKIP_WAITING failed', err); }
    }).catch((err) => console.warn('[pwa] registration lookup failed', err));
  };
  send();
  for (let i = 1; i <= 4; i += 1) window.setTimeout(send, i * 400);
}

export function useUpdateAvailable(): boolean {
  const [s, setS] = useState(state);
  useEffect(() => {
    const l = (next: UpdateState) => setS({ ...next });
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);
  return s.waiting !== null;
}

// --- Install prompt ---
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}
let deferred: BeforeInstallPromptEvent | null = null;
const installListeners = new Set<() => void>();
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e as BeforeInstallPromptEvent;
    installListeners.forEach((l) => l());
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    installListeners.forEach((l) => l());
  });
}

const isIos = () => typeof navigator !== 'undefined' && /iphone|ipad|ipod/i.test(navigator.userAgent);
const isStandalone = () =>
  typeof window !== 'undefined' &&
  (window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true);

export type InstallState = 'native' | 'ios' | 'unavailable' | 'installed';
export function useInstallState(): InstallState {
  const [, force] = useState(0);
  useEffect(() => {
    const l = () => force((n) => n + 1);
    installListeners.add(l);
    return () => void installListeners.delete(l);
  }, []);
  if (isStandalone()) return 'installed';
  if (deferred) return 'native';
  if (isIos()) return 'ios';
  return 'unavailable';
}
export async function promptInstall(): Promise<void> {
  await deferred?.prompt();
  deferred = null;
  installListeners.forEach((l) => l());
}
