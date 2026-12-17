import { describe, expect, it } from 'vitest';
import { dishesShownPayload } from '../../src/lib/ev';

// Ibrahim via main 2026-12-17: one count for every page of dishes that reached the screen, named by the source that served it.
describe('dishes_shown payload', () => {
  it('names the phone library and the server', () => {
    expect(dishesShownPayload(3, 'library-phone', 4)).toEqual({ n: 3, from: 'library', ing: 4 });
    // the server's own library answer is still the server: only library-phone means the phone served it
    expect(dishesShownPayload(3, 'library-closest', 0)).toEqual({ n: 3, from: 'server', ing: 0 });
    expect(dishesShownPayload(3, 'groq-gpt-oss-120b', 4)).toEqual({ n: 3, from: 'server', ing: 4 });
    expect(dishesShownPayload(1, null, 2)).toEqual({ n: 1, from: 'server', ing: 2 });
  });
  it('rounds and clamps, so a beacon never carries a fraction or a wild number', () => {
    expect(dishesShownPayload(2.6, 'library-phone', 99)).toEqual({ n: 3, from: 'library', ing: 50 });
    expect(dishesShownPayload(-1, 'anything', -1)).toEqual({ n: 0, from: 'server', ing: 0 });
  });
});
