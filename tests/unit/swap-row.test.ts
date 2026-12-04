import { describe, expect, it } from 'vitest';
import { swapState } from '@/ui/pages/swapRow';
import { MAX_EXCLUDED } from '@/ui/hooks/useRecipes';

// Owner ruling 2026-12-04 (via main): «خلصت اختياراتك» must never show while Sundus can still make a dish.
describe('the stove swap row', () => {
  it('pages the library while it still has dishes', () => {
    expect(swapState({ libraryDry: false, exhausted: false, quotaLeft: true })).toEqual({ line: null, offer: 'swap' });
  });
  it('the server saying the library is dry turns the press into a Sundus generation', () => {
    expect(swapState({ libraryDry: true, exhausted: false, quotaLeft: true })).toEqual({ line: 'libraryEmpty', offer: 'sundus' });
  });
  it('a press that came back with nothing usable does the same, so no end line shows', () => {
    expect(swapState({ libraryDry: false, exhausted: true, quotaLeft: true })).toEqual({ line: 'libraryEmpty', offer: 'sundus' });
  });
  it('with no generations left it is the allowance line and a disabled button', () => {
    expect(swapState({ libraryDry: true, exhausted: false, quotaLeft: false })).toEqual({ line: 'allowanceGone', offer: 'disabled' });
    expect(swapState({ libraryDry: false, exhausted: true, quotaLeft: false })).toEqual({ line: 'allowanceGone', offer: 'disabled' });
  });
  it('a handful of library dishes shows the Sundus offer at once, without a press first', () => {
    expect(swapState({ libraryDry: false, exhausted: false, quotaLeft: true, few: true })).toEqual({ line: null, offer: 'sundus' });
    expect(swapState({ libraryDry: false, exhausted: false, quotaLeft: false, few: true })).toEqual({ line: 'allowanceGone', offer: 'disabled' });
  });
  it('a full page keeps the quieter library flip', () => {
    expect(swapState({ libraryDry: false, exhausted: false, quotaLeft: true, few: false })).toEqual({ line: null, offer: 'swap' });
  });
  it('never asks for the old end line', () => {
    for (const libraryDry of [true, false]) for (const exhausted of [true, false]) for (const quotaLeft of [true, false]) {
      expect(['libraryEmpty', 'allowanceGone', null]).toContain(swapState({ libraryDry, exhausted, quotaLeft }).line);
    }
  });
});

describe('the exclusion list sent with every request', () => {
  it('is the contract cap, so the server can see every dish already shown', () => {
    expect(MAX_EXCLUDED).toBe(200);
  });
});
