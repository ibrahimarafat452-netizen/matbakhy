// @ts-nocheck -- loqma-ui delivery kept verbatim: it compiles under its own project's tsconfig.
// The unified repo's noUncheckedIndexedAccess flags its known-safe indexed access (fixed-size
// arrays, seeded mocks). Re-baseline and remove when the UI becomes the sole app.
// In-memory app state only (no persistence). Components never import this directly: they use the hooks in src/hooks,
// which are the single swap point for real logic later.
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import type { MealType, QuotaInfo, Recipe } from '../contract';
import type { HistoryEntry, SavedRecipe } from '../contract/storage';
import { CATALOG, PANTRY_DEFAULT, USUAL_DEFAULT } from '../mock/ingredients';
import { MOCK_RECIPES } from '../mock/recipes';
import { SEED_HISTORY } from '../mock/history';

export interface SelectedIngredient { id: string; nameAr: string; custom?: boolean }
export type ViewState = 'normal' | 'loading' | 'empty' | 'error';
export type DevScreen = 'ingredients' | 'results' | 'detail' | 'favorites' | 'history';
export interface Prefs { light: boolean; quick: boolean; easy: boolean }
export interface Toast { id: number; text: string; actionLabel?: string; onAction?: () => void }

interface State {
  selection: SelectedIngredient[]; lastSelection: SelectedIngredient[]; mealType: MealType; servings: number; prefs: Prefs;
  favorites: SavedRecipe[]; history: HistoryEntry[]; pantry: string[]; usual: string[]; quota: QuotaInfo;
  results: Recipe[]; round: number; dev: Record<DevScreen, ViewState>; toasts: Toast[]; splashSeen: boolean;
}
const toSaved = (r: Recipe): SavedRecipe => ({ ...r, savedAt: Date.now() });
function initialQuota(): QuotaInfo { const d = new Date(); d.setHours(24, 0, 0, 0); return { limit: 5, used: 0, remaining: 5, resetAt: Math.floor(d.getTime() / 1000) }; }
export const init = (): State => ({
  selection: [], lastSelection: [], mealType: 'any', servings: 2, prefs: { light: false, quick: false, easy: false },
  favorites: [toSaved(MOCK_RECIPES[2]), toSaved(MOCK_RECIPES[0]), toSaved(MOCK_RECIPES[5])].map((r, i) => ({ ...r, savedAt: Date.now() - i * 1000 })), history: SEED_HISTORY(), pantry: PANTRY_DEFAULT.slice(0, 6).map((p) => p.nameAr), usual: USUAL_DEFAULT,
  quota: initialQuota(), results: [], round: 0, dev: { ingredients: 'normal', results: 'normal', detail: 'normal', favorites: 'normal', history: 'normal' }, toasts: [], splashSeen: false,
});

function rank(sel: SelectedIngredient[], round: number, meal: MealType): Recipe[] {
  const ids = new Set(sel.map((s) => s.id));
  const scored = MOCK_RECIPES.map((r, i) => ({ r, i, s: r.matchedIngredients.filter((m) => ids.has(m)).length * 10 + (meal !== 'any' && r.mealType === meal ? 4 : 0) - i * 0.01 }));
  scored.sort((a, b) => b.s - a.s);
  const list = scored.map((x) => x.r);
  const k = (round * 3) % list.length;
  return [...list.slice(k), ...list.slice(0, k)];
}

interface Ctx extends State {
  set: (p: Partial<State> | ((s: State) => Partial<State>)) => void;
  pushToast: (text: string, actionLabel?: string, onAction?: () => void) => void;
  dismissToast: (id: number) => void;
  rankFor: (round: number) => Recipe[];
}
const C = createContext<Ctx | null>(null);
export function StoreProvider({ children }: { children: ReactNode }) {
  const [s, setS] = useState<State>(init);
  const tid = useRef(1);
  const set = useCallback((p: Partial<State> | ((x: State) => Partial<State>)) => setS((x) => ({ ...x, ...(typeof p === 'function' ? p(x) : p) })), []);
  const dismissToast = useCallback((id: number) => setS((x) => ({ ...x, toasts: x.toasts.filter((t) => t.id !== id) })), []);
  const pushToast = useCallback((text: string, actionLabel?: string, onAction?: () => void) => {
    const id = tid.current++;
    setS((x) => ({ ...x, toasts: [...x.toasts.slice(-1), { id, text, actionLabel, onAction }] }));
    setTimeout(() => dismissToast(id), actionLabel ? 5000 : 2600);
  }, [dismissToast]);
  const rankFor = useCallback((round: number) => rank(s.selection, round, s.mealType), [s.selection, s.mealType]);
  const value = useMemo(() => ({ ...s, set, pushToast, dismissToast, rankFor }), [s, set, pushToast, dismissToast, rankFor]);
  return <C.Provider value={value}>{children}</C.Provider>;
}
export function useStore() { const c = useContext(C); if (!c) throw new Error('StoreProvider missing'); return c; }
export { CATALOG, toSaved };
