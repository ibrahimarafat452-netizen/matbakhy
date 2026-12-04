import { describe, expect, it } from 'vitest';
import { swapEnd } from '../../src/ui/pages/swapOutcome';
import { S } from '../../src/ui/strings/ar';

describe('«غيّرهم» past the last page', () => {
  it('NO_RECIPES, and UNAVAILABLE once the library is dry, mean the dishes ran out', () => { expect(swapEnd('NO_RECIPES')).toEqual({ kind: 'exhausted' }); expect(swapEnd('UNAVAILABLE')).toEqual({ kind: 'exhausted' }); });
  it('quota, burst, IP, global and challenge stops are limits, never «خلصت اختياراتك»', () => {
    expect(swapEnd('RATE_DEVICE')).toEqual({ kind: 'toast', text: S.toast.quotaDone });
    expect(swapEnd('RATE_BURST')).toEqual({ kind: 'toast', text: 'استنى دقيقة وجرّب تاني' });
    expect(swapEnd('CHALLENGE')).toEqual({ kind: 'toast', text: S.toast.challenge });
    for (const e of ['RATE_IP', 'RATE_GLOBAL', 'NETWORK']) {
      const r = swapEnd(e);
      expect(r.kind, e).toBe('toast');
    }
  });
  it('an aborted request does nothing', () => { expect(swapEnd('ABORTED')).toEqual({ kind: 'ignore' }); });
});
