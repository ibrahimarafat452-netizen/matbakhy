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
export function registerSW(): void {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator) || !import.meta.env.PROD) return;
  // A controller change means an update took over - but the FIRST install also fires it when the worker claims the
  // page, and reloading then would loop. Only reload when this page was already controlled.
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloading || !hadController) return;
    reloading = true;
    location.reload();
  });
  void navigator.serviceWorker.register('/sw.js').then((reg) => {
    // (c) main 2026-12-04: check for a new build when the tab comes back into view, so the banner appears sooner
    // instead of only on the next full load. Never auto-activates: the update still waits for the «حدّث» tap.
    lastCheck = Date.now();
    const check = () => {
      if (document.visibilityState !== 'visible') return;
      const now = Date.now();
      if (now - lastCheck < UPDATE_CHECK_MS) return;
      lastCheck = now;
      void reg.update().catch(() => {});
    };
    document.addEventListener('visibilitychange', check);
    window.addEventListener('focus', check);
    if (reg.waiting) {
      state = { waiting: reg.waiting };
      emit();
    }
    reg.addEventListener('updatefound', () => {
      const sw = reg.installing;
      if (!sw) return;
      sw.addEventListener('statechange', () => {
        if (sw.state === 'installed' && navigator.serviceWorker.controller) {
          state = { waiting: sw };
          emit();
        }
      });
    });
  });
}

export function applyUpdate(): void {
  state.waiting?.postMessage('SKIP_WAITING');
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
