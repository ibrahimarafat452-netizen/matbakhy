import { useCallback } from 'react';
import { CATALOG, CATEGORIES } from '../mock/ingredients';
import { useStore, type SelectedIngredient } from '../app/store';
import { S } from '../strings/ar';

/** Ingredient catalog + the current selection. Swap the internals for real logic later; the return shape is the contract for components. */
export function useIngredients() {
  const st = useStore();
  const { selection, set, pushToast } = st;
  const has = useCallback((id: string) => selection.some((x) => x.id === id), [selection]);
  const toggle = useCallback((id: string) => {
    const c = CATALOG.find((x) => x.id === id); if (!c) return;
    set((s) => ({ selection: s.selection.some((x) => x.id === id) ? s.selection.filter((x) => x.id !== id) : [...s.selection, { id, nameAr: c.nameAr }] }));
  }, [set]);
  const remove = useCallback((id: string) => set((s) => ({ selection: s.selection.filter((x) => x.id !== id) })), [set]);
  const clear = useCallback(() => set({ selection: [] }), [set]);
  const addCustom = useCallback((name: string): 'added' | 'duplicate' | 'empty' => {
    const n = name.trim().replace(/\s+/g, ' '); if (!n) return 'empty';
    const dup = selection.some((x) => x.nameAr === n) || CATALOG.some((c) => c.nameAr === n && selection.some((x) => x.id === c.id));
    if (dup) { pushToast(S.ingredients.dup); return 'duplicate'; }
    const cat = CATALOG.find((c) => c.nameAr === n);
    const item: SelectedIngredient = cat ? { id: cat.id, nameAr: cat.nameAr } : { id: `custom:${n}`, nameAr: n, custom: true };
    set((s) => ({ selection: [...s.selection, item] })); pushToast(S.ingredients.added(n)); return 'added';
  }, [selection, set, pushToast]);
  const commit = useCallback(() => set((s) => ({ lastSelection: s.selection.length ? s.selection : s.lastSelection })), [set]);
  const restoreLast = useCallback(() => {
    if (!st.lastSelection.length) { pushToast(S.ingredients.noLast); return; }
    set((s) => ({ selection: s.lastSelection })); pushToast(S.ingredients.restored);
  }, [st.lastSelection, set, pushToast]);
  const addUsual = useCallback(() => {
    if (!st.usual.length) { pushToast(S.ingredients.usualEmpty); return; }
    set((s) => { const add = s.usual.map((id) => CATALOG.find((c) => c.id === id)).filter(Boolean).filter((c) => !s.selection.some((x) => x.id === c!.id)).map((c) => ({ id: c!.id, nameAr: c!.nameAr })); return { selection: [...s.selection, ...add] }; });
    pushToast(S.ingredients.usualAdded);
  }, [st.usual, set, pushToast]);
  return { catalog: CATALOG, categories: CATEGORIES, selection, has, toggle, remove, clear, addCustom, commit, restoreLast, addUsual, state: st.dev.ingredients };
}
