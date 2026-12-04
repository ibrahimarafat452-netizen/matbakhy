import { describe, expect, it } from 'vitest';
import { dishBand, dishHidden, missingRequired, missingSwapNames } from '../../functions/_lib/library';
import type { LibraryIndexEntry } from '../../src/contract/library';

/** Owner visibility design (Ibrahim, via main 2026-12-04, settled): one row per case from his own matrix.
 *  The blocker is DEFINING only - the protein, the starch base, or anything the dish's own name says - and a
 *  substitute removes an item from blocking and names the swap. Everything else shows in one of three bands. */
const E = (id: string, name: string, coreIds: string[], opts: Partial<LibraryIndexEntry> = {}): LibraryIndexEntry =>
  ({ id, name, coreIds, reviewed: true, hasContent: true, ...opts });
const have = (...ids: string[]) => new Set(ids);
const swap = (forName: string, text: string) => ({ for: forName, text });

describe('visibility bands - owner matrix', () => {
  it('1. defining ingredient missing, no substitute -> hidden', () => {
    const e = E('d1', 'كباب', ['beef', 'rice']);
    expect(dishHidden(e, have('beef'))).toBe(true);
  });
  it('2. defining ingredient missing but has substitute -> band 2, substitute named', () => {
    const e = E('d2', 'رز بلبن', ['rice'], { swaps: [swap('رز', 'مكرونة')] });
    expect(dishHidden(e, have())).toBe(false);
    expect(dishBand(e, have())).toBe(2);
    expect(missingSwapNames(e, have())).toEqual(['رز (مكرونة)']);
  });
  it('3. no defining missing, one non-staple required missing with substitute -> band 2', () => {
    const e = E('d3', 'طاجن', ['beef'], { reqIds: ['beef', 'ghee'], swaps: [swap('سمن', 'زيت أو مارجرين')] });
    expect(dishBand(e, have('beef'))).toBe(2);
    expect(missingSwapNames(e, have('beef'))).toEqual(['سمنة (زيت أو مارجرين)']);
  });
  it('4. three non-staple required missing, all substitutable -> band 3, not hidden', () => {
    const e = E('d4', 'طبق', ['beef'], { reqIds: ['beef', 'ghee', 'butter', 'cream'], swaps: [swap('سمن', 'زيت'), swap('زبدة', 'مارجرين'), swap('قشطة', 'لبن')] });
    expect(dishHidden(e, have('beef'))).toBe(false);
    expect(dishBand(e, have('beef'))).toBe(3);
  });
  it('5. six required missing, all substitutable -> band 3, still visible', () => {
    const ids = ['beef', 'ghee', 'butter', 'cream', 'tomato_paste', 'tahini', 'raisins'];
    const e = E('d5', 'طبق كبير', ids, { swaps: [swap('سمن', 'زيت'), swap('زبدة', 'مارجرين'), swap('قشطة', 'لبن'), swap('صلصة', 'طماطم'), swap('طحينة', 'زبادي'), swap('زبيب', 'تمر')] });
    expect(dishHidden(e, have('beef'))).toBe(false);
    expect(dishBand(e, have('beef'))).toBe(3);
  });
  it('6. only optional items missing -> band 1, no label', () => {
    const e = E('d6', 'كباب', ['beef'], { reqIds: ['beef'] }); // optional ids never enter reqIds
    expect(dishBand(e, have('beef'))).toBe(1);
    expect(missingSwapNames(e, have('beef'))).toEqual([]);
  });
  it('7. only onion and tomato missing, dish name has neither -> band 1, nothing said', () => {
    const e = E('d7', 'كباب مشوي', ['beef', 'onion', 'tomato']);
    expect(missingRequired(e, have('beef'))).toEqual([]);
    expect(dishBand(e, have('beef'))).toBe(1);
  });
  it('8. onion missing, dish is «بصل بالطماطم» -> onion counts, band 2', () => {
    const e = E('d8', 'بصل بالطماطم', ['onion', 'tomato']);
    expect(missingRequired(e, have()).sort()).toEqual(['onion', 'tomato']);
    expect(dishBand(e, have())).toBe(2);
  });
  it('9. only salt and oil missing -> band 1', () => {
    const e = E('d9', 'كباب', ['beef', 'salt', 'oil']);
    expect(dishBand(e, have('beef'))).toBe(1);
  });
  it('10. everything missing -> band 3 (nothing defining among them; a missing protein hides, case 1)', () => {
    const e = E('d10', 'طبق', ['ghee', 'butter', 'cream'], { swaps: [swap('سمن', 'زيت'), swap('زبدة', 'مارجرين'), swap('قشطة', 'لبن')] });
    expect(dishHidden(e, have())).toBe(false);
    expect(dishBand(e, have())).toBe(3);
  });
  it('11. essential present, one required missing without substitute, not defining -> shows, band 2', () => {
    const e = E('d11', 'طاجن', ['beef'], { reqIds: ['beef', 'ghee'] });
    expect(dishHidden(e, have('beef'))).toBe(false);
    expect(dishBand(e, have('beef'))).toBe(2);
  });
  it('12. substitute is itself something he has -> band 1', () => {
    const e = E('d12', 'طاجن', ['beef'], { reqIds: ['beef', 'ghee'], swaps: [swap('سمن', 'زيت')] });
    expect(dishBand(e, have('beef', 'oil'))).toBe(1);
  });
});
