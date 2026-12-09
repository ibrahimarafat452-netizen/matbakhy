import { cachedRecipe, historyStore } from '../../services/storage';
import { readDishRatingTimes } from '../components/rating/ratingStore';
import type { Signal } from './rotation';

/**
 * What the cook already cooked or rated, for the 4-day exclusion (Ibrahim via main 2026-12-08): both live on the device,
 * nothing is written to the server. The history keeps a date; a dish rating now keeps one too.
 */
export function cookedSignals(): { cooked: Signal[]; rated: Signal[] } {
  const cooked = historyStore
    .load()
    .map((h) => ({ name: (h.recipe?.name ?? '').trim(), at: h.at }))
    .filter((s) => s.name && typeof s.at === 'number');
  const rated: Signal[] = [];
  for (const [id, at] of Object.entries(readDishRatingTimes())) {
    const name = (cachedRecipe(id)?.name ?? '').trim();
    if (name) rated.push({ name, at });
  }
  return { cooked, rated };
}
