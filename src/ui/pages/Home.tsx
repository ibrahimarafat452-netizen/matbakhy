// @ts-nocheck -- loqma-ui delivery kept verbatim: it compiles under its own project's tsconfig.
// The unified repo's noUncheckedIndexedAccess flags its known-safe indexed access (fixed-size
// arrays, seeded mocks). Re-baseline and remove when the UI becomes the sole app.
import { ArrowLeft, Check, Leaf, Minus, Plus, Smile, Timer } from 'lucide-react';
import { motion, useScroll, useTransform } from 'framer-motion';
import { Link, useNavigate } from 'react-router-dom';
import type { MealType } from '../contract';
import { GearButton, Wordmark } from '../components/layout/TopBar';
import { Button, IconButton } from '../components/ui/Button';
import { IngredientCircle } from '../components/ui/IngredientCircle';
import { Photo } from '../components/ui/Photo';
import { DemoBadge, ToggleChip } from '../components/ui/Chip';
import { RollingNumber } from '../components/ui/RollingNumber';
import { TilePattern } from '../components/ui/TilePattern';
import { useIngredients } from '../hooks/useIngredients';
import { useQuota } from '../hooks/useQuota';
import { useStore } from '../app/store';
import { DISH_PHOTOS, MEAL_PHOTOS } from '../mock/images';
import { CATALOG } from '../mock/ingredients';
import { S } from '../strings/ar';

const MEALS: MealType[] = ['breakfast', 'lunch', 'dinner', 'snack', 'any'];

function Hero() {
  const nav = useNavigate();
  const { scrollY } = useScroll();
  const y = useTransform(scrollY, [0, 400], [0, 48]);
  const y2 = useTransform(scrollY, [0, 400], [0, 22]);
  return (
    <section className="relative rounded-b-[48px] bg-olive pb-6 text-cream" style={{ minHeight: 'max(480px, 58svh)' }}>
      <div className="absolute inset-0 overflow-hidden"><TilePattern id="home-tile" opacity={0.06} /></div>
      <div className="relative flex h-16 items-center justify-between px-4"><div className="flex items-center gap-3"><Wordmark className="ps-2 text-2xl" /><DemoBadge className="border border-cream/40 text-cream" /></div><GearButton light /></div>
      <div className="relative px-6 pt-4">
        <h1 className="display text-[44px] text-cream [text-wrap:balance]">{S.home.headline}</h1>
        <p className="mt-3 max-w-[300px] text-base leading-relaxed text-cream/80">{S.home.sub}</p>
        <Button variant="golden" size="lg" className="mt-6 w-full gap-3" onClick={() => nav('/ingredients')}>{S.home.cta}<ArrowLeft size={22} aria-hidden /></Button>
      </div>
      <div className="absolute inset-x-0 bottom-0 flex translate-y-1/2 items-center justify-center" aria-hidden>
        <motion.div style={{ y: y2 }} className="absolute start-[-28px] top-[8px] h-[112px] w-[112px]"><Photo src={DISH_PHOTOS.shakshuka[1]} className="h-full w-full rounded-full border-4 border-cream" eager /></motion.div>
        <motion.div style={{ y: y2 }} className="absolute end-[-28px] top-[96px] h-[112px] w-[112px]"><Photo src={DISH_PHOTOS.lentil[0]} className="h-full w-full rounded-full border-4 border-cream" eager /></motion.div>
        <motion.div style={{ y }} className="relative h-[300px] w-[300px] rounded-full border-[6px] border-cream"><Photo src={DISH_PHOTOS.koshari[0]} className="h-full w-full animate-spinSlow rounded-full" eager /></motion.div>
      </div>
    </section>
  );
}

