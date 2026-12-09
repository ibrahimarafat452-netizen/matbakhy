import { describe, expect, it } from 'vitest';
import { readyFirst, readyRank, stoveOrder } from '../../src/ui/lib/stoveOrder';
import type { Recipe } from '../../src/contract';
import { readFileSync } from 'node:fs';
import { haveSet, multiLibrary, serveOrder, serveSeed } from '../../functions/_lib/library';
import type { Context } from '../../src/lib/recipe-engine/validate';
import type { LibraryIndexEntry } from '../../src/contract/library';

const dish = (id: string, name: string, matchStatus: Recipe['matchStatus'], opt = 0): Recipe =>
  ({ id, name, matchStatus, optionalAdditions: Array.from({ length: opt }, (_, i) => `x${i}`) } as unknown as Recipe);

// The server's answer, in its final order: the meal first, then the missing count inside that meal rank, then the meal fit.
// Missing one (سجق) sits after two ready dishes of the same meal rank, and a ready dish of the NEARER meal rank
// (ملوخية, rank 1) sits below it - that is the meal key doing its job (Ibrahim via main 2026-12-08).
const SERVER = [
  dish('eg-020', 'بامية بالصلصة', 'unknown'),
  dish('eg-112', 'جاكود نوبي', 'unknown'),
  dish('eg-030', 'سجق بالصلصة', 'needs_small_addition', 1),
  dish('eg-111', 'ويكة نوبية', 'needs_small_addition', 2),
  dish('hm-042', 'ملوخية بالثوم والكزبرة', 'fully_matched'),
  dish('tb-117', 'بامية بالزيت والكزبرة', 'fully_matched'),
];

describe('the stove renders the order the server computed, and never re-ranks it (main 2026-12-08)', () => {
  it('keeps the server order exactly, page one and every page after it', () => {
    expect(stoveOrder(SERVER, 0, SERVER.length).map((r) => r.id)).toEqual(SERVER.map((r) => r.id));
    expect(stoveOrder(SERVER, 3, SERVER.length).map((r) => r.id)).toEqual(SERVER.map((r) => r.id));
  });
  it('never lifts a ready dish above a dish the server ranked before it', () => {
    // the staging failure this replaces: ready dishes pulled above a missing one on the next page
    const readyAfterMissing = [...SERVER, dish('z', 'طبق جاهز', 'fully_matched')];
    expect(stoveOrder(readyAfterMissing, 0, SERVER.length).map((r) => r.id).at(-1)).toBe('z');
  });
  it('missing ascends inside one meal rank, which is the order the server already sent', () => {
    const missing = SERVER.slice(0, 4).map((r) => (r.matchStatus === 'needs_small_addition' ? (r.optionalAdditions?.length ?? 1) : 0));
    expect(missing).toEqual([0, 0, 1, 2]);
    expect(stoveOrder(SERVER, 0, SERVER.length).slice(0, 4).map((r) => r.matchStatus === 'needs_small_addition' ? (r.optionalAdditions?.length ?? 1) : 0)).toEqual([0, 0, 1, 2]);
  });
  it('a later «غيّرهم» batch is appended as it arrived, not re-sorted by the screen', () => {
    const batch = [dish('a', 'أ', 'needs_small_addition', 2), dish('b', 'ب', 'fully_matched'), dish('c', 'ج', 'needs_small_addition', 1)];
    expect(stoveOrder([...SERVER, ...batch], 0, SERVER.length).map((r) => r.id)).toEqual([...SERVER, ...batch].map((r) => r.id));
  });
  it('readyFirst itself is still the readiness order (used to read a card, not to re-rank the list)', () => {
    const batch = [dish('a', 'أ', 'needs_small_addition', 2), dish('b', 'ب', 'fully_matched'), dish('c', 'ج', 'needs_small_addition', 1)];
    expect(readyFirst(batch).map((r) => r.id)).toEqual(['b', 'c', 'a']);
  });
});

describe('a «غيّرهم» batch is merged into the missing order, never appended after it (QA 2026-12-08)', () => {
  it('a ready dish from the new batch never lands below a missing one', () => {
    const shown = [dish('a', 'جاهز أ', 'unknown'), dish('b', 'ناقص واحد', 'needs_small_addition', 1), dish('c', 'ناقص اتنين', 'needs_small_addition', 2)];
    const batch = [dish('d', 'جاهز د', 'unknown'), dish('e', 'جاهز هـ', 'unknown'), dish('f', 'ناقص ف', 'needs_small_addition', 1)];
    const merged = readyFirst([...shown, ...batch]);
    expect(merged.map((r) => readyRank(r))).toEqual([0, 0, 0, 1, 1, 2]);
    // stable inside a band: what the cook already saw keeps its order, the new dishes follow it
    expect(merged.map((r) => r.id)).toEqual(['a', 'd', 'e', 'b', 'f', 'c']);
  });
});

describe('the two-ingredient breakfast QA measured on staging (بيض + طماطم)', () => {
  it('the second batch keeps the missing order: 0 then 1 then 2, no ready dish below a missing one', () => {
    const index = JSON.parse(readFileSync('public/library/index.json', 'utf8')) as LibraryIndexEntry[];
    const mk = (excluded: string[]): Context => ({
      selected: [{ key: 'eggs', role: 'main', nameAr: 'بيض' }, { key: 'tomato', role: 'main', nameAr: 'طماطم' }],
      pantry: [], pantryKeys: [], mealType: 'breakfast', excluded, servings: 4, invent: false,
    } as unknown as Context);
    const batch = (c: Context): Recipe[] => {
      const have = haveSet(c);
      const m = multiLibrary(c, index, false, 9, 6, undefined);
      return serveOrder([...m.strong, ...m.near], c.mealType, have, serveSeed(c.mealType, ['eggs', 'tomato'])) as unknown as Recipe[];
    };
    const first = batch(mk([]));
    const second = batch(mk(first.map((r) => r.name)));
    const merged = readyFirst([...first, ...second]).slice(0, 15);
    const ranks = merged.map(readyRank);
    expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
    expect(ranks.filter((x) => x === 0).length).toBeGreaterThan(0);
  });
});
