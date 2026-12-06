import { describe, expect, it } from 'vitest';
import { ApiError } from '@/lib/api/client';
import { askFailure } from '@/ui/components/home/askFailure';
import { HOME_COPY } from '@/ui/components/home/homeCopy';

/**
 * Ibrahim 2026-12-07 (via main): three different facts, three different sentences. A failed human check says the check is
 * what stopped it and offers one retry; the daily allowance keeps its own line; nothing borrows «سندس مقدرتش تجهّزها».
 */
describe('what the search box says when a request fails', () => {
  it('a failed human check is the check, not Sundus being unable to cook', () => {
    expect(askFailure(new ApiError('CHALLENGE_REQUIRED', 'x', 403))).toBe('challenge');
    expect(HOME_COPY.dish.challenge).toBe('محتاجين نتأكد إنك مش روبوت. دوس حاول تاني');
    expect(HOME_COPY.dish.challengeRetry).toBe('حاول تاني');
    expect(HOME_COPY.dish.challengeWait).toBe('بنتأكد إنك مش روبوت...');
    expect(HOME_COPY.dish.challenge).not.toBe(HOME_COPY.dish.fail);
  });

  it('the daily allowance keeps its own line, and the burst keeps its own', () => {
    expect(askFailure(new ApiError('RATE_LIMITED', 'x', 429, 'r', undefined, undefined, 'DEVICE_DAILY'))).toBe('quota');
    expect(askFailure(new ApiError('RATE_LIMITED', 'x', 429, 'r', undefined, undefined, 'GLOBAL_DAILY'))).toBe('quota');
    expect(askFailure(new ApiError('RATE_LIMITED', 'x', 429, 'r', undefined, undefined, 'BURST'))).toBe('burst');
    // the quota sentence and the challenge sentence are two different things and must never collapse into one
    expect(HOME_COPY.dish.quotaInline).not.toBe(HOME_COPY.dish.challenge);
  });

  it('anything else is the generic failure', () => {
    expect(askFailure(new ApiError('AI_UNAVAILABLE', 'x', 503))).toBe('fail');
    expect(askFailure(new ApiError('NO_VALID_RECIPES', 'x', 422))).toBe('fail');
    expect(askFailure(new Error('boom'))).toBe('fail');
    expect(askFailure(undefined)).toBe('fail');
  });
});
