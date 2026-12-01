import { useCallback } from 'react';
import { toSaved, useStore } from '../app/store';
import type { Recipe } from '../contract';
import { S } from '../strings/ar';

export function useFavorites() {
  const { favorites, set, pushToast, dev } = useStore();
  const isFav = useCallback((id: string) => favorites.some((f) => f.id === id), [favorites]);
  const toggle = useCallback((r: Recipe) => {
    const was = favorites.some((f) => f.id === r.id);
    if (was) {
      const removed = favorites.find((f) => f.id === r.id)!;
      set((s) => ({ favorites: s.favorites.filter((f) => f.id !== r.id) }));
      pushToast(S.favorites.removed, S.common.undo, () => set((s) => ({ favorites: s.favorites.some((f) => f.id === r.id) ? s.favorites : [removed, ...s.favorites] })));
    } else { set((s) => ({ favorites: [toSaved(r), ...s.favorites] })); pushToast(S.toast.favAdded); }
    if ('vibrate' in navigator) navigator.vibrate(10);
  }, [favorites, set, pushToast]);
  return { favorites, isFav, toggle, state: dev.favorites };
}
