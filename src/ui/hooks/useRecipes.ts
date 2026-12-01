import { useCallback, useEffect, useRef } from 'react';
import { ApiError, generateRecipes } from '@/lib/api/client';
import { cacheRecipes, cachedRecipe, type StoredRecipe } from '@/services/storage';
import { useStore, type GenError, type SelectedIngredient } from '../app/store';
import type { GenerateRequest, QuotaInfo, Recipe } from '../contract';
import { S } from '../strings/ar';

export type GenOutcome = { ok: true; recipes: Recipe[] } | { ok: false; error: GenError | 'ABORTED' };
const MAX_EXCLUDED = 20; // contract: excludedRecipeNames max 20

function toError(e: unknown): { error: GenError | 'ABORTED'; quota?: QuotaInfo } {
  if (e instanceof DOMException && e.name === 'AbortError') return { error: 'ABORTED' };
  if (!(e instanceof ApiError)) return { error: 'UNAVAILABLE' };
  const quota = e.quota;
  const q = quota ? { quota } : {};
  if (e.code === 'NETWORK') return { error: 'NETWORK' };
  if (e.code === 'CHALLENGE_REQUIRED') return { error: 'CHALLENGE', ...q };
  if (e.code === 'NO_VALID_RECIPES') return { error: 'NO_RECIPES', ...q };
  if (e.code === 'RATE_LIMITED') {
    // `reason` is a field of the RATE_LIMITED error, not a separate code
    if (e.reason === 'DEVICE_DAILY') return { error: 'RATE_DEVICE', ...q };
    if (e.reason === 'IP_DAILY') return { error: 'RATE_IP', ...q };
    if (e.reason === 'GLOBAL_DAILY') return { error: 'RATE_GLOBAL', ...q };
    return { error: 'RATE_BURST', ...q };
  }
  return { error: 'UNAVAILABLE', ...q };
}
// custom names omit `role`: the engine's default for unknown names is 'main' (contract: role is only honoured for custom names)
const asItem = (s: SelectedIngredient) => (s.custom ? { name: s.nameAr } : { name: s.nameAr, id: s.id });

let inflight: AbortController | null = null;

export function useRecipes() {
  const st = useStore();
  const { set, results, pushToast } = st;
  const ref = useRef(st);
  useEffect(() => { ref.current = st; });

  const run = useCallback(async (count: 1 | 3, exclude: string[]): Promise<GenOutcome & { quota?: QuotaInfo }> => {
    const c = ref.current;
    const body: GenerateRequest = {
      ingredients: c.selection.map(asItem), pantryIngredients: c.pantry.slice(0, 20), mealType: c.mealType, servings: c.servings,
      preferences: { healthy: c.prefs.healthy, quick: c.prefs.quick },
      excludedRecipeNames: exclude.slice(-MAX_EXCLUDED), count,
    };
    inflight?.abort();
    const ctl = new AbortController();
    inflight = ctl;
    try {
      const res = await generateRecipes(body, ctl.signal);
      cacheRecipes(res.recipes as StoredRecipe[]);
      set({ quota: res.quota });
      return { ok: true, recipes: res.recipes, quota: res.quota };
    } catch (e) {
      const f = toError(e);
      if (f.quota) set({ quota: f.quota });
      return { ok: false, error: f.error };
    } finally {
      if (inflight === ctl) inflight = null;
    }
  }, [set]);

  /** New suggestions (3). `fresh` starts a new session; otherwise every name already shown is excluded. */
  const generate = useCallback(async (fresh = true): Promise<GenOutcome> => {
    const c = ref.current;
    if (c.selection.length) set({ lastSelection: c.selection });
    set({ softError: null });
    const out = await run(3, fresh ? [] : c.shownNames);
    if (out.ok) set((s) => ({ results: out.recipes, round: fresh ? 0 : s.round + 1, genError: null, softError: null, shownNames: [...(fresh ? [] : s.shownNames), ...out.recipes.map((r) => r.name)].slice(-MAX_EXCLUDED) }));
    else if (out.error !== 'ABORTED') {
      // a failed "another" keeps the recipes already on screen
      if (!fresh && c.results.length) { const msg = out.error === 'RATE_DEVICE' ? S.toast.quotaDone : out.error === 'CHALLENGE' ? S.toast.challenge : S.toast.genFailed; set({ softError: msg }); pushToast(msg); }
      else set({ genError: out.error });
    }
    return out;
  }, [run, set, pushToast]);
  const another = useCallback(() => generate(false), [generate]);

  /** Replace only card `index` with one new recipe (count 1). The other cards and the old name are excluded. */
  const swap = useCallback(async (index: number): Promise<GenOutcome> => {
    const c = ref.current;
    set({ softError: null });
    const out = await run(1, [...c.shownNames, ...c.results.map((r) => r.name)]);
    if (out.ok && out.recipes[0]) {
      const next = out.recipes[0];
      set((s) => ({ results: s.results.map((r, i) => (i === index ? next : r)), shownNames: [...s.shownNames, next.name].slice(-MAX_EXCLUDED) }));
    } else if (!out.ok && out.error !== 'ABORTED') { const msg = out.error === 'RATE_DEVICE' ? S.toast.quotaDone : out.error === 'CHALLENGE' ? S.toast.challenge : S.toast.swapFailed; set({ softError: msg }); pushToast(msg); }
    return out;
  }, [run, set, pushToast]);

  const cancel = useCallback(() => { inflight?.abort(); }, []);
  const getById = useCallback((id: string): Recipe | undefined => results.find((r) => r.id === id) ?? st.favorites.find((r) => r.id === id) ?? st.history.find((h) => h.recipe.id === id)?.recipe ?? cachedRecipe(id), [results, st.favorites, st.history]);
  return { results, generate, another, swap, cancel, getById, genError: st.genError, softError: st.softError, state: st.dev.results, detailState: st.dev.detail, servings: st.servings, setServings: (n: number) => set({ servings: Math.min(12, Math.max(1, n)) }) };
}
