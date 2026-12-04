import { describe, expect, it } from 'vitest';
import { STAR_CHOICES, isHappy } from '@/ui/components/rating/RatingScreen';
import { S } from '@/ui/strings/ar';
import { readDishRatings, saveDishRating } from '@/ui/components/rating/ratingStore';

const mk = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } }; };

describe('three-star rating (owner via main 2026-12-04)', () => {
  it('offers exactly three stars, and 3 is the happy path while 1 and 2 ask for a note', () => {
    expect([...STAR_CHOICES]).toEqual([1, 2, 3]);
    expect(isHappy(3)).toBe(true);
    expect(isHappy(2)).toBe(false);
    expect(isHappy(1)).toBe(false);
  });
  it('the copy talks about three stars, not five', () => {
    expect(S.rating.star(3)).toContain('3');
    expect(S.rating.star(3)).not.toContain('5');
  });
  it('answers recorded before the change are still readable', () => {
    const s = mk();
    saveDishRating('old', 5, s); // a 1-5 answer from the old screen
    saveDishRating('new', 3, s);
    expect(readDishRatings(s)).toEqual({ old: 5, new: 3 });
  });
});
