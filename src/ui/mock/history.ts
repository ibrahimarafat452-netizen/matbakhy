// @ts-nocheck -- loqma-ui delivery kept verbatim: it compiles under its own project's tsconfig.
// The unified repo's noUncheckedIndexedAccess flags its known-safe indexed access (fixed-size
// arrays, seeded mocks). Re-baseline and remove when the UI becomes the sole app.
import type { HistoryEntry } from '../contract/storage';
import { MOCK_RECIPES } from './recipes';
const H = 3600_000;
export const SEED_HISTORY = (): HistoryEntry[] => {
  const now = Date.now();
  const at = [now - 2 * H, now - 5 * H, now - 26 * H, now - 30 * H, now - 80 * H, now - 200 * H];
  return [3, 0, 1, 6, 4, 7].map((idx, i) => ({ recipe: { ...MOCK_RECIPES[idx], savedAt: at[i] }, at: at[i] }));
};
