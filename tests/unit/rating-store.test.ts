// Rating-screen frequency store: «مرة واحدة كل فترة» = once per 7 days (D, spec leaves the period open).
import { describe, expect, it } from 'vitest';
import { markRatingShown, readRating, saveRatingAnswer, shouldShowRating, RATING_INTERVAL_MS } from '../../src/ui/components/rating/ratingStore';

const mkStore = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } };
};
const DAY = 24 * 60 * 60 * 1000;
const T0 = 1_800_000_000_000;

describe('rating frequency store', () => {
  it('shows when never shown before', () => {
    expect(shouldShowRating(T0, mkStore())).toBe(true);
  });
  it('hides within the 7-day window and shows again after it', () => {
    const s = mkStore();
    markRatingShown(T0, s);
    expect(shouldShowRating(T0 + 3 * DAY, s)).toBe(false);
    expect(shouldShowRating(T0 + RATING_INTERVAL_MS - 1, s)).toBe(false);
    expect(shouldShowRating(T0 + RATING_INTERVAL_MS, s)).toBe(true);
  });
  it('keeps the stars answer across a re-show mark', () => {
    const s = mkStore();
    markRatingShown(T0, s);
    saveRatingAnswer(5, T0 + 1000, s);
    markRatingShown(T0 + RATING_INTERVAL_MS, s);
    expect(readRating(s)?.stars).toBe(5);
  });
  it('treats a corrupted record as never shown', () => {
    const s = mkStore();
    s.setItem('matbakhy:rating:v1', '{oops');
    expect(shouldShowRating(T0, s)).toBe(true);
    s.setItem('matbakhy:rating:v1', '{"shownAt":"not-a-number"}');
    expect(shouldShowRating(T0, s)).toBe(true);
  });
});

import { readDishRatings, saveDishRating } from '../../src/ui/components/rating/ratingStore';
describe('per-dish stars', () => {
  const mk = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } }; };
  it('keeps one answer per dish, the newest, capped at 60, ignores bad values', () => {
    const s = mk();
    saveDishRating('a', 2, s); saveDishRating('a', 5, s); saveDishRating('b', 0, s); saveDishRating('c', 3.5, s);
    expect(readDishRatings(s)).toEqual({ a: 5 });
    for (let i = 0; i < 70; i++) saveDishRating(`d${i}`, 4, s);
    expect(Object.keys(readDishRatings(s)).length).toBe(60);
  });
});
