import { describe, expect, it } from 'vitest';
import { groupFor, rankDishes, scoreDish } from '../../functions/_lib/scoring';
import type { LibraryIndexEntry } from '../../src/contract/library';

const e = (id: string, name: string, coreIds: string[]): LibraryIndexEntry => ({ id, name, coreIds, reviewed: true, hasContent: true });
const PANTRY = new Set(['salt', 'oil', 'cumin', 'garlic']);

describe('dish scoring is size-agnostic', () => {
  // 2026-12-11 (Ibrahim via main, final): the defining ids are the hand-written list now, so the fixture carries its own
  const shakshuka: LibraryIndexEntry = { ...e('s', 'شكشوكة', ['eggs', 'tomato', 'onion', 'cumin']), defIds: ['eggs'] };

  it('rewards a pick that covers the dish, and blocks a dish whose defining part is missing', () => {
    const full = scoreDish(shakshuka, new Set([...PANTRY, 'eggs', 'tomato', 'onion']), new Set(['eggs', 'tomato', 'onion']));
    expect(full.blocked).toBe(false);
    expect(full.coverage).toBe(1);
    expect(full.missing).toBe(0);
    const noEggs = scoreDish(shakshuka, new Set([...PANTRY, 'tomato', 'onion']), new Set(['tomato', 'onion']));
    expect(noEggs.blocked).toBe(true); // eggs are the defining ingredient here
    expect(noEggs.score).toBeLessThan(full.score);
  });

  it('does not reward a dish for a huge pick it barely uses', () => {
    const picks = new Set(['eggs', 'tomato', 'onion', 'rice', 'chicken', 'beef', 'lentils', 'potato', 'fish', 'okra']);
    const have = new Set([...PANTRY, ...picks]);
    const thin = scoreDish(e('t', 'طاجن كبير', ['potato', 'zz1', 'zz2', 'zz3', 'zz4']), have, picks);
    expect(thin.coverage).toBeLessThan(0.5);
    expect(groupFor(thin, picks.size, 10)).not.toBe('most');
  });

  it('groups results into most/some/few for any number of picks, and never drops the small ones entirely', () => {
    const library = [
      e('a', 'بيض بالطماطم', ['eggs', 'tomato']),
      e('b', 'عجة', ['eggs', 'onion', 'flour']),
      e('c', 'كشري', ['rice', 'lentils', 'pasta']),
    ];
    const small = rankDishes(library, new Set([...PANTRY, 'eggs', 'tomato']), new Set(['eggs', 'tomato']));
    expect(small.most.map((x) => x.id)).toContain('a');
    expect([...small.most, ...small.some, ...small.few].length).toBe(library.length);
    const big = rankDishes(library, new Set([...PANTRY, 'eggs', 'tomato', 'onion', 'flour', 'rice', 'lentils', 'pasta', 'chicken']), new Set(['eggs', 'tomato', 'onion', 'flour', 'rice', 'lentils', 'pasta', 'chicken']));
    // a big pick still ranks the dishes that use most of it at the top; it never empties the list
    expect(big.most.length + big.some.length).toBeGreaterThanOrEqual(3);
    expect(big.few.length).toBe(0);
    expect(big.most.length).toBeGreaterThan(0); // the top bucket stays alive for a big pick
  });

  it('handles a single pick without inventing a match', () => {
    const only = rankDishes([shakshuka], new Set([...PANTRY, 'eggs']), new Set(['eggs']));
    expect(only.most.length).toBe(0); // most of the dish is not there
    expect(only.few.length + only.some.length).toBe(1); // but it is not silently lost either
  });
});
