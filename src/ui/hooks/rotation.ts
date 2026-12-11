/** The rotation counter (Ibrahim 11 Dec 2026, via main): the day rotation advances when the cook uses the app, not when the
 *  clock turns. One counter per fridge (meal + the picked ids), kept on the device: the first generate of a new Cairo day
 *  moves it one step, every later generate that day keeps it, so the same fridge shows the same dishes all day. Nothing is
 *  written to KV, and the server reads the counter from the request instead of the calendar.
 *
 *  Shape (localStorage `matbakhy:rotation:v1`):
 *    { "dinner|chicken,rice": { "step": 3, "day": "2026-12-11" }, ... }  — the last MAX_FRIDGES keys are kept.
 */
const KEY = 'matbakhy:rotation:v1';
const MAX_FRIDGES = 20;

type Row = { step: number; day: string };
type Store = Record<string, Row>;

const cairoDay = (now: Date): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);

function read(): Store {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
    const j = raw ? (JSON.parse(raw) as unknown) : null;
    if (!j || typeof j !== 'object') return {};
    const out: Store = {};
    for (const [k, v] of Object.entries(j as Record<string, unknown>)) {
      const row = v as Row | null;
      if (row && typeof row.step === 'number' && typeof row.day === 'string') out[k] = { step: row.step, day: row.day };
    }
    return out;
  } catch { return {}; }
}

function write(store: Store): void {
  try {
    if (typeof localStorage === 'undefined') return;
    const keys = Object.keys(store);
    if (keys.length > MAX_FRIDGES) for (const k of keys.slice(0, keys.length - MAX_FRIDGES)) delete store[k];
    localStorage.setItem(KEY, JSON.stringify(store));
  } catch { /* private mode: the counter just stays at today's step */ }
}

/** The fridge a counter belongs to: the meal plus the picks, order-independent. */
export const fridgeKey = (meal: string, picks: readonly string[]): string => `${meal}|${[...picks].sort().join(',')}`;

/** The step to send with this request. The first generate of a new Cairo day for this fridge moves the counter once; every
 *  later generate that day (including «غيّرها» pages) returns the same step, so the page does not shuffle under the cook. */
export function rotationStep(key: string, now: Date = new Date()): number {
  const store = read();
  const day = cairoDay(now);
  const row = store[key];
  if (!row) { store[key] = { step: 0, day }; write(store); return 0; }
  if (row.day === day) return row.step;
  const next = { step: row.step + 1, day };
  store[key] = next;
  write(store);
  return next.step;
}

/** Test/debug helper: forget every counter. */
export function resetRotation(): void { try { localStorage.removeItem(KEY); } catch { /* nothing to clear */ } }


/** Per-dish freshness (Ibrahim 2026-12-08; per-dish instead of a carried page, main 2026-12-11). One map on the device:
 *    { "eg-037": { "step": 3, "count": 2 }, ... }   (localStorage `matbakhy:freshness:v1`)
 *  It survives a changed fridge, an added or removed ingredient, a skipped day and a meal switch, because it is keyed on the
 *  dish, not on the ingredient set. Only the last SHOWN_WINDOW steps are kept: the page carries the previous step and the
 *  rest is a ranking hint. */
const SHOWN_KEY = 'matbakhy:freshness:v1';
const SHOWN_WINDOW = 5;
const SHOWN_MAX = 400;
export type ShownRow = { step: number; count: number };

export function readShown(): Record<string, ShownRow> {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(SHOWN_KEY) : null;
    const j = raw ? (JSON.parse(raw) as Record<string, unknown>) : null;
    const out: Record<string, ShownRow> = {};
    if (!j || typeof j !== 'object') return out;
    for (const [id, v] of Object.entries(j)) {
      const row = v as ShownRow | null;
      if (row && typeof row.step === 'number' && typeof row.count === 'number') out[id] = { step: row.step, count: row.count };
    }
    return out;
  } catch { return {}; }
}

/** The rows worth sending: what was shown on EARLIER steps, inside the window. The rows of the current step are left out on
 *  purpose - they are the page the cook is looking at, and sending them would make a second generate in the same step
 *  rebuild a different page (the same day must keep the same page). */
export function shownForRequest(step: number): { id: string; step: number; count: number }[] {
  return Object.entries(readShown())
    .filter(([, r]) => r.step < step && step - r.step <= SHOWN_WINDOW)
    .map(([id, r]) => ({ id, step: r.step, count: r.count }))
    .slice(0, 120);
}

/** Remember that these dishes reached the screen on this step. Only called after a full page actually rendered. */
export function recordShown(step: number, ids: readonly string[]): void {
  try {
    if (typeof localStorage === 'undefined') return;
    const store = readShown();
    for (const id of ids) { const old = store[id]; store[id] = { step, count: (old?.count ?? 0) + 1 }; }
    const kept = Object.entries(store).filter(([, r]) => step - r.step <= SHOWN_WINDOW).slice(-SHOWN_MAX);
    localStorage.setItem(SHOWN_KEY, JSON.stringify(Object.fromEntries(kept)));
  } catch { /* private mode: the page is simply not carried */ }
}

/** Test/debug helper: forget the freshness map. */
export function resetShown(): void { try { localStorage.removeItem(SHOWN_KEY); } catch { /* nothing to clear */ } }
