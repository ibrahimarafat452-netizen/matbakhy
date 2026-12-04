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
