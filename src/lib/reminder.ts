/** Meal-time reminder (main 2026-12-03 8:23, option B): local, opt-in, best-effort.
 *
 *  The page owns the preference (localStorage for the UI) and mirrors it into IndexedDB, because the
 *  service worker cannot read localStorage. The worker decides when to show the cue and writes back the
 *  local day it last showed. The decision itself is a pure function here so it can be tested; the worker
 *  carries a mirror of it (scripts/build-sw.mjs) — change both together, tests/unit/reminder.test.ts is
 *  the reference behaviour.
 *
 *  No server, no push, no data leaves the device. Delivery is best-effort: Chrome/Android can run a
 *  periodic check for an installed app; iOS only shows these while the app is installed and awake, which
 *  is why the settings copy says so plainly.
 */
export type Meal = 'breakfast' | 'lunch' | 'dinner';
/** One line the cue can carry: a short title and the body the visitor reads. */
export interface Cue { title: string; body: string }
export interface Reminder {
  enabled: boolean;
  /** one wall clock per meal, 'HH:MM'. Each meal fires its own fresh cue (main 2026-12-03). */
  times: Record<Meal, string>;
  /** notification copy, written by the page so the Arabic lives in one place (lib/reminderCopy.ts) */
  title?: string;
  body?: string;
  /** three variants per meal; the worker picks one per Cairo day */
  hooks?: Partial<Record<Meal, Cue[]>>;
}

export const REMINDER_KEY = 'matbakhy:reminder:v1';
export const MEAL_TIMES: Record<Meal, string> = { breakfast: '08:00', lunch: '14:00', dinner: '20:00' };
export const MEALS: Meal[] = ['breakfast', 'lunch', 'dinner'];
export const DEFAULT_REMINDER: Reminder = { enabled: false, times: { ...MEAL_TIMES } };
/** One record per meal, so فطار firing never suppresses غدا. */
export const lastDayKey = (meal: Meal): string => SW_LAST_DAY + ':' + meal;
/** A cue older than this is not shown late: the point is the meal, not a backlog. */
export const SHOW_WINDOW_MIN = 180;
export const SW_DB = 'matbakhy-sw';
export const SW_STORE = 'kv';
export const SW_REMINDER = 'reminder';
export const SW_LAST_DAY = 'reminder:lastDay';

export function dueMinutes(time: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(time ?? '').trim());
  if (!m) return null;
  const h = Number(m[1]);
  const mi = Number(m[2]);
  if (!Number.isFinite(h) || !Number.isFinite(mi) || h > 23 || mi > 59) return null;
  return h * 60 + mi;
}

/** Quiet hours, Cairo: the server sends no meal push from 23:00 up to 06:00, so the settings refuse such a pick
 *  instead of storing a time that can never fire. Same bounds as functions/_lib/pushSchedule. */
export const QUIET_FROM = 23 * 60;
export const QUIET_TO = 6 * 60;
export const inQuietHours = (minutes: number): boolean => minutes >= QUIET_FROM || minutes < QUIET_TO;
/** True when this picked time falls in quiet hours (junk is not a quiet pick: the picker's own validation handles that). */
export const quietPick = (time: string): boolean => { const m = dueMinutes(time); return m !== null && inQuietHours(m); };

/** Which meal's cue is due now: its own time has passed, it is inside its window, and it has not fired today.
 *  Returns null when nothing is due, so the worker shows at most one cue per meal per local day. */
export function dueMeal(a: {
  enabled: boolean;
  times: Record<Meal, string>;
  nowMin: number;
  today: string;
  lastDays: Partial<Record<Meal, string | null>>;
  windowMin?: number;
}): Meal | null {
  const w = a.windowMin ?? SHOW_WINDOW_MIN;
  if (!a.enabled) return null;
  for (const meal of MEALS) {
    const due = dueMinutes(a.times[meal] ?? '');
    if (due === null) continue;
    if (a.lastDays[meal] === a.today) continue;
    if (a.nowMin >= due && a.nowMin <= due + w) return meal;
  }
  return null;
}

/** Today's date and minute-of-day where the visitor lives (Egypt), independent of the device timezone. */
export function cairoNow(now: Date = new Date()): { day: string; minutes: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false,
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '00';
  const h = Number(get('hour')) % 24;
  return { day: `${get('year')}-${get('month')}-${get('day')}`, minutes: h * 60 + Number(get('minute')) };
}

export function readReminder(): Reminder {
  try {
    const raw = localStorage.getItem(REMINDER_KEY);
    if (!raw) return DEFAULT_REMINDER;
    const j = JSON.parse(raw) as Partial<Reminder> & { meal?: Meal; time?: string };
    // v1 stored one meal and one time; migrate it into that meal's slot and keep the other two defaults.
    const times: Record<Meal, string> = { ...MEAL_TIMES };
    if (j.times) for (const m of MEALS) { const t = j.times[m]; if (dueMinutes(t ?? '') !== null) times[m] = t!; }
    if (!j.times && j.meal && dueMinutes(j.time ?? '') !== null) times[j.meal] = String(j.time);
    return { enabled: j.enabled === true, times, title: j.title, body: j.body, hooks: j.hooks };
  } catch {
    return DEFAULT_REMINDER;
  }
}

