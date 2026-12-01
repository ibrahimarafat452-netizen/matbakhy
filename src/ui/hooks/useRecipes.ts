import { useCallback } from 'react';
import { MOCK_RECIPES } from '../mock/recipes';
import { useStore } from '../app/store';
import type { Recipe } from '../contract';

export function useRecipes() {
  const st = useStore();
  const { set, results, rankFor } = st;
  const generate = useCallback((round = 0) => {
    const list = rankFor(round).slice(0, 3);
    set((s) => ({ results: list, round, quota: { ...s.quota, used: s.quota.used + 1, remaining: Math.max(0, s.quota.remaining - 1) } }));
  }, [set, rankFor]);
  const another = useCallback(() => generate(st.round + 1), [generate, st.round]);
  /** Replace only card `index`; returns the new recipe. */
  const swap = useCallback((index: number): Recipe | undefined => {
    const shown = new Set(results.map((r) => r.id));
    const pool = rankFor(st.round).filter((r) => !shown.has(r.id));
    const next = pool[0]; if (!next) return undefined;
    set((s) => ({ results: s.results.map((r, i) => (i === index ? next : r)), quota: { ...s.quota, used: s.quota.used + 1, remaining: Math.max(0, s.quota.remaining - 1) } }));
    return next;
  }, [results, rankFor, st.round, set]);
  const getById = useCallback((id: string): Recipe | undefined => MOCK_RECIPES.find((r) => r.id === id) ?? st.favorites.find((r) => r.id === id) ?? st.history.find((h) => h.recipe.id === id)?.recipe, [st.favorites, st.history]);
  return { results, generate, another, swap, getById, all: MOCK_RECIPES, state: st.dev.results, detailState: st.dev.detail, servings: st.servings, setServings: (n: number) => set({ servings: Math.min(12, Math.max(1, n)) }) };
}
