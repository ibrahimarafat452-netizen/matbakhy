// Generation state machine: idle -> loading -> success | error, plus per-card swap and "suggest others".
// Owns the last request snapshot, the session-excluded names, and the quota from the last response.
// Results are cached (storage) so detail pages survive reload; a restored session rehydrates on mount.
import { createContext, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { ApiError, generateRecipes } from '@/lib/api/client';
import type { GenerateRequest, QuotaInfo, Recipe } from '@/lib/recipe-engine/schema';
import { cacheRecipes, cachedRecipe, pantryNames, sessionStore, type RequestState } from '@/services/storage';

const EXCLUDED_CAP = 20; // schema cap on excludedRecipeNames

export function toGenerateRequest(req: RequestState, excludedRecipeNames: string[], count: 1 | 3, servings?: number): GenerateRequest {
  return {
    ingredients: req.selected.map((i) => ({ name: i.nameAr, ...(i.custom ? { role: i.role } : {}) })),
    pantryIngredients: pantryNames(), // Settings -> مكونات البيت; the validator treats these as allowed pantry
    mealType: req.mealType,
    servings: servings ?? req.servings,
    preferences: { light: req.light, quick: req.within30, difficulty: req.difficulty },
    excludedRecipeNames: excludedRecipeNames.slice(-EXCLUDED_CAP),
    count,
  };
}

export type GenStatus =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'success'; recipes: Recipe[] }
  | { status: 'error'; error: ApiError };

interface Ctx {
  state: GenStatus;
  swapping: string[];
  swapError: ApiError | null;
  quota: QuotaInfo | null;
  generate: (req: RequestState) => void;
  cancel: () => void;
  retry: () => void;
  swap: (recipeId: string) => void;
  suggestOthers: () => void;
}

const C = createContext<Ctx | null>(null);
export const useGeneration = () => {
  const c = useContext(C);
  if (!c) throw new Error('GenerationProvider missing');
  return c;
};

export function GenerationProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<GenStatus>(() => {
    const s = sessionStore.load();
    const recipes = s.recipeIds.map((id) => cachedRecipe(id)).filter((r): r is Recipe => !!r);
    return recipes.length > 0 && recipes.length === s.recipeIds.length ? { status: 'success', recipes } : { status: 'idle' };
  });
  const [swapping, setSwapping] = useState<string[]>([]);
  const [swapError, setSwapError] = useState<ApiError | null>(null);
  const [quota, setQuota] = useState<QuotaInfo | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const lastReqRef = useRef<RequestState | null>(null);
  const sigRef = useRef<string>(''); // StrictMode / double-effect guard

  const persist = (recipes: Recipe[], suggested: string[], servings: number) => {
    cacheRecipes(recipes);
    sessionStore.save({ recipeIds: recipes.map((r) => r.id), suggestedNames: suggested, servings, at: Date.now() });
  };

  const run = (genReq: GenerateRequest, replaceId?: string) => {
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    return generateRecipes(genReq, ac.signal)
      .then((res) => {
        if (ac.signal.aborted) return;
        setQuota(res.quota);
        const session = sessionStore.load();
        const suggested = [...session.suggestedNames, ...res.recipes.map((r) => r.name)];
        if (replaceId) {
          setState((s) => {
            const next = s.status === 'success' ? s.recipes.map((r) => (r.id === replaceId ? res.recipes[0]! : r)) : res.recipes;
            persist(next, suggested, genReq.servings);
            return { status: 'success', recipes: next };
          });
          setSwapping((s) => s.filter((x) => x !== replaceId));
        } else {
          persist(res.recipes, suggested, genReq.servings);
          setState({ status: 'success', recipes: res.recipes });
        }
      })
      .catch((e: unknown) => {
        if (ac.signal.aborted) return;
        const err = e instanceof ApiError ? e : new ApiError('AI_UNAVAILABLE', '', 0);
        if (replaceId) {
          setSwapping((s) => s.filter((x) => x !== replaceId));
          setSwapError(err); // cards stay put; the page surfaces the error
        } else {
          setState({ status: 'error', error: err });
        }
      });
  };

  const generate = (req: RequestState) => {
    const genReq = toGenerateRequest(req, [], 3);
    const sig = JSON.stringify(genReq);
    if (sigRef.current === sig && state.status !== 'idle' && state.status !== 'error') return;
    sigRef.current = sig;
    lastReqRef.current = req;
    setSwapError(null);
    setState({ status: 'loading' });
    void run(genReq);
  };

  const cancel = () => {
    abortRef.current?.abort();
    sigRef.current = '';
    setState({ status: 'idle' });
  };

  const retry = () => {
    if (lastReqRef.current) {
      sigRef.current = '';
      generate(lastReqRef.current);
    }
  };

  const currentNames = () => (state.status === 'success' ? state.recipes.map((r) => r.name) : []);

  const swap = (recipeId: string) => {
    const req = lastReqRef.current;
    if (!req || state.status !== 'success' || swapping.includes(recipeId)) return;
    const session = sessionStore.load();
    setSwapError(null);
    setSwapping((s) => [...s, recipeId]);
    void run(toGenerateRequest(req, [...session.suggestedNames, ...currentNames()], 1, session.servings), recipeId);
  };

  const suggestOthers = () => {
    const req = lastReqRef.current;
    if (!req || state.status !== 'success') return;
    const session = sessionStore.load();
    const genReq = toGenerateRequest(req, [...session.suggestedNames, ...currentNames()], 3, session.servings);
    sigRef.current = JSON.stringify(genReq);
    setSwapError(null);
    setState({ status: 'loading' });
    void run(genReq);
  };

  const value = useMemo<Ctx>(
    () => ({ state, swapping, swapError, quota, generate, cancel, retry, swap, suggestOthers }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [state, swapping, swapError, quota],
  );
  return <C.Provider value={value}>{children}</C.Provider>;
}