export function saveReminder(r: Reminder): void {
  try { localStorage.setItem(REMINDER_KEY, JSON.stringify(r)); } catch { /* private mode: lasts for the session */ }
}

// --- the worker's side of the contract: one IndexedDB store, two keys ---
function idb(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const req = indexedDB.open(SW_DB, 1);
    req.onupgradeneeded = () => { const db = req.result; if (!db.objectStoreNames.contains(SW_STORE)) db.createObjectStore(SW_STORE); };
    req.onsuccess = () => res(req.result);
    req.onerror = () => rej(req.error);
  });
}

export async function swPut(key: string, value: unknown): Promise<void> {
  const db = await idb();
  await new Promise<void>((res, rej) => {
    const t = db.transaction(SW_STORE, 'readwrite');
    t.objectStore(SW_STORE).put(value, key);
    t.oncomplete = () => res();
    t.onerror = () => rej(t.error);
  });
  db.close();
}

export async function swGet<T>(key: string): Promise<T | null> {
  const db = await idb();
  const out = await new Promise<T | null>((res) => {
    const t = db.transaction(SW_STORE, 'readonly');
    const g = t.objectStore(SW_STORE).get(key);
    g.onsuccess = () => res((g.result as T) ?? null);
    g.onerror = () => res(null);
  });
  db.close();
  return out;
}

export function notificationSupport(): 'ok' | 'unsupported' | 'denied' {
  if (typeof Notification === 'undefined' || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  return 'ok';
}

export function permissionGranted(): boolean {
  return typeof Notification !== 'undefined' && Notification.permission === 'granted';
}

/** Ask for permission and hand the preference to the worker. Returns what happened so the UI can say it. */
export async function enableReminder(r: Reminder): Promise<'ok' | 'unsupported' | 'denied' | 'notsaved'> {
  const support = notificationSupport();
  if (support !== 'ok') return support;
  let p: NotificationPermission = Notification.permission;
  if (p !== 'granted') p = await Notification.requestPermission();
  if (p !== 'granted') return 'denied';
  const full: Reminder = { ...r, enabled: true };
  await swPut(SW_REMINDER, full);
  await registerPeriodicSync();
  await checkNow();
  // server push on top of the local cue. main 2026-12-04: the save is awaited, because a picker that looks set while the
  // server never stored the time is a lie. 'off' means the feature is not live (the local cue still works); 'error' means
  // the server refused or the network dropped it, and the caller must say so.
  const saved = await import('./pushClient').then((m) => m.enablePush(full.times)).catch(() => 'error' as const);
  return saved === 'error' ? 'notsaved' : 'ok';
}

export async function disableReminder(r: Reminder): Promise<void> {
  const full: Reminder = { ...r, enabled: false };
  await swPut(SW_REMINDER, full);
  await unregisterPeriodicSync();
  void import('./pushClient').then((m) => m.disablePush()).catch(() => {});
}

/** Chrome can wake an installed app for this; every other browser silently does nothing. */
export async function registerPeriodicSync(): Promise<boolean> {
  try {
    const reg = await navigator.serviceWorker.ready;
    const ps = (reg as unknown as { periodicSync?: { register: (tag: string, o: { minInterval: number }) => Promise<void> } }).periodicSync;
    if (!ps) return false;
    await ps.register('matbakhy-reminder', { minInterval: 12 * 60 * 60 * 1000 });
    return true;
  } catch { return false; }
}

async function unregisterPeriodicSync(): Promise<void> {
  try {
    const reg = await navigator.serviceWorker.ready;
    const ps = (reg as unknown as { periodicSync?: { unregister: (tag: string) => Promise<void> } }).periodicSync;
    await ps?.unregister('matbakhy-reminder');
  } catch { /* not supported */ }
}

/** Show the cue immediately, so the visitor can see the real notification without waiting for their meal
 *  time. Same copy path as the scheduled cue; the worker shows it even while a window is open. */
export async function previewReminder(cue: Cue): Promise<'ok' | 'unsupported' | 'denied'> {
  const support = notificationSupport();
  if (support !== 'ok') return support;
  let p: NotificationPermission = Notification.permission;
  if (p !== 'granted') p = await Notification.requestPermission();
  if (p !== 'granted') return 'denied';
  try {
    const reg = await navigator.serviceWorker.ready;
    reg.active?.postMessage({ type: 'reminder:preview', cue });
    return 'ok';
  } catch { return 'unsupported'; }
}

/** Nudge the worker to evaluate the reminder right now (it stays silent while a window is visible). */
export async function checkNow(): Promise<void> {
  try {
    const reg = await navigator.serviceWorker.ready;
    reg.active?.postMessage({ type: 'reminder:check' });
  } catch { /* no worker */ }
}

/** The local day the worker last showed a cue, so the settings screen can stay honest about it. */
export function lastShownDay(): Promise<string | null> {
  return swGet<string>(SW_LAST_DAY);
}
