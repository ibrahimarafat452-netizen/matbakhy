/** Server meal push, client side. Everything here is best-effort and silent: if the server flag is off, the browser has
 *  no PushManager (iPhone Safari outside an installed PWA, old browsers) or permission is missing, nothing happens and
 *  the local reminder keeps working. iPhone: Web Push works only for an installed home-screen app on iOS 16.4+. */
import { MEALS, readReminder, type Meal } from './reminder';

const KEY = 'matbakhy:push:v1';
const toKey = (b64u: string): Uint8Array => {
  const p = b64u.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64u.length + 3) % 4);
  return Uint8Array.from(atob(p), (c) => c.charCodeAt(0));
};
export const pushSupported = (): boolean => typeof navigator !== 'undefined' && 'serviceWorker' in navigator && typeof window !== 'undefined' && 'PushManager' in window && 'Notification' in window;

export async function enablePush(times?: Partial<Record<Meal, string>>): Promise<'ok' | 'off' | 'unsupported' | 'denied' | 'error'> {
  if (!pushSupported()) return 'unsupported';
  if (Notification.permission !== 'granted') return 'denied';
  try {
    const info = (await (await fetch('/api/push/key')).json()) as { enabled?: boolean; key?: string };
    if (!info.enabled || !info.key) return 'off';
    const reg = await navigator.serviceWorker.ready;
    const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toKey(info.key) as BufferSource }));
    const res = await fetch('/api/push/subscribe', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ endpoint: sub.endpoint, meals: MEALS, times: times ?? readReminder().times }) });
    if (!res.ok) return 'error';
    try { localStorage.setItem(KEY, String(Date.now())); } catch { /* optional */ }
    return 'ok';
  } catch { return 'error'; }
}

export async function disablePush(): Promise<void> {
  if (!pushSupported()) return;
  try {
    const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
    if (!sub) return;
    await fetch('/api/push/unsubscribe', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ endpoint: sub.endpoint }) }).catch(() => {});
    await sub.unsubscribe();
    try { localStorage.removeItem(KEY); } catch { /* optional */ }
  } catch { /* best effort */ }
}

/** Call on app start when the reminder is on: re-posts the subscription at most every 14 days (the server keeps it 45 days; a repeat costs 0 writes). */
export async function refreshPushIfDue(): Promise<void> {
  try {
    const last = Number(localStorage.getItem(KEY) || 0);
    if (Date.now() - last > 14 * 86400_000) await enablePush();
  } catch { /* optional */ }
}

/** True only when the server says meal push is live. The settings reminder section stays hidden until then (main 2026-12-04). */
export async function pushIsLive(): Promise<boolean> {
  try { return ((await (await fetch('/api/push/key')).json()) as { enabled?: boolean }).enabled === true; } catch { return false; }
}
