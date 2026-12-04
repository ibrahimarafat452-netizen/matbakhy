import { Crosshair } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { FAGENY } from '../fageny/fagenyFlag';
import { useStore } from '../../app/store';
import { catalogByName, loadLibrary } from '../play/library';
import { HOME_COPY } from './homeCopy';

const MEALS = ['breakfast', 'lunch', 'dinner', 'snack'] as const;
const pick = <T,>(a: readonly T[]): T => a[Math.floor(Math.random() * a.length)]!;
/** «فاجئني»: picks a random dish from the local library (src/data/dish-library.json) and selects its meal and the main ingredients we have photos for, so the user sees them and taps the CTA. Local only: no request, no quota, never shown as a recipe. */
export function SurpriseButton() {
  const st = useStore();
  const nav = useNavigate();
  const go = async () => {
    if (FAGENY) { nav('/fageny'); return; }
    const { DISHES } = await loadLibrary();
    const d = pick(DISHES.filter((x) => x.mainIngredients.some((n) => catalogByName(n))));
    const found = d.mainIngredients.map((n) => catalogByName(n)).filter((c): c is NonNullable<typeof c> => !!c).slice(0, 4);
    const meal = (MEALS as readonly string[]).includes(d.mealType) ? (d.mealType as (typeof MEALS)[number]) : pick(MEALS);
    st.set({ mealType: meal, selection: found.map((c) => ({ id: c.id, nameAr: c.nameAr })) });
    if ('vibrate' in navigator) navigator.vibrate(10);
  };
  return (
    <button type="button" onClick={() => void go()} className="touch inline-flex h-12 items-center gap-2 rounded-full bg-gradient-to-b from-golden to-golden-600 px-5 text-[15px] font-bold text-[#3b2a06] shadow-[0_4px_14px_rgba(224,158,16,0.35)] active:scale-[0.97]"><Crosshair size={18} aria-hidden />{HOME_COPY.surprise}</button>
  );
}
