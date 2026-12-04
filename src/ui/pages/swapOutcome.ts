import { S } from '../strings/ar';
/** What the stove does when «غيّرهم» is tapped past the last page and the server comes back with `error`.
 *  «No valid recipes» (or the AI being unavailable once the library is dry) means the cook has seen everything («خلصت اختياراتك»). A quota, burst or challenge stop is a
 *  limit the cook must be told about, never a claim that the dishes ran out (auditor 2026-12-03). */
export type SwapEnd = { kind: 'exhausted' } | { kind: 'toast'; text: string } | { kind: 'ignore' };
export function swapEnd(error: string): SwapEnd {
  if (error === 'ABORTED') return { kind: 'ignore' };
  // NO_RECIPES: nothing left. UNAVAILABLE / AI_TIMEOUT-type failures at the end of the pool: the library is dry and the
  // AI cannot add a dish, so the cook has seen everything we can offer (without this every tap re-sent a failing request).
  if (error === 'NO_RECIPES' || error === 'UNAVAILABLE') return { kind: 'exhausted' };
  if (error === 'RATE_BURST') return { kind: 'toast', text: S.toast.burst };
  if (error === 'RATE_DEVICE') return { kind: 'toast', text: S.toast.quotaDone };
  if (error === 'CHALLENGE') return { kind: 'toast', text: S.toast.challenge };
  return { kind: 'toast', text: S.toast.swapFailed };
}