export default function Home() {
  const nav = useNavigate();
  const ing = useIngredients();
  const st = useStore();
  const quota = useQuota();
  const n = ing.selection.length;
  const sel = ing.selection.slice(0, 3);
  const enabled = n > 0;
  const bump = (d: number) => { st.set({ servings: Math.min(12, Math.max(1, st.servings + d)) }); if ('vibrate' in navigator) navigator.vibrate(10); };
  const setP = (k: 'light' | 'quick' | 'easy') => st.set({ prefs: { ...st.prefs, [k]: !st.prefs[k] } });
  const go = () => { ing.commit(); nav('/loading'); };
  return (
    <div className="pb-[190px]">
      <Hero />
      <div className="px-6 pt-[182px]">
        <section aria-labelledby="meal-h">
          <h2 id="meal-h" className="section-title mb-4">{S.home.meal}</h2>
          <div role="radiogroup" aria-label={S.home.meal}><ul className="scrollbar-none -mx-6 flex snap-x gap-3 overflow-x-auto px-6 pb-1">
            {MEALS.map((m) => {
              const on = st.mealType === m;
              return (
                <li key={m} className="snap-start">
                  <motion.button type="button" role="radio" aria-checked={on} onClick={() => st.set({ mealType: m })} whileTap={{ scale: 0.97 }} className={`relative block h-[150px] w-[120px] overflow-hidden rounded-[20px] ${on ? 'ring-[3px] ring-golden ring-offset-2 ring-offset-cream' : ''}`}>
                    <Photo src={MEAL_PHOTOS[m]} className="absolute inset-0" />
                    <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-3 pb-3 pt-8 text-start text-base font-bold text-white">{S.meals[m]}</span>
                    {on && <span className="absolute end-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-golden text-olive"><Check size={16} aria-hidden /></span>}
                  </motion.button>
                </li>
              );
            })}
          </ul></div>
        </section>

        <section className="mt-8" aria-labelledby="have-h">
          <h2 id="have-h" className="section-title mb-4">{S.home.have}</h2>
          <motion.button type="button" onClick={() => nav('/ingredients')} whileTap={{ scale: 0.98 }} className="flex min-h-[104px] w-full items-center gap-4 rounded-card border border-line bg-surface p-4 text-start">
            {n === 0 ? (
              <>
                <div className="hidden" aria-hidden>{[0, 1, 2].map((i) => <span key={i} className="-ms-4 h-14 w-14 rounded-full border-2 border-dashed border-line bg-cream-200 first:ms-0" />)}</div>
                <p className="min-w-0 flex-1 text-base text-ink-soft">{S.home.haveEmpty}</p>
                <span className="inline-flex h-12 shrink-0 items-center whitespace-nowrap rounded-full bg-olive px-4 text-base font-bold text-cream">{S.home.addIngredients}</span>
              </>
            ) : (
              <>
                <div className="flex shrink-0" aria-hidden>
                  {sel.map((s, i) => { const c = CATALOG.find((x) => x.id === s.id); return <IngredientCircle key={s.id} name={s.nameAr} image={c?.image} size={44} className={`border-2 border-surface ${i ? '-ms-3' : ''}`} />; })}
                </div>
                <p className="min-w-0 flex-1 whitespace-nowrap text-base font-bold">{S.home.count(n)}</p>
                <span className="inline-flex h-12 items-center rounded-full border-2 border-olive px-4 text-base font-bold text-olive">{S.common.edit}</span>
              </>
            )}
          </motion.button>
        </section>

        <section className="mt-8" aria-labelledby="serv-h">
          <h2 id="serv-h" className="section-title mb-4">{S.home.forHowMany}</h2>
          <div className="flex items-center justify-between rounded-card border border-line bg-surface p-6">
            <IconButton label={S.common.fewer} onClick={() => bump(-1)} className="border-2 border-line text-olive disabled:opacity-40"><Minus size={22} aria-hidden /></IconButton>
            <div className="flex flex-col items-center gap-4">
              <div role="status" aria-live="polite" className="text-[64px] font-bold leading-none text-olive"><RollingNumber value={st.servings} /></div>
              <div className="flex max-w-[168px] flex-wrap justify-center gap-1.5" aria-hidden>
                {Array.from({ length: 12 }, (_, i) => <motion.span key={i} animate={{ backgroundColor: i < st.servings ? '#354B35' : '#F1ECDD', scale: i < st.servings ? 1 : 0.85 }} transition={{ type: 'spring', stiffness: 400, damping: 26, delay: i < st.servings ? i * 0.015 : 0 }} className="h-5 w-5 rounded-full border border-line" />)}
              </div>
            </div>
            <IconButton label={S.common.more} onClick={() => bump(1)} className="bg-olive text-cream"><Plus size={22} aria-hidden /></IconButton>
          </div>
        </section>

        <section className="mt-8" aria-labelledby="pref-h">
          <h2 id="pref-h" className="section-title mb-4">{S.home.prefs} <span className="text-base font-normal text-ink-soft">({S.home.optional})</span></h2>
          <div className="flex flex-wrap gap-3">
            <ToggleChip selected={st.prefs.light} onClick={() => setP('light')} icon={<Leaf size={18} aria-hidden />}>{S.prefs.light}</ToggleChip>
            <ToggleChip selected={st.prefs.quick} onClick={() => setP('quick')} icon={<Timer size={18} aria-hidden />}>{S.prefs.quick}</ToggleChip>
            <ToggleChip selected={st.prefs.easy} onClick={() => setP('easy')} icon={<Smile size={18} aria-hidden />}>{S.prefs.easy}</ToggleChip>
          </div>
        </section>
      </div>

      <div className="flex justify-center pt-4"><Link to="/credits" className="touch inline-flex min-h-12 items-center px-4 text-sm text-ink-soft underline">{S.settings.rights}</Link></div>

      <div aria-hidden className="pointer-events-none fixed inset-x-0 bottom-0 z-30 mx-auto h-[220px] max-w-[430px] bg-gradient-to-t from-cream via-cream to-transparent" />
      <div className="fixed inset-x-0 bottom-[92px] z-40 mx-auto max-w-[430px] bg-cream px-4 pt-3 pb-1">
        <p className="mb-2 text-center text-[15px] text-ink-soft" aria-live="polite">{S.home.quotaLeft(quota.remaining, quota.limit)}</p>
        <motion.button type="button" disabled={!enabled} onClick={go} whileTap={enabled ? { scale: 0.97 } : undefined} key={String(enabled)}
          className={`h-14 w-full rounded-[28px] text-lg font-bold transition-colors ${enabled ? 'animate-pulseOnce bg-olive text-cream' : 'bg-cream-300 text-ink-soft/70'}`}>{S.home.suggest}</motion.button>
      </div>
    </div>
  );
}
