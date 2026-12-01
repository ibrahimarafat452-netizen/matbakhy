// App state for the new UI. Components never import this directly: they use the hooks in ../hooks.
// Persistence goes through the versioned stores in src/services/storage (keys stay `loqma.*`).
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { MealType, QuotaInfo, Recipe } from '../contract';
import type { HistoryEntry, SavedRecipe } from '../contract/storage';
import { CATALOG } from '../mock/ingredients';
import { TAXONOMY } from '../contract/taxonomy';
import { getQuota } from '@/lib/api/client';
import {
  favoritesStore, historyStore, pantryStore, requestStore, usualStore, defaultRequest,
  type SelectedItem,
} from '@/services/storage';

export interface SelectedIngredient { id: string; nameAr: string; custom?: boolean }
export type ViewState = 'normal' | 'loading' | 'empty' | 'error';
export type DevScreen = 'ingredients' | 'results' | 'detail' | 'favorites' | 'history';
export interface Prefs { light: boolean; quick: boolean; easy: boolean }
export interface Toast { id: number; text: string; actionLabel?: string; onAction?: () => void }
/** Why the last generation failed; Results renders the matching state view. */
export type GenError = 'NETWORK' | 'RATE_DEVICE' | 'RATE_IP' | 'RATE_GLOBAL' | 'RATE_BURST' | 'RATE_PRESSURE' | 'NO_RECIPES' | 'UNAVAILABLE';

interface State {
  selection: SelectedIngredient[]; lastSelection: SelectedIngredient[]; mealType: MealType; servings: number; prefs: Prefs;
  favorites: SavedRecipe[]; history: HistoryEntry[]; pantry: string[]; usual: string[]; quota: QuotaInfo;
  results: Recipe[]; round: number; shownNames: string[]; genError: GenError | null;
  dev: Record<DevScreen, ViewState>; toasts: Toast[]; splashSeen: boolean;
}
export const toSaved = (r: Recipe): SavedRecipe => ({ ...r, savedAt: Date.now() });

// --- storage <-> state mapping -------------------------------------------------------------
const roleOf = (id: string): 'main' | 'secondary' => (TAXONOMY.find((t) => t.id === id)?.role === 'main' ? 'main' : 'secondary');
const toItem = (s: SelectedIngredient): SelectedItem => ({ id: s.id, nameAr: s.nameAr, role: roleOf(s.id), custom: !!s.custom });
const fromItem = (i: SelectedItem): SelectedIngredient => (i.custom ? { id: i.id, nameAr: i.nameAr, custom: true } : { id: i.id, nameAr: i.nameAr });
const pantryToId = (name: string) => TAXONOMY.find((t) => t.nameAr === name)?.id ?? `custom:${name}`;
const pantryToName = (id: string) => (id.startsWith('custom:') ? id.slice(7) : TAXONOMY.find((t) => t.id === id)?.nameAr);
const bySaved = (a: SavedRecipe, b: SavedRecipe) => b.savedAt - a.savedAt;

/** Server quota is authoritative; this placeholder only shows until /api/quota answers. */
const placeholderQuota = (): QuotaInfo => ({ limit: 5, used: 0, remaining: 5, resetAt: 0 });

export const init = (): State => {
  const req = requestStore.load();
  const last = req.selected.map(fromItem);
  return {
    selection: [], lastSelection: last, mealType: req.mealType, servings: req.servings,
    prefs: { light: req.light, quick: req.within30, easy: req.difficulty === 'easy' },
    favorites: Object.values(favoritesStore.load()).sort(bySaved), history: historyStore.load(),
    pantry: pantryStore.load().map(pantryToName).filter((n): n is string => !!n), usual: usualStore.load().map((u) => u.id),
    quota: placeholderQuota(), results: [], round: 0, shownNames: [], genError: null,
    dev: { ingredients: 'normal', results: 'normal', detail: 'normal', favorites: 'normal', history: 'normal' }, toasts: [], splashSeen: false,
  };
};

interface Ctx extends State {
  set: (p: Partial<State> | ((s: State) => Partial<State>)) => void;
  pushToast: (text: string, actionLabel?: string, onAction?: () => void) => void;
  dismissToast: (id: number) => void;
}
const C = createContext<Ctx | null>(null);
export function StoreProvider({ children }: { children: ReactNode }) {
  const [s, setS] = useState<State>(init);
  const tid = useRef(1);
  const set = useCallback((p: Partial<State> | ((x: State) => Partial<State>)) => setS((x) => ({ ...x, ...(typeof p === 'function' ? p(x) : p) })), []);
  const dismissToast = useCallback((id: number) => setS((x) => ({ ...x, toasts: x.toasts.filter((t) => t.id !== id) })), []);
  const pushToast = useCallback((text: string, actionLabel?: string, onAction?: () => void) => {
    const id = tid.current++;
    setS((x) => ({ ...x, toasts: [...x.toasts.slice(-1), { id, text, ...(actionLabel ? { actionLabel } : {}), ...(onAction ? { onAction } : {}) }] }));
    setTimeout(() => dismissToast(id), actionLabel ? 5000 : 2600);
  }, [dismissToast]);

  useEffect(() => { const ctl = new AbortController(); getQuota(ctl.signal).then((quota) => setS((x) => ({ ...x, quota }))).catch(() => { /* keep placeholder; the server still enforces */ }); return () => ctl.abort(); }, []);

  // persist each slice through the versioned stores
  useEffect(() => { favoritesStore.save(Object.fromEntries(s.favorites.map((f) => [f.id, f]))); }, [s.favorites]);
  useEffect(() => { historyStore.save(s.history); }, [s.history]);
  useEffect(() => { pantryStore.save(s.pantry.map(pantryToId)); }, [s.pantry]);
  useEffect(() => { usualStore.save(s.usual.flatMap((id) => { const c = CATALOG.find((x) => x.id === id); return c ? [toItem({ id, nameAr: c.nameAr })] : []; })); }, [s.usual]);
  useEffect(() => {
    requestStore.save({ ...defaultRequest(), selected: s.lastSelection.map(toItem), mealType: s.mealType, servings: s.servings,
      light: s.prefs.light, within30: s.prefs.quick, difficulty: s.prefs.easy ? 'easy' : 'any' });
  }, [s.lastSelection, s.mealType, s.servings, s.prefs]);

  const value = useMemo(() => ({ ...s, set, pushToast, dismissToast }), [s, set, pushToast, dismissToast]);
  return <C.Provider value={value}>{children}</C.Provider>;
}
export function useStore() { const c = useContext(C); if (!c) throw new Error('StoreProvider missing'); return c; }
export { CATALOG };
