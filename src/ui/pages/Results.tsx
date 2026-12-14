import { prefsReset } from '../components/ux2/journey';
import { MascotCue } from '../components/mascot/MascotCue';
import { UX2 } from '../components/world/worldFlag';
import { RefreshCw, TriangleAlert, Users, WifiOff, Hourglass, ListFilter, Plus, Minus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { loadDishAi } from '@/lib/api/flags';
import { motion, useReducedMotion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { CompactRecipeCard, HeroRecipeCard } from '../components/recipe/cards';
import { GearButton, TopBar } from '../components/layout/TopBar';
import { Button, IconButton } from '../components/ui/Button';
import { DemoBadge } from '../components/ui/Chip';
import { Sheet } from '../components/ui/Dialog';
import { RollingNumber } from '../components/ui/RollingNumber';
import { Skeleton } from '../components/ui/Skeleton';
import { StateView } from '../components/ui/StateView';
import { useFavorites } from '../hooks/useFavorites';
import { useHistory } from '../hooks/useHistory';
import { useIngredients } from '../hooks/useIngredients';
import { useQuota } from '../hooks/useQuota';
import { useRecipes } from '../hooks/useRecipes';
import { useStore } from '../app/store';
import type { Recipe } from '../contract';
import { goCook } from '../components/ux2/goCook';
import { STOVE_SCENE } from '../components/stove/stoveFlag';
import { S } from '../strings/ar';
import { isColdLoad } from '../lib/coldLoad';
import { HEALTHY_UI } from '@/lib/library/healthyGate';

/** Success cue: the mascot and bubble sit in a row right below the first card (never over content); the row opens, then closes when the cue leaves. */
function SuccessRow() {
  const [shown, setShown] = useState(false);
  const reduce = useReducedMotion();
  return (
    <motion.div aria-hidden={!shown} initial={false} animate={{ height: shown ? 132 : 0 }} transition={{ duration: reduce ? 0 : 0.3, ease: 'easeOut' }} className="relative overflow-visible">
      <div className="absolute inset-x-0 top-0 flex justify-end pe-2"><MascotCue moment="success" inline onShown={setShown} /></div>
    </motion.div>
  );
}

/** Empty result: the same warm kitchen look as the other screens, Shamsoon waving, one clear thing to do. */
function EmptyKitchen({ onAction }: { onAction: () => void }) {
  const base = S.errors.noRecipes;
  const { prefs } = useStore();
  // a chip is a filter: when it is what emptied the list, say so instead of blaming the ingredients
  // QA 2026-12-05: the empty screen named ONE chip (economy first) even when all three were on, so it blamed the wrong filter.
  // Every chip that is on is named, in the order the chips sit on the screen.
  const on = [HEALTHY_UI && prefs.healthy && 'صحي', prefs.quick && 'سريعة', prefs.economy && 'اقتصادية'].filter((x): x is string => !!x);
  const e = on.length >= 2
    ? { ...base, title: `مفيش أكلة ${on.map((x) => `«${x}»`).join(' و')} بالمكونات دي`, text: 'شيل فلتر أو اتنين، أو غيّر المكونات.' }
    : on.length === 1 ? { ...base, title: `مفيش أكلة «${on[0]}» بالمكونات دي`, text: 'جرّب «أي حاجة» أو غيّر المكونات.' } : base;
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="empty-kitchen" role="status">
      <img src="/art/mascot/girl/sad.webp" alt="" draggable={false} className="empty-kitchen__mascot" />
      <h2 className="empty-kitchen__title">{e.title}</h2>
      <p className="empty-kitchen__text">{e.text}</p>
      <Button className="mt-6" onClick={onAction}>{e.action}</Button>
      <p className="empty-kitchen__hint">{e.hint}</p>
    </motion.div>
  );
}

export default function Results() {
  const nav = useNavigate();
  const st = useStore();
  const rec = useRecipes();
  // unified world: the stove scene replaces this page when its flag is on (designer spec 2026-12-02)
  useEffect(() => { if (STOVE_SCENE && rec.results.length) nav('/stove', { replace: true }); }, [nav, rec.results.length]);
  const fav = useFavorites();
  const hist = useHistory();
  const ing = useIngredients();
  // Old finding 29: nothing picked and nothing found is a cold load, not a bad ingredient list
  useEffect(() => { if (isColdLoad(ing.selection.length, rec.results.length)) nav('/', { replace: true }); }, [nav, ing.selection.length, rec.results.length]);
  const quota = useQuota();
  const mounted = useRef(true);
  const [aiOn, setAiOn] = useState(false);
  useEffect(() => { let on = true; void loadDishAi().then((v) => { if (on) setAiOn(v); }); return () => { on = false; }; }, []);
  const [busy, setBusy] = useState(() => !rec.results.length && !rec.genError && ing.selection.length > 0 && quota.remaining > 0);
  const [swapping, setSwapping] = useState<number | null>(null);
  const [anotherBusy, setAnotherBusy] = useState(false);
  const [sheet, setSheet] = useState(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  // contract v1.2: one recipe per request, so a single result goes straight to the recipe screen (retry after an error, reload)
  const only = rec.results.length === 1 && !busy ? rec.results[0]!.id : '';
  useEffect(() => { if (!only) return; const r0 = rec.results[0]; if (UX2 && r0) goCook(nav, r0, rec.servings, true); else nav(`/recipe/${only}`, { replace: true }); }, [only, nav]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    // direct visit (reload) with a selection but nothing shown yet: ask for suggestions
    if (busy) void rec.generate(true).then(() => { if (mounted.current) setBusy(false); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const swap = (i: number) => { if (quota.remaining <= 0 || swapping !== null) return; setSwapping(i); void rec.swap(i).then(() => { if (mounted.current) setSwapping(null); }); };
  const another = () => { if (quota.remaining <= 0 || anotherBusy) return; setAnotherBusy(true); void rec.another().then(() => { if (mounted.current) setAnotherBusy(false); }); };
  const retry = () => { setBusy(true); void rec.generate(true).then(() => { if (mounted.current) setBusy(false); }); };

  const reduce = useReducedMotion();
  const listRef = useRef<HTMLDivElement>(null);
  const [activeCard, setActiveCard] = useState(0);
  const count = rec.results.length;
  // which card is in the middle of the viewport, drives the 1/3 indicator
  useEffect(() => {
    const els = listRef.current?.querySelectorAll('[data-idx]');
    if (!els?.length) return;
    const io = new IntersectionObserver((es) => {
      for (const e of es) if (e.isIntersecting) setActiveCard(Number((e.target as HTMLElement).dataset['idx'] ?? 0));
    }, { rootMargin: '-42% 0px -42% 0px' });
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [count]);
  // staggered entrance: <=60ms per item, capped at 6 items; skipped under reduced motion
  const enter = (i: number) => (reduce ? {} : { initial: { opacity: 0, y: 24 }, animate: { opacity: 1, y: 0 }, transition: { delay: Math.min(i, 5) * 0.06, duration: 0.32, ease: 'easeOut' as const } });

  const forced = rec.state;
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
  let body;
  if (busy || anotherBusy || forced === 'loading') body = <ResultsSkeleton />;
  else if ((offline || rec.genError === 'NETWORK') && !rec.results.length) body = <StateView icon={WifiOff} tone="tomato" title={S.errors.offline.title} text={S.errors.offline.text} action={S.errors.offline.action} onAction={retry} />;
  else if (rec.genError === 'RATE_GLOBAL') body = <StateView icon={Hourglass} title={S.errors.rateGlobal.title} text={S.errors.rateGlobal.text} action={S.errors.rateGlobal.action} onAction={() => nav('/favorites')} />;
  else if (rec.genError === 'BUSY') body = <StateView icon={Hourglass} title={S.errors.busy.title} text={S.errors.busy.text} action={S.errors.busy.action} onAction={retry} />;
  else if (rec.genError === 'RATE_BURST') body = <StateView icon={Hourglass} title={S.errors.rateBurst.title} text={S.errors.rateBurst.text} action={S.errors.rateBurst.action} onAction={retry} />;
  else if (rec.genError === 'RATE_IP') body = <StateView icon={Hourglass} title={S.errors.rateIp.title} text={S.errors.rateIp.text} action={S.errors.rateIp.action} onAction={() => nav('/favorites')} />;
  // A library-only build must never dead-end on a spent AI quota (QA 3 2026-12-05): the cap belongs to AI generation, so with
  // the dish AI off these two screens fall through to the friendly «اختار مكوناتك» state instead of «خلّصت اقتراحات النهارده».
  else if (aiOn && rec.genError === 'RATE_DEVICE' && !rec.results.length) body = <StateView icon={Hourglass} title={S.errors.quota.title} text={S.errors.quotaText()} action={S.errors.quota.action} onAction={() => nav('/favorites')} />;
  else if (rec.genError === 'NO_RECIPES') body = <EmptyKitchen onAction={() => nav(UX2 ? '/fridge' : '/ingredients')} />;
  else if (rec.genError === 'CHALLENGE') body = <StateView icon={TriangleAlert} tone="tomato" title={S.errors.challenge.title} text={S.errors.challenge.text} action={S.errors.challenge.action} onAction={retry} />;
  else if (forced === 'error' || rec.genError === 'UNAVAILABLE') body = <StateView icon={TriangleAlert} tone="tomato" title={S.errors.unavailable.title} text={S.errors.unavailable.text} action={S.errors.unavailable.action} onAction={retry} />;
  else if (aiOn && quota.remaining <= 0 && !rec.results.length) body = <StateView icon={Hourglass} title={S.errors.quota.title} text={S.errors.quotaText()} action={S.errors.quota.action} onAction={() => nav('/favorites')} />;
  else if (forced === 'empty' || !rec.results.length) body = <EmptyKitchen onAction={() => nav(UX2 ? '/fridge' : '/ingredients')} />;
  else {
    const [a, ...rest] = rec.results as [Recipe, ...Recipe[]];
    const open = (r: typeof a) => () => hist.record(r);
    body = (
      <div ref={listRef} className="space-y-4 px-6 pt-2">
        {count > 1 && (
          <div className="sticky top-2 z-30 mx-auto flex w-fit items-center gap-2.5 rounded-full border border-line/60 bg-cream/85 px-3.5 py-1.5 shadow-sm backdrop-blur-sm">
            <span className="text-xs font-bold tabular-nums text-olive" dir="ltr" aria-label={`${activeCard + 1} / ${count}`}>{activeCard + 1}/{count}</span>
            <span className="flex items-center gap-1" aria-hidden>
              {rec.results.map((r, k) => <span key={r.id} className={`h-1.5 rounded-full transition-all duration-300 ${k === activeCard ? 'w-5 bg-golden' : 'w-1.5 bg-line'}`} />)}
            </span>
          </div>
        )}
        <motion.div key={`hero-${a.id}`} data-idx={0} {...enter(0)}>
          <HeroRecipeCard recipe={a} servings={rec.servings} fav={fav.isFav(a.id)} onFav={() => fav.toggle(a)} onSwap={() => swap(0)} swapping={swapping === 0} onOpen={open(a)} />
        </motion.div>
        <SuccessRow />
        {rest.map((r, i) => (
          <motion.div key={r.id} data-idx={i + 1} {...enter(i + 1)}>
            <CompactRecipeCard recipe={r} servings={rec.servings} fav={fav.isFav(r.id)} onFav={() => fav.toggle(r)} onSwap={() => swap(i + 1)} swapping={swapping === i + 1} onOpen={open(r)} />
          </motion.div>
        ))}
      </div>
    );
  }
  return (
    <div className="min-h-dvh pb-[150px]">
      <TopBar title={UX2 && !rec.results.length ? '' : rec.resultsModel === 'library-closest' ? S.results.closestTitle : S.results.title} onBack={() => { st.set(prefsReset()); nav('/', { state: { stage: 'results' } }); }} trailing={<GearButton />} />
      <div className={UX2 ? (rec.results.length ? 'flex flex-wrap items-center gap-2 px-6 pb-4 pt-1' : 'hidden') : 'scrollbar-none flex items-center gap-2 overflow-x-auto px-6 pb-4 pt-1 [mask-image:linear-gradient(to_right,transparent,black_28px)]'}><DemoBadge className="shrink-0 border border-line text-ink-soft" />
        <ActionPill icon={RefreshCw} label={S.results.another} onClick={another} />
        <ActionPill icon={ListFilter} label={S.results.changeIngredients} onClick={() => nav(UX2 ? '/fridge' : '/ingredients')} />
        <ActionPill icon={Users} label={S.results.changeServings} onClick={() => setSheet(true)} />
      </div>
      {rec.softError && rec.results.length > 0 && !busy && !anotherBusy && <p role="alert" className="mx-6 mb-3 rounded-card border border-tomato/40 bg-tomato/10 px-4 py-3 text-base font-medium text-ink">{rec.softError}</p>}
      {body}
      <Sheet open={sheet} onClose={() => setSheet(false)} title={S.results.servingsSheet}>
        <div className="flex items-center justify-between rounded-card bg-cream-200 p-4">
          <IconButton label={S.common.fewer} onClick={() => rec.setServings(rec.servings - 1)} className="border-2 border-line bg-surface text-olive"><Minus size={22} aria-hidden /></IconButton>
          <div className="text-[56px] font-bold leading-none text-olive"><RollingNumber value={rec.servings} /></div>
          <IconButton label={S.common.more} onClick={() => rec.setServings(rec.servings + 1)} className="bg-olive text-cream"><Plus size={22} aria-hidden /></IconButton>
        </div>
        <Button className="mt-4 w-full" onClick={() => setSheet(false)}>{S.common.ok}</Button>
      </Sheet>
    </div>
  );
}
function ActionPill({ icon: I, label, onClick }: { icon: typeof Users; label: string; onClick: () => void }) {
  return <button type="button" onClick={onClick} className="touch inline-flex h-12 shrink-0 items-center gap-2 rounded-full border border-line bg-surface px-4 text-[15px] font-bold text-olive active:scale-[0.97]"><I size={16} aria-hidden />{label}</button>;
}
function ResultsSkeleton() {
  return (
    <div className="space-y-4 px-6 pt-2" aria-busy>
      <Skeleton className="aspect-[4/5] w-full rounded-card" />
      {[0, 1].map((i) => <div key={i} className="flex items-center gap-4 rounded-card border border-line bg-surface p-4"><Skeleton className="h-24 w-24 shrink-0 rounded-full" /><div className="flex-1 space-y-3"><Skeleton className="h-5 w-3/4 rounded-full" /><Skeleton className="h-4 w-full rounded-full" /><Skeleton className="h-4 w-1/2 rounded-full" /></div></div>)}
    </div>
  );
}
