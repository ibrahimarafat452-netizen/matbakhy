import { Check, ChevronRight, Minus, Plus, Share2, TriangleAlert, SearchX, Timer } from 'lucide-react';
import { motion, useScroll, useTransform } from 'framer-motion';
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { FavButton, MetaRow, qtyText } from '../components/recipe/parts';
import { Button, IconButton } from '../components/ui/Button';
import { Photo } from '../components/ui/Photo';
import { DemoBadge, Pill } from '../components/ui/Chip';
import { RollingNumber } from '../components/ui/RollingNumber';
import { Skeleton } from '../components/ui/Skeleton';
import { StateView } from '../components/ui/StateView';
import { TimerRing, cue, useCountdown } from '../components/ui/TimerRing';
import { useFavorites } from '../hooks/useFavorites';
import { useHistory } from '../hooks/useHistory';
import { useRecipes } from '../hooks/useRecipes';
import { useStore } from '../app/store';
import { recipeImage } from '../mock/images';
import type { Recipe } from '../contract';
import { S } from '../strings/ar';

function StepTimer({ seconds }: { seconds: number }) {
  const [open, setOpen] = useState(false);
  const cd = useCountdown(seconds, cue);
  return (
    <div className="mt-3">
      <button type="button" aria-expanded={open} onClick={() => { setOpen((o) => !o); if (!open) cd.start(); }} className="touch inline-flex h-12 items-center gap-2 rounded-full bg-olive px-5 text-base font-bold text-cream"><Timer size={18} aria-hidden />{S.detail.timer}</button>
      {open && <div className="mt-4 flex justify-center rounded-card bg-surface py-5"><TimerRing cd={cd} size={160} stroke={8} /></div>}
    </div>
  );
}
function Group({ title, items, checked, toggle, optional }: { title: string; items: { i: number; ing: Recipe['ingredients'][number] }[]; checked: Set<number>; toggle: (i: number) => void; optional?: boolean }) {
  if (!items.length) return null;
  return (
    <div className="mt-4">
      <h3 className="mb-2 flex items-center gap-2 text-base font-bold text-olive">{title}{optional && <Pill className="bg-golden-100 text-olive">{S.detail.optionalBadge}</Pill>}</h3>
      <ul className="overflow-hidden rounded-card border border-line bg-surface">
        {items.map(({ i, ing }) => {
          const on = checked.has(i);
          return (
            <li key={i} className="border-b border-line last:border-0">
              <button type="button" aria-pressed={on} onClick={() => toggle(i)} className="touch flex min-h-14 w-full items-center gap-3 px-4 py-2 text-start">
                <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${on ? 'border-olive bg-olive text-cream' : 'border-line'}`}>{on && <Check size={16} aria-hidden />}</span>
                <span className={`flex-1 text-base ${on ? 'text-ink-soft line-through decoration-2' : 'font-medium'}`}>{ing.name}</span>
                <span className={`text-base ${on ? 'text-ink-soft line-through' : 'text-ink-soft'}`}>{qtyText(ing.quantity, ing.unit)}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export default function RecipeDetail() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const rec = useRecipes();
  const fav = useFavorites();
  const hist = useHistory();
  const { pushToast } = useStore();
  const recipe = rec.getById(id);
  const [servings, setServings] = useState(recipe?.servings ?? 2);
  const [checked, setChecked] = useState<Set<number>>(new Set());
  const { scrollY } = useScroll();
  const imgY = useTransform(scrollY, [0, 360], [0, 90]);
  const barOpacity = useTransform(scrollY, [230, 300], [0, 1]);
  useEffect(() => { if (recipe) hist.record(recipe); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [recipe?.id]);

  if (rec.detailState === 'loading') return <div aria-busy><Skeleton className="h-[360px] w-full" /><div className="space-y-4 p-6"><Skeleton className="h-10 w-2/3 rounded-full" /><Skeleton className="h-5 w-full rounded-full" /><Skeleton className="h-40 w-full rounded-card" /></div></div>;
  if (rec.detailState === 'error') return <div className="min-h-dvh"><StateView icon={TriangleAlert} tone="tomato" title={S.errors.generic.title} text={S.errors.generic.text} action={S.nav.back} onAction={() => nav(-1)} /></div>;
  if (!recipe) return <div className="min-h-dvh"><StateView icon={SearchX} title={S.errors.notFound.title} text={S.errors.notFound.text} action={S.errors.notFound.action} onAction={() => nav('/')} /></div>;

  const groups = (t: string) => recipe.ingredients.map((ing, i) => ({ i, ing })).filter((x) => x.ing.ingredientType === t);
  const toggle = (i: number) => setChecked((c) => { const n = new Set(c); if (n.has(i)) n.delete(i); else n.add(i); return n; });
  const share = async () => {
    const data = { title: recipe.name, text: recipe.description, url: window.location.href };
    try { if (navigator.share) await navigator.share(data); else { await navigator.clipboard.writeText(data.url); pushToast(S.common.shareCopied); } } catch { /* cancelled */ }
  };
  return (
    <div className="pb-[112px]">
      <motion.div style={{ opacity: barOpacity }} className="pointer-events-none fixed inset-x-0 top-0 z-40 mx-auto flex h-16 max-w-[430px] items-center gap-2 border-b border-line bg-cream/95 px-4 backdrop-blur-md [&>*]:pointer-events-auto">
        <IconButton label={S.nav.back} onClick={() => nav(-1)}><ChevronRight size={24} aria-hidden /></IconButton>
        <span className="flex-1 truncate text-lg font-bold">{recipe.name}</span>
      </motion.div>
      <div className="relative h-[380px] overflow-hidden">
        <motion.div style={{ y: imgY }} className="absolute inset-x-0 -top-10 bottom-0"><Photo src={recipeImage(recipe)} alt={recipe.name} layoutId={`photo-${recipe.id}`} className="h-full w-full" eager /></motion.div>
        <div className="absolute inset-0 bg-gradient-to-b from-black/45 via-transparent to-transparent" />
        <div className="absolute inset-x-0 top-0 flex items-center justify-between px-4 pt-3">
          <IconButton label={S.nav.back} onClick={() => nav(-1)} className="bg-black/30 text-white backdrop-blur-sm"><ChevronRight size={24} aria-hidden /></IconButton>
          <div className="flex gap-2">
            <IconButton label={S.common.share} onClick={share} className="bg-black/30 text-white backdrop-blur-sm"><Share2 size={20} aria-hidden /></IconButton>
            <FavButton active={fav.isFav(recipe.id)} onClick={() => fav.toggle(recipe)} light />
          </div>
        </div>
      </div>
      <div className="relative -mt-8 rounded-t-[32px] bg-cream px-6 pt-8">
        <DemoBadge className="mb-3 border border-line text-ink-soft" />
        <h1 className="display text-[36px]">{recipe.name}</h1>
        <p className="mt-3 text-base leading-relaxed text-ink-soft">{recipe.description}</p>
        <MetaRow recipe={recipe} servings={servings} className="mt-4 text-ink" />

        <section className="mt-8" aria-labelledby="sv"><h2 id="sv" className="sr-only">{S.detail.servings}</h2>
          <div className="flex items-center justify-between rounded-card border border-line bg-surface p-4">
            <div><p className="text-base font-bold">{S.detail.servings}</p><p className="text-[15px] text-ink-soft">{S.detail.servingsNote}</p></div>
            <div className="flex items-center gap-3">
              <IconButton label={S.common.fewer} onClick={() => setServings((s) => Math.max(1, s - 1))} className="border-2 border-line text-olive"><Minus size={20} aria-hidden /></IconButton>
              <span className="w-10 text-center text-3xl font-bold text-olive" role="status"><RollingNumber value={servings} /></span>
              <IconButton label={S.common.more} onClick={() => setServings((s) => Math.min(12, s + 1))} className="bg-olive text-cream"><Plus size={20} aria-hidden /></IconButton>
            </div>
          </div>
        </section>

        <section className="mt-12" aria-labelledby="ig">
          <div className="flex items-end justify-between"><h2 id="ig" className="section-title">{S.detail.ingredients}</h2><span className="text-base font-medium text-olive" aria-live="polite">{S.detail.ready(checked.size, recipe.ingredients.length)}</span></div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-cream-300"><motion.div className="h-full rounded-full bg-olive" animate={{ width: `${(checked.size / recipe.ingredients.length) * 100}%` }} /></div>
          <Group title={S.detail.have} items={groups('selected')} checked={checked} toggle={toggle} />
          <Group title={S.detail.pantry} items={groups('pantry')} checked={checked} toggle={toggle} />
          <Group title={S.detail.optional} items={groups('optional')} checked={checked} toggle={toggle} optional />
        </section>

        <section className="mt-8" aria-labelledby="st">
          <h2 id="st" className="section-title mb-4">{S.detail.steps}</h2>
          <ol className="space-y-6">
            {recipe.steps.map((s) => (
              <li key={s.order} className="flex gap-4">
                <span className="w-10 shrink-0 text-[40px] font-bold leading-none text-golden-600" aria-hidden>{s.order}</span>
                <div className="min-w-0 flex-1 pt-1">
                  <p className="text-lg leading-relaxed"><span className="sr-only">{`خطوة ${s.order}: `}</span>{s.instruction}</p>
                  {s.durationMinutes ? <Pill className="mt-2 bg-olive-100 text-olive">{S.results.mins(s.durationMinutes)}</Pill> : null}
                  {s.timerSeconds ? <StepTimer seconds={s.timerSeconds} /> : null}
                </div>
              </li>
            ))}
          </ol>
          {recipe.tips.length > 0 && <div className="mt-8 rounded-card bg-golden-100 p-5"><h3 className="mb-1 font-bold text-olive">{S.detail.tips}</h3>{recipe.tips.map((t) => <p key={t} className="text-base leading-relaxed">{t}</p>)}</div>}
        </section>
      </div>
      <div className="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-[430px] bg-gradient-to-t from-cream via-cream/95 to-transparent px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-6">
        <Button size="lg" className="w-full rounded-[28px]" onClick={() => nav(`/cook/${recipe.id}`)}>{S.detail.start}</Button>
      </div>
    </div>
  );
}
