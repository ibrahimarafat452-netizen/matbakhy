// App state for the new UI. Components never import this directly: they use the hooks in ../hooks.
// Persistence goes through the versioned stores in src/services/storage (keys stay `loqma.*`).
import { fridgeKey, refreshRecentSnapshot } from '../hooks/recentDishes';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { splashSeen } from '../lib/splashFlag';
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
/** complete = «سفرة»: the dish sheet's spread panel state, device only. The hearty preference itself is always sent
 *  to the server (useRecipes: hearty true under UX2), so this flag never decides what the library returns. */
export interface Prefs { healthy: boolean; quick: boolean; economy?: boolean; complete?: boolean }
export interface Toast { id: number; text: string; actionLabel?: string; onAction?: () => void }
/** Why the last generation failed; Results renders the matching state view. */
export type GenError = 'NETWORK' | 'RATE_DEVICE' | 'RATE_IP' | 'RATE_GLOBAL' | 'RATE_BURST' | 'NO_RECIPES' | 'CHALLENGE' | 'UNAVAILABLE' | 'BUSY';

interface State {
  selection: SelectedIngredient[]; lastSelection: SelectedIngredient[]; mealType: MealType; servings: number; prefs: Prefs;
  favorites: SavedRecipe[]; history: HistoryEntry[]; pantry: string[]; usual: string[]; quota: QuotaInfo;
  results: Recipe[]; /** how many of `results` came from the generation itself; the rest were appended by «غيّرهم» pages (0 = all) */ resultsHead: number; /** preferences the server widened away from for this page (R4) */ prefsDropped: string[]; round: number; shownNames: string[]; genError: GenError | null; softError: string | null;
  /** server metadata.model of the last generation ('library' / 'library-closest' when the library served); null for AI serves */
  resultsModel: string | null;
  /** the server said the library has no unseen dish left for this selection, so the next «غيّرهم» is an AI round (main 2026-12-04) */
  libraryDry: boolean; /** the human check could not run and the library answered instead (main 2026-12-04): the stove says where the dishes came from */ challengeFallback: boolean; /** the dish name she typed is not in the library: the stove names it instead of pretending (main 2026-12-04) */ dishMissed: string | null; /** dishes added by an AI round, tagged «جديدة من سندس» on the stove */ aiNames: string[];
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

/** QA 3 (2026-12-04): a reload on /stove or /results used to lose the fridge picks. They ride sessionStorage now -
    the same tab gets them back after a reload; a genuinely new session starts with a fresh fridge. */
const SELECTION_KEY = 'loqma.selection';
const readSessionSelection = (): SelectedIngredient[] => {
  try {
    const j = JSON.parse(sessionStorage.getItem(SELECTION_KEY) ?? '[]') as unknown;
    return Array.isArray(j)
      ? j.filter((x): x is SelectedIngredient => !!x && typeof x === 'object' && typeof (x as SelectedIngredient).id === 'string' && typeof (x as SelectedIngredient).nameAr === 'string')
      : [];
  } catch { return []; }
};

/** Reviewer 10 (2026-12-05): a reload on /stove or /results lost the served dishes and dropped the cook back to an
 *  empty stove. The last answer rides sessionStorage beside the picks, so the same tab comes back to the same three
 *  dishes; a genuinely new session still starts clean. Only what the screens read is kept. */
const RESULTS_KEY = 'loqma.results';
type SavedResults = Pick<State, 'results' | 'resultsHead' | 'prefsDropped' | 'aiNames' | 'libraryDry' | 'shownNames'>;
const EMPTY_RESULTS: SavedResults = { results: [], resultsHead: 0, prefsDropped: [], aiNames: [], libraryDry: false, shownNames: [] };
const readSessionResults = (): SavedResults => {
  try {
    const j = JSON.parse(sessionStorage.getItem(RESULTS_KEY) ?? 'null') as Partial<SavedResults> | null;
    if (!j || !Array.isArray(j.results)) return EMPTY_RESULTS;
    const results = j.results.filter((r): r is Recipe => !!r && typeof r === 'object' && typeof (r as Recipe).name === 'string' && Array.isArray((r as Recipe).steps));
    if (!results.length) return EMPTY_RESULTS;
    const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
    return {
      results,
      resultsHead: typeof j.resultsHead === 'number' && j.resultsHead > 0 ? j.resultsHead : results.length,
      prefsDropped: strings(j.prefsDropped), aiNames: strings(j.aiNames), shownNames: strings(j.shownNames),
      libraryDry: j.libraryDry === true,
    };
  } catch { return EMPTY_RESULTS; }
};

export const init = (): State => {
  const req = requestStore.load();
  const last = req.selected.map(fromItem);
  return {
    selection: readSessionSelection(), lastSelection: last, mealType: req.mealType, servings: req.servings,
    prefs: { healthy: req.healthy, quick: req.quick, economy: req.economy },
    favorites: Object.values(favoritesStore.load()).sort(bySaved), history: historyStore.load(),
    pantry: pantryStore.load().map(pantryToName).filter((n): n is string => !!n), usual: usualStore.load().map((u) => u.id),
    quota: placeholderQuota(), ...readSessionResults(), resultsModel: null, challengeFallback: false, dishMissed: null, round: 0, genError: null, softError: null,
    dev: { ingredients: 'normal', results: 'normal', detail: 'normal', favorites: 'normal', history: 'normal' }, toasts: [], splashSeen: splashSeen(),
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
    setS((x) => ({ ...x, toasts: [...x.toasts.filter((t) => t.text !== text).slice(-1), { id, text, ...(actionLabel ? { actionLabel } : {}), ...(onAction ? { onAction } : {}) }] }));
    setTimeout(() => dismissToast(id), actionLabel ? 5000 : 2600);
  }, [dismissToast]);

