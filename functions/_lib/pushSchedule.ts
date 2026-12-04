// When each meal push goes out. Pure functions: the cron worker and the tests share them.
// Slots are fixed Cairo wall-clock times. Subscribers are spread over BUCKETS windows of BUCKET_MIN minutes after the
// slot, because a free Worker may make only ~50 outgoing requests per run: each cron run serves one bucket (<= PUSH_MAX_PER_RUN).
export type Meal = 'breakfast' | 'lunch' | 'dinner';
export const MEALS: Meal[] = ['breakfast', 'lunch', 'dinner'];
export const SLOT_MIN: Record<Meal, number> = { breakfast: 8 * 60, lunch: 14 * 60, dinner: 20 * 60 };
export const BUCKETS = 12;
export const BUCKET_MIN = 5;
/** Quiet hours, Cairo: nothing is sent from 23:00 up to 06:00, and a push that waits in the phone expires before 23:00. */
export const QUIET_FROM = 23 * 60;
export const QUIET_TO = 6 * 60;
export const MEAL_BIT: Record<Meal, number> = { breakfast: 1, lunch: 2, dinner: 4 };

const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
export function cairoClock(ms: number): { day: string; minutes: number } {
  const o: Record<string, string> = {};
  for (const p of fmt.formatToParts(new Date(ms))) o[p.type] = p.value;
  return { day: `${o.year}-${o.month}-${o.day}`, minutes: Number(o.hour) * 60 + Number(o.minute) };
}
export const inQuietHours = (minutes: number): boolean => minutes >= QUIET_FROM || minutes < QUIET_TO;

/** Which (meal, bucket) is due at this instant, or null. Never during quiet hours. */
export function dueSlot(ms: number): { meal: Meal; bucket: number; day: string } | null {
  const { day, minutes } = cairoClock(ms);
  if (inQuietHours(minutes)) return null;
  for (const meal of MEALS) {
    const off = minutes - SLOT_MIN[meal];
    if (off >= 0 && off < BUCKETS * BUCKET_MIN) return { meal, bucket: Math.floor(off / BUCKET_MIN), day };
  }
  return null;
}
/** Seconds a push may wait in the push service: at most 2 h, and never past the start of quiet hours. */
export const ttlSeconds = (ms: number): number => {
  const { minutes } = cairoClock(ms);
  return Math.max(60, Math.min(2 * 3600, (QUIET_FROM - minutes) * 60));
};
/** Stable bucket for a subscription id (hex or base64url text). */
export const bucketOf = (id: string): number => { let h = 0; for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0; return h % BUCKETS; };
export const subKey = (bucket: number, id: string): string => `ps:${bucket}:${id}`;

// --- per-device times (main 2026-12-04): each subscriber's own فطار/غداء/عشا time drives its own send ---
/** The cron runs every STEP minutes, so a picked minute is rounded to the nearest STEP. The UI caption says so. */
export const STEP_MIN = 5;
export const roundToStep = (minutes: number): number => (Math.round(minutes / STEP_MIN) * STEP_MIN) % 1440;
export const parseClock = (t: unknown): number | null => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(t ?? '').trim());
  if (!m) return null;
  const h = Number(m[1]), mi = Number(m[2]);
  return h > 23 || mi > 59 ? null : h * 60 + mi;
};
const pad4 = (min: number): string => String(Math.floor(min / 60)).padStart(2, '0') + String(min % 60).padStart(2, '0');
/** One index key per (meal, rounded minute, subscription); the endpoint rides in the key's metadata so the cron needs no get. */
export const timeKey = (meal: Meal, slotMin: number, id: string): string => `pt:${meal}:${pad4(slotMin)}:${id}`;
export const timePrefix = (meal: Meal, slotMin: number): string => timeKey(meal, slotMin, '');
/** The rounded minute the cron run at `ms` serves, or null during quiet hours. */
export function dueMinute(ms: number): { slotMin: number; day: string } | null {
  const { day, minutes } = cairoClock(ms);
  if (inQuietHours(minutes)) return null;
  return { slotMin: minutes - (minutes % STEP_MIN), day };
}
/** A device's wanted slots: meal -> rounded minute. A pick inside quiet hours is not sent (the caption says so). */
export function wantedSlots(meals: Meal[], times: Partial<Record<Meal, unknown>> | undefined): Partial<Record<Meal, number>> {
  const out: Partial<Record<Meal, number>> = {};
  for (const m of meals) {
    const c = parseClock(times?.[m]);
    const slot = roundToStep(c ?? SLOT_MIN[m]);
    if (!inQuietHours(slot)) out[m] = slot;
  }
  return out;
}
