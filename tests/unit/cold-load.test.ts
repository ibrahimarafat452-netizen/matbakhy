import { describe, expect, it } from 'vitest';
import { isColdLoad } from '../../src/ui/lib/coldLoad';

describe('a cold /stove or /results load never blames a choice the cook did not make', () => {
  it('is a cold load when nothing is picked and there are no dishes', () => {
    expect(isColdLoad(0, 0)).toBe(true);
  });
  it('is not a cold load when the cook picked something and the search found nothing', () => {
    expect(isColdLoad(2, 0)).toBe(false);
  });
  it('is not a cold load while dishes are on screen', () => {
    expect(isColdLoad(0, 3)).toBe(false);
    expect(isColdLoad(3, 3)).toBe(false);
  });
});