  useEffect(() => { const ctl = new AbortController(); getQuota(ctl.signal).then((quota) => setS((x) => ({ ...x, quota }))).catch(() => { /* keep placeholder; the server still enforces */ }); return () => ctl.abort(); }, []);

  // QA 3 (2026-12-05): the counter resets at midnight Cairo (the server's dayKey/resetAt are Africa/Cairo). A tab left
  // open across midnight kept the spent quota in the store and kept telling the cook to come back tomorrow. Re-ask the
  // server when its own resetAt passes; the fresh answer re-arms this for the next midnight.
  useEffect(() => {
    if (!s.quota.resetAt) return;
    const ms = Math.max(0, s.quota.resetAt * 1000 - Date.now() + 1500);
    const t = setTimeout(() => { getQuota().then((quota) => setS((x) => ({ ...x, quota }))).catch(() => { /* the server still enforces */ }); }, ms);
    return () => clearTimeout(t);
  }, [s.quota.resetAt]);

  // persist each slice through the versioned stores
  useEffect(() => { favoritesStore.save(Object.fromEntries(s.favorites.map((f) => [f.id, f]))); }, [s.favorites]);
  useEffect(() => { historyStore.save(s.history); }, [s.history]);
  useEffect(() => { pantryStore.save(s.pantry.map(pantryToId)); }, [s.pantry]);
  useEffect(() => { usualStore.save(s.usual.flatMap((id) => { const c = CATALOG.find((x) => x.id === id); return c ? [toItem({ id, nameAr: c.nameAr })] : []; })); }, [s.usual]);
  useEffect(() => {
    requestStore.save({ ...defaultRequest(), selected: s.lastSelection.map(toItem), mealType: s.mealType, servings: s.servings,
      healthy: s.prefs.healthy, quick: s.prefs.quick, economy: !!s.prefs.economy });
  }, [s.lastSelection, s.mealType, s.servings, s.prefs]);
  useEffect(() => { try { sessionStorage.setItem(SELECTION_KEY, JSON.stringify(s.selection)); } catch { /* private mode: memory only */ } }, [s.selection]);
  // main 2026-12-08: the recent list the request carries is frozen for as long as this fridge is (see recentDishes.ts)
  const recentKey = fridgeKey(s.selection, s.mealType);
  useEffect(() => { refreshRecentSnapshot(recentKey); }, [recentKey]); // no-op unless the fridge actually changed
  useEffect(() => {
    try {
      const kept: SavedResults = { results: s.results, resultsHead: s.resultsHead, prefsDropped: s.prefsDropped, aiNames: s.aiNames, libraryDry: s.libraryDry, shownNames: s.shownNames };
      sessionStorage.setItem(RESULTS_KEY, JSON.stringify(kept));
    } catch { /* private mode or full storage: memory only */ }
  }, [s.results, s.resultsHead, s.prefsDropped, s.aiNames, s.libraryDry, s.shownNames]);

  const value = useMemo(() => ({ ...s, set, pushToast, dismissToast }), [s, set, pushToast, dismissToast]);
  return <C.Provider value={value}>{children}</C.Provider>;
}
export function useStore() { const c = useContext(C); if (!c) throw new Error('StoreProvider missing'); return c; }
export { CATALOG };
