import { describe, expect, it } from 'vitest';
import { haveFor, hiddenFor, missingList } from '../../functions/_lib/library';
import { PICKLE_BASES, SAUCE_BASES } from '../../src/contract/derivations';
import { readFileSync } from 'node:fs';
import type { LibraryIndexEntry } from '../../src/contract/library';

/** Ibrahim 2026-12-11 (via main): a sauce counts as available when its base ingredients are. A dish that carries «بشاميل»
 *  must not be blocked because the cook has milk and flour instead of a carton of sauce. */
const dish = (coreIds: string[], defIds: string[] = []): LibraryIndexEntry =>
  ({ id: 'probe', name: 'طبق', coreIds, ...(defIds.length ? { defIds } : {}), reviewed: true, hasContent: true } as LibraryIndexEntry);

describe('a home-made sauce is here when its bases are', () => {
  it('bechamel is present with milk and flour, and missing without the flour', () => {
    const e = dish(['pasta', 'custom:bechamel']);
    expect(haveFor(e, new Set(['milk', 'flour'])).has('custom:bechamel')).toBe(true);
    expect(haveFor(e, new Set(['milk'])).has('custom:bechamel')).toBe(false);
    expect(missingList(e, new Set(['milk'])).map((m) => m.id)).toContain('custom:bechamel');
  });

  it('a dish blocked on a sauce stops being blocked once the bases are in the fridge', () => {
    const e = dish(['pasta', 'custom:bechamel'], ['custom:bechamel']);
    expect(hiddenFor(e, new Set(['pasta']))).toBe(true);
    expect(hiddenFor(e, new Set(['pasta', 'milk', 'flour']))).toBe(false);
  });

  it('جزر مخلل is a pickle, not a sauce: derived from carrot + vinegar, and in no sauce map', () => {
    // Ibrahim 2026-12-11 (via main): having carrots and vinegar opens it, but nothing may present it as a sauce.
    expect(SAUCE_BASES['custom:pickled_carrot']).toBeUndefined();
    expect(PICKLE_BASES['custom:pickled_carrot']).toEqual(['carrot', 'vinegar']);
    const e = dish(['chicken', 'bread', 'custom:pickled_carrot'], ['chicken', 'bread']);
    expect(haveFor(e, new Set(['chicken', 'bread', 'carrot', 'vinegar'])).has('custom:pickled_carrot')).toBe(true);
    expect(haveFor(e, new Set(['chicken', 'bread', 'carrot'])).has('custom:pickled_carrot')).toBe(false);
    // بان مي دجاج (wd-049) still opens on chicken + bread + carrot
    const index = JSON.parse(readFileSync('public/library/index.json', 'utf8')) as LibraryIndexEntry[];
    const wd049 = index.find((x) => x.id === 'wd-049')!;
    expect(hiddenFor(wd049, new Set(['chicken', 'bread', 'carrot']))).toBe(false);
  });

  it('pesto needs all three of its bases, and a bought sauce is never derived', () => {
    const pesto = dish(['pasta', 'custom:pesto'], ['custom:pesto']);
    expect(haveFor(pesto, new Set(['basil', 'walnuts'])).has('custom:pesto')).toBe(false);
    expect(haveFor(pesto, new Set(['basil', 'walnuts', 'garlic'])).has('custom:pesto')).toBe(true);
    const bought = dish(['pasta', 'custom:gochujang'], ['custom:gochujang']);
    expect(haveFor(bought, new Set(['pasta', 'chili', 'sugar'])).has('custom:gochujang')).toBe(false);
  });
});
