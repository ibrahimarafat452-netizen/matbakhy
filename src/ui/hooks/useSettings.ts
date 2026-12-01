import { useStore, type DevScreen, type ViewState } from '../app/store';
import { init } from '../app/reset';
import { clearAllData } from '@/services/storage';
export function useSettings() {
  const st = useStore();
  const { set } = st;
  return {
    pantry: st.pantry, usual: st.usual, dev: st.dev,
    addPantry: (n: string) => { const v = n.trim(); if (v && !st.pantry.includes(v)) set({ pantry: [...st.pantry, v] }); },
    removePantry: (n: string) => set({ pantry: st.pantry.filter((p) => p !== n) }),
    toggleUsual: (id: string) => set({ usual: st.usual.includes(id) ? st.usual.filter((u) => u !== id) : [...st.usual, id] }),
    setDev: (k: DevScreen, v: ViewState) => set({ dev: { ...st.dev, [k]: v } }),
    clearAll: () => { clearAllData(); set({ ...init(), quota: st.quota }); },
  };
}
