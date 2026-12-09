import type { Recipe } from '../../contract';
import { nameKey, readyRank } from './stovePages';

/** Ibrahim's numbers, in one place (via main 2026-12-08): all four are his to change. */
export const ROTATION = {
  /** a dish cooked or rated leaves the results for this many days, then comes back. Ibrahim via main 2026-12-08: three days,
   *  and a rating counts like cooking it - «لو قيّمه يبقى أكله». */
  excludeDays: 3,
  /** the best dishes by the rule: always inside the round */
  anchors: 3,
  /** the window moves this many places per Cairo day */
  windowPerDay: 6,
  /** dishes in one round */
  roundSize: 15,
};

export type Signal = { name: string; at: number };

/** The Cairo day number for a moment: the window and the exclusion turn over at midnight Cairo, not UTC. */
export function cairoDay(now: number): number {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(now));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return Math.floor(Date.UTC(get('year'), get('month') - 1, get('day')) / 86_400_000);
}

/** Dishes cooked or rated inside the last `excludeDays` Cairo days are out; the rest come back in the same order. */
export function afterExclusion<T extends Recipe>(ranked: T[], cooked: Signal[], rated: Signal[], now: number): T[] {
  const today = cairoDay(now);
  const out = new Set<string>();
  for (const s of [...cooked, ...rated]) {
    if (!s?.name) continue;
    if (today - cairoDay(s.at) < ROTATION.excludeDays) out.add(s.name);
  }
  return ranked.filter((r) => !out.has(nameKey(r)));
}

/** The 12-dish slice of the ranked list from #4 to the end: it moves `windowPerDay` every Cairo day and wraps at the end. */
export function todayWindow<T extends Recipe>(ranked: T[], day: number): T[] {
  const rest = ranked.slice(ROTATION.anchors);
  const size = ROTATION.roundSize - ROTATION.anchors;
  if (!rest.length) return [];
  // The step is 6 as Ibrahim asked, but only when 6 and the tail have no common divisor: on a 12-dish tail a 6 step is a
  // half turn, so page one alternated between two states for ever (QA 2026-12-08, 12 days of a browser clock: period 2).
  // So the step is the largest number up to 6 that is coprime with the tail - 6 on 25/35/49, 5 on 12/48, 4 on 15.
  const step = (() => {
    const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
    for (let s = Math.min(ROTATION.windowPerDay, Math.max(1, rest.length - 1)); s > 1; s--) if (gcd(s, rest.length) === 1) return s;
    return 1;
  })();
  const start = ((day * step) % rest.length + rest.length) % rest.length;
  // a tail no longer than the window is the whole window, rotated: the same dishes come back in a new order every day
  if (rest.length <= size) return [...rest.slice(start), ...rest.slice(0, start)];
  const out: T[] = [];
  for (let i = 0; i < size; i++) out.push(rest[(start + i) % rest.length]!);
  return out;
}

/**
 * One round: the anchors, then today's window. Page one is the first anchor plus the two best dishes of the SIX NEW dishes
 * of the day that are missing exactly what the anchor is missing - same band, so the top of the screen reads as one kind of
 * dish, and page one changes every day (main 2026-12-08: picking from the whole 12-dish window repeated page one on days 5
 * and 6, because two days' windows share 5 dishes). Falls back to the rest of the window, then to the three anchors.
 */
export function roundFor<T extends Recipe>(ranked: T[], day: number): T[] {
  const anchors = ranked.slice(0, ROTATION.anchors);
  const window = todayWindow(ranked, day);
  const rest = window.slice();
  const page1: T[] = [];
  if (anchors.length) {
    const lead = anchors[0]!;
    const fresh = rest.slice(0, ROTATION.windowPerDay); // the six new dishes of the day
    const pick = (pool: T[]) => pool.filter((r) => readyRank(r) === readyRank(lead)).slice(0, 2);
    let pair = pick(fresh);
    // the day's six carry no pair in the anchor's band: take the best two of the day's six anyway, so page one still moves
    // every day (the whole-window fallback kept landing on the same pair on days 5 and 6, measured on two real fridges)
    if (pair.length < 2) pair = fresh.slice(0, 2);
    if (pair.length < 2) pair = pick(rest);
    if (pair.length >= 2) {
      page1.push(lead, pair[0]!, pair[1]!);
      rest.splice(rest.indexOf(pair[0]!), 1);
      rest.splice(rest.indexOf(pair[1]!), 1);
    } else {
      page1.push(...anchors);
    }
  }
  const tail = [...anchors.filter((a) => !page1.includes(a)), ...rest]
    .map((r, i) => ({ r, i }))
    .sort((a, b) => readyRank(a.r) - readyRank(b.r) || a.i - b.i)
    .map((x) => x.r);
  return [...page1, ...tail].slice(0, ROTATION.roundSize);
}
