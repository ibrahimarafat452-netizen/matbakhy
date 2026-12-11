import { Check, Leaf, Map as MapIcon, Minus, Plus, Timer, UtensilsCrossed } from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';
import { useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom'
import type { MealType } from '../contract';
import { DailyTipCard } from '../components/dailyTip/DailyTipCard';
import { SoulLayer } from '../components/home/SoulLayer';
import { StepCard } from '../components/home/StepCard';
import { Hero } from '../components/home/Hero';
import { HomeScene } from '../components/home/HomeScene';
import { OPENING_SCENE } from '../components/home/sceneFlag';
import { HOME_COPY } from '../components/home/homeCopy';
import { QuickIngredients } from '../components/home/QuickIngredients';
import { DishSearch } from '../components/home/DishSearch';
import { DISH_SEARCH } from '@/lib/library/dishSearchFlag';
import { SurpriseButton } from '../components/home/SurpriseButton';
import { MascotCue } from '../components/mascot/MascotCue';
import { ServingDots } from '../components/home/ServingDots';
import { IconButton } from '../components/ui/Button';
import { Photo } from '../components/ui/Photo';
import { ToggleChip } from '../components/ui/Chip';
import { RollingNumber } from '../components/ui/RollingNumber';
import { useIngredients } from '../hooks/useIngredients';
import { useQuota } from '../hooks/useQuota';
import { switchMeal, useStore } from '../app/store';
import { MEAL_PHOTOS } from '../mock/images';
import { S } from '../strings/ar';
import { U } from '../components/ux2/copy';
import { UX2 } from '../components/world/worldFlag';
import { MAP_ENTRY_OPEN } from '../components/ux2/foodmap/mapData';

const MEALS: MealType[] = ['breakfast', 'lunch', 'dinner', 'snack', 'any'];

export default function Home() {
  const reduce = useReducedMotion();
  const loc = useLocation();
  // after picking ingredients (تمام), land on the servings section instead of the top
  useEffect(() => {
    if (!(loc.state as { homeTo?: string } | null)?.homeTo) return;
    document.getElementById('serv-h')?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    window.history.replaceState({}, ''); // consume: a later re-render or back/forward must not scroll again
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const nav = useNavigate();
  const ing = useIngredients();
  const st = useStore();
  const quota = useQuota();
  const n = ing.selection.length;
  const enabled = n > 0;
  const bump = (d: number) => { st.set({ servings: Math.min(12, Math.max(1, st.servings + d)) }); if ('vibrate' in navigator) navigator.vibrate(10); };
  const setP = (k: 'healthy' | 'quick' | 'complete') => st.set({ prefs: { ...st.prefs, [k]: !st.prefs[k] } });
  const go = () => { ing.commit(); nav('/loading'); };
  return (
    <div className="pb-[calc(174px+max(16px,env(safe-area-inset-bottom)))]">
      {OPENING_SCENE ? <HomeScene /> : <Hero />}
      <div className="px-6 pt-[182px]">
        {UX2 && MAP_ENTRY_OPEN && (
          <Link to="/map" className="mb-3 inline-flex min-h-11 items-center gap-2 rounded-full border-2 border-[#B4781F]/60 bg-surface px-4 text-base font-medium text-ink">
            <MapIcon size={18} aria-hidden />{U.shelf.map}
          </Link>
        )}
        {UX2 && DISH_SEARCH && <DishSearch />}
        <StepCard n={1} id="meal-h" title={S.home.meal} guide={HOME_COPY.guides.meal} extra={<SurpriseButton />} cue="step1">
          <div role="radiogroup" aria-label={S.home.meal}><ul className="scrollbar-none -mx-5 flex snap-x gap-3 overflow-x-auto px-5 py-1.5 [mask-image:linear-gradient(to_left,transparent,black_28px)] [-webkit-mask-image:linear-gradient(to_left,transparent,black_28px)]">
            {MEALS.map((m) => {
              const on = st.mealType === m;
              return (
                <li key={m} className="snap-start">
                  <motion.button type="button" role="radio" aria-checked={on} onClick={() => st.set((prev) => switchMeal(prev, m))} whileTap={{ scale: 0.97 }} className={`relative block h-[150px] w-[112px] overflow-hidden rounded-[20px] ${on ? 'ring-[3px] ring-golden ring-offset-2 ring-offset-cream' : ''}`}>
                    <Photo src={MEAL_PHOTOS[m]!} className="!absolute inset-0" />
                    <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-3 pb-3 pt-8 text-start text-base font-bold text-white">{S.meals[m]}</span>
                    {on && <span className="absolute end-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-golden text-goldink"><Check size={16} aria-hidden /></span>}
                  </motion.button>
                </li>
              );
            })}
          </ul></div>
        </StepCard>

        <div className="relative">
        <SoulLayer />
        <StepCard n={2} id="have-h" title={S.home.have} guide={HOME_COPY.guides.have} cue="step2" className="mt-14">
          <QuickIngredients />
        </StepCard>

        <StepCard n={3} id="serv-h" title={S.home.forHowMany} guide={HOME_COPY.guides.serv} cue="step3" className="mt-14">
          <div className="flex items-center justify-between rounded-2xl bg-cream/70 px-5 py-5">
            <IconButton label={S.common.fewer} onClick={() => bump(-1)} className="border-2 border-line text-olive disabled:opacity-40"><Minus size={22} aria-hidden /></IconButton>
            <div className="flex flex-col items-center gap-4">
              <div role="status" aria-live="polite" className="text-[64px] font-bold leading-none text-olive"><RollingNumber value={st.servings} /></div>
              <ServingDots value={st.servings} />
            </div>
            <IconButton label={S.common.more} onClick={() => bump(1)} className="bg-olive text-cream"><Plus size={22} aria-hidden /></IconButton>
          </div>
        </StepCard>

        <DailyTipCard />

        <StepCard n={4} id="pref-h" title={<>{S.home.prefs} <span className="text-base font-normal text-ink-soft">({S.home.optional})</span></>} guide={HOME_COPY.guides.prefs} cue="step4" className="mt-14">
          <div className="flex flex-wrap gap-3">
            <ToggleChip selected={st.prefs.healthy} onClick={() => setP('healthy')} icon={<Leaf size={18} aria-hidden />}>{S.prefs.healthy}</ToggleChip>
            <ToggleChip selected={st.prefs.quick} onClick={() => setP('quick')} icon={<Timer size={18} aria-hidden />}>{S.prefs.quick}</ToggleChip>
            {/* «سفرة كاملة»: a full spread beside the dish (main 2026-12-03). Off by default, kept on the device. */}
            <ToggleChip selected={!!st.prefs.complete} onClick={() => setP('complete')} icon={<UtensilsCrossed size={18} aria-hidden />}>{S.prefs.complete}</ToggleChip>
          </div>
        </StepCard>
        </div>
      </div>

      {(quota as { pressure?: boolean }).pressure && quota.used === 0 && <p className="mx-6 mt-6 rounded-2xl bg-golden-100/70 px-4 py-3 text-[15px] font-medium leading-snug text-ink">{S.errors.pressure}</p>}
      <div className="mx-6 mt-4 flex h-[178px] items-center"><MascotCue moment="tip" inline /></div>

      <footer className="flex flex-col items-center gap-0.5 pb-2 pt-6">
        <p className="text-xs text-ink-soft">{S.home.footerCredit}</p>
        <Link to="/credits" className="touch inline-flex min-h-11 items-center px-4 py-2 text-xs text-ink-soft underline decoration-ink-soft/40 underline-offset-2">{S.settings.rights}</Link>
      </footer>

      <div aria-hidden className="pointer-events-none fixed inset-x-0 bottom-0 z-30 mx-auto h-[calc(204px+max(16px,env(safe-area-inset-bottom)))] max-w-[430px] bg-gradient-to-t from-cream via-cream to-transparent" />
      <div className="fixed inset-x-0 bottom-[calc(76px+max(16px,env(safe-area-inset-bottom)))] z-40 mx-auto max-w-[430px] bg-cream px-4 pt-3 pb-1">
        <p className="mb-2 text-center text-[15px] text-ink-soft" aria-live="polite">{enabled ? HOME_COPY.quota(quota.remaining) : `${HOME_COPY.needOne} · ${HOME_COPY.quota(quota.remaining)}`}</p>
        <motion.button type="button" disabled={!enabled} onClick={go} whileTap={enabled ? { scale: 0.97 } : undefined} key={String(enabled)}
          className={`h-14 w-full rounded-[28px] text-lg font-bold transition-colors ${enabled ? 'animate-pulseOnce bg-olive text-cream' : 'bg-cream-300 text-ink-soft/70'}`}>{HOME_COPY.suggest}</motion.button>
      </div>
    </div>
  );
}
