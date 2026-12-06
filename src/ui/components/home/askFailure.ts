import { ApiError } from '@/lib/api/client';

/**
 * What the search box says when a request fails, as one decision the tests can read.
 * Ibrahim 2026-12-07 (via main): a failed human check is not «سندس مقدرتش تجهّزها» - the screen must say the check is what
 * stopped it, offer one retry button, and never mix that with the daily-quota line (a different fact with its own words).
 */
export type AskFailure = 'challenge' | 'quota' | 'burst' | 'fail';

export function askFailure(e: unknown): AskFailure {
  if (e instanceof ApiError) {
    if (e.code === 'CHALLENGE_REQUIRED') return 'challenge';
    if (e.code === 'RATE_LIMITED') return e.reason === 'BURST' ? 'burst' : 'quota';
  }
  return 'fail';
}
