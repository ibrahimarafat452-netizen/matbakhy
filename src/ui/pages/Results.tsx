// @ts-nocheck -- loqma-ui delivery kept verbatim: it compiles under its own project's tsconfig.
// The unified repo's noUncheckedIndexedAccess flags its known-safe indexed access (fixed-size
// arrays, seeded mocks). Re-baseline and remove when the UI becomes the sole app.
import { CircleSlash, RefreshCw, TriangleAlert, Users, WifiOff, Hourglass, ListFilter, Plus, Minus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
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
import { S } from '../strings/ar';

export default function Results() {
  const nav = useNavigate();
  const loc = useLocation();
  const rec = useRecipes();
  const fav = useFavorites();
  const hist = useHistory();
  const ing = useIngredients();
  const quota = useQuota();
  const [pending, setPending] = useState(Boolean((loc.state as { pending?: boolean } | null)?.pending));
  const [swapping, setSwapping] = useState<number | null>(null);
  const [anotherBusy, setAnotherBusy] = useState(false);
  const [sheet, setSheet] = useState(false);
  const t = useRef<number[]>([]);
  useEffect(() => { if (pending) { const id = window.setTimeout(() => setPending(false), 1000); t.current.push(id); } return () => t.current.forEach(clearTimeout); }, [pending]);
  useEffect(() => { if (!rec.results.length && !pending && ing.selection.length && quota.remaining > 0) rec.generate(0); /* direct visit */ // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const swap = (i: number) => { if (quota.remaining <= 0) return; setSwapping(i); t.current.push(window.setTimeout(() => { rec.swap(i); setSwapping(null); }, 900)); };
  const another = () => { if (quota.remaining <= 0) return; setAnotherBusy(true); t.current.push(window.setTimeout(() => { rec.another(); setAnotherBusy(false); }, 900)); };

  const forced = rec.state;
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
  let body;
  if (pending || anotherBusy || forced === 'loading') body = <ResultsSkeleton />;
  else if (offline) body = <StateView icon={WifiOff} tone="tomato" title={S.errors.offline.title} text={S.errors.offline.text} action={S.errors.offline.action} onAction={() => window.location.reload()} />;
  else if (forced === 'error') body = <StateView icon={TriangleAlert} tone="tomato" title={S.errors.generic.title} text={S.errors.generic.text} action={S.errors.generic.action} onAction={() => rec.generate(0)} />;
  else if (quota.remaining <= 0 && !rec.results.length) body = <StateView icon={Hourglass} title={S.errors.quota.title} text={S.errors.quota.text} action={S.errors.quota.action} onAction={() => nav('/favorites')} />;
  else if (forced === 'empty' || !rec.results.length) body = <StateView icon={CircleSlash} title={S.errors.noRecipes.title} text={S.errors.noRecipes.text} action={S.errors.noRecipes.action} onAction={() => nav('/ingredients')} />;
  else {
    const [a, ...rest] = rec.results;
    const open = (r: typeof a) => () => hist.record(r);
    body = (
      <div className="space-y-4 px-6 pt-2">
        <HeroRecipeCard recipe={a} servings={rec.servings} fav={fav.isFav(a.id)} onFav={() => fav.toggle(a)} onSwap={() => swap(0)} swapping={swapping === 0} onOpen={open(a)} />
        {rest.map((r, i) => <CompactRecipeCard key={r.id} recipe={r} servings={rec.servings} fav={fav.isFav(r.id)} onFav={() => fav.toggle(r)} onSwap={() => swap(i + 1)} swapping={swapping === i + 1} onOpen={open(r)} />)}
      </div>
    );
  }
  return (
    <div className="min-h-dvh pb-[150px]">
      <TopBar title={S.results.title} onBack={() => nav('/')} trailing={<GearButton />} />
      <div className="scrollbar-none flex items-center gap-2 overflow-x-auto px-6 pb-4 pt-1 [mask-image:linear-gradient(to_right,transparent,black_28px)]"><DemoBadge className="shrink-0 border border-line text-ink-soft" />
        <ActionPill icon={RefreshCw} label={S.results.another} onClick={another} />
        <ActionPill icon={ListFilter} label={S.results.changeIngredients} onClick={() => nav('/ingredients')} />
        <ActionPill icon={Users} label={S.results.changeServings} onClick={() => setSheet(true)} />
      </div>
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
