import { useCallback } from 'react';
import { useStore } from '../app/store';
import type { Recipe } from '../contract';
import { toSaved } from '../app/store';

export function useHistory() {
  const { history, set, dev } = useStore();
  const record = useCallback((r: Recipe) => set((s) => ({ history: [{ recipe: toSaved(r), at: Date.now() }, ...s.history.filter((h) => h.recipe.id !== r.id)].slice(0, 50) })), [set]);
  const remove = useCallback((id: string) => set((s) => ({ history: s.history.filter((h) => h.recipe.id !== id) })), [set]);
  const clear = useCallback(() => set({ history: [] }), [set]);
  return { history, record, remove, clear, state: dev.history };
}
