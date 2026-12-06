import { describe, expect, it } from 'vitest';
import { swapState } from '@/ui/pages/swapRow';
import { MAX_EXCLUDED } from '@/ui/hooks/useRecipes';

// Owner ruling 2026-12-04 (via main): «خلصت اختياراتك» must never show while Sundus can still make a dish.
describe('the stove swap row', () => {
  it('pages the library while it still has dishes', () => {
    expect(swapState({ libraryDry: false, exhausted: false, quotaLeft: true })).toEqual({ line: null, offer: 'swap' });
  });
  it('the server saying the library is dry turns the press into a Sundus generation, with no line above it', () => {
    expect(swapState({ libraryDry: true, exhausted: false, quotaLeft: true })).toEqual({ line: null, offer: 'sundus' });
  });
  it('a press that came back with nothing usable does the same, so no end line shows', () => {
    expect(swapState({ libraryDry: false, exhausted: true, quotaLeft: true })).toEqual({ line: null, offer: 'sundus' });
  });
  it('with the library dry and no generations left it is the one end line and a faded arrow', () => {
    // main 2026-12-06: the allowance message is gone; «مفيش غير دول» is the only sentence the swap area says
    expect(swapState({ libraryDry: true, exhausted: false, quotaLeft: false })).toEqual({ line: 'libraryEmpty', offer: 'disabled' });
    expect(swapState({ libraryDry: false, exhausted: true, quotaLeft: false })).toEqual({ line: 'libraryEmpty', offer: 'disabled' });
  });
  it('a dry library with the allowance still there is a silent Sundus round: no line, no separate offer', () => {
    expect(swapState({ libraryDry: true, exhausted: false, quotaLeft: true })).toEqual({ line: null, offer: 'sundus' });
  });
  it('a short library keeps the quiet «غيّرهم» first; Sundus only after a press that came back empty', () => {
    // owner voice 2026-12-04 4:29: no Sundus button next to the first results, however few dishes there are
    expect(swapState({ libraryDry: false, exhausted: false, quotaLeft: true })).toEqual({ line: null, offer: 'swap' });
    expect(swapState({ libraryDry: false, exhausted: true, quotaLeft: true })).toEqual({ line: null, offer: 'sundus' });
  });
  it('says one sentence at most, and only when nothing is left', () => {
    for (const libraryDry of [true, false]) for (const exhausted of [true, false]) for (const quotaLeft of [true, false]) {
      const s = swapState({ libraryDry, exhausted, quotaLeft });
      expect([null, 'libraryEmpty']).toContain(s.line);
      if (s.line) expect(s.offer).toBe('disabled');
    }
  });
});

describe('the exclusion list sent with every request', () => {
  it('is the contract cap, so the server can see every dish already shown', () => {
    expect(MAX_EXCLUDED).toBe(200);
  });
});

import { it as it2, expect as expect2 } from 'vitest';
it2('ended: nothing left anywhere reads «مفيش غير دول» and the button stops', () => {
  expect2(swapState({ libraryDry: true, exhausted: true, quotaLeft: true, ended: true })).toEqual({ line: 'libraryEmpty', offer: 'disabled' });
});
