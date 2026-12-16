import { HOME_COPY } from '../components/home/homeCopy';
import { Check, ChevronRight, Flag, Minus, Plus, Share2, TriangleAlert, Timer } from 'lucide-react';
import { motion, useScroll, useTransform } from 'framer-motion';
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { FavButton, HealthBadge, MetaRow, qtyText } from '../components/recipe/parts';
import { scaleIngredientText, scaleStepText } from '@/lib/recipe-engine/scaleQty';
import { Button, IconButton } from '../components/ui/Button';
import { Photo } from '../components/ui/Photo';
import { DemoBadge, Pill } from '../components/ui/Chip';
import { RollingNumber } from '../components/ui/RollingNumber';
import { Skeleton } from '../components/ui/Skeleton';
import { dishTip } from '../components/ux2/dishTip';
import { loadServings, saveServings } from '../components/ux2/servings';
import { UX2 } from '../components/world/worldFlag';
import { CompleteSpread } from '../components/spread/CompleteSpread';
import { DishStoryButton } from '../components/stories/DishStoryButton';
import { StateView } from '../components/ui/StateView';
import NotFound from './NotFound';
import { Sheet } from '../components/ui/Dialog';
import { reportProblem } from '@/lib/api/client';
import { shareDish } from '@/lib/share';
import { TimerRing, cue, useCountdown } from '../components/ui/TimerRing';
import { useFavorites } from '../hooks/useFavorites';
import { useHistory } from '../hooks/useHistory';
import { useRecipes } from '../hooks/useRecipes';
import { useStore } from '../app/store';
import { recipeImage } from '../mock/images';
import { MascotCue } from '../components/mascot/MascotCue';
import { PotHero } from '../components/recipe/PotHero';
import { RECIPE_COPY } from '../components/recipe/recipeCopy';
import { catalogByName } from '../components/play/catalog';
import { IngredientCircle } from '../components/ui/IngredientCircle';
import { useQuota } from '../hooks/useQuota';
import { conditionsForIngredient, conditionsForSheet, conditionsOf, methodConditions } from '@/lib/library/healthConditions';
import { HEALTHY_UI } from '@/lib/library/healthyGate';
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
function Group({ title, items, checked, toggle, optional, factor = 1, condOf }: { factor?: number; title: string; items: { i: number; ing: Recipe['ingredients'][number] }[]; checked: Set<number>; toggle: (i: number) => void; optional?: boolean; condOf?: (name: string) => string[] }) {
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
                <IngredientCircle name={ing.name} image={catalogByName(ing.name)?.image} tint={catalogByName(ing.name)?.tint} size={40} />
                <span className={`flex-1 text-base ${on ? 'text-ink-soft line-through decoration-2' : 'font-medium'}`}>{UX2 ? scaleIngredientText(ing.name, factor) : ing.name}
                  {condOf?.(ing.name).map((c) => <span key={c} className="mt-0.5 block text-[13.5px] font-bold leading-snug text-golden-600">{c}</span>)}
                </span>
                <span className={`text-base ${on ? 'text-ink-soft line-through' : 'text-ink-soft'}`}>{qtyText(ing.quantity, ing.unit)}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function RecipeDetailInner() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const rec = useRecipes();
  const fav = useFavorites();
  const hist = useHistory();
  const { pushToast, prefs } = useStore();
  const recipe = rec.getById(id);
  // Ibrahim via main 2026-12-07: every dish opens on the count it is written for, and keeps its own count. It used to open
  // on the app-wide default («فردين»), and the choice made here was written into that global count, so the next dish opened
  // with the previous dish's number. Now the order is: this dish's own saved count, else the recipe's own servings, else 2.
  const [servings, setServings] = useState(() => (UX2 ? loadServings(id) ?? recipe?.servings ?? 2 : recipe?.servings ?? 2));
  // a cold load has no recipe yet, so the recipe's own count is adopted the moment it arrives - unless this dish already has
  // a saved count, which always wins.
  useEffect(() => {
    if (!UX2 || !recipe?.id) return;
    const saved = loadServings(recipe.id);
    setServings(saved ?? recipe.servings ?? 2);
  }, [UX2, recipe?.id, recipe?.servings]);
  // the per-dish copy is what the cooking page reads (Cooking.tsx:153); the app-wide count is deliberately NOT written here.
  useEffect(() => { if (UX2 && recipe?.id) saveServings(recipe.id, servings); }, [servings, recipe?.id]);
  const quota = useQuota();
  const [busy, setBusy] = useState(false);
  const [checked, setChecked] = useState<Set<number>>(new Set());
  // «في غلطة؟» (owner 6:45 AM): report a problem with this recipe; stored internally, never shown back.
  const [reportOpen, setReportOpen] = useState(false);
  const [reportText, setReportText] = useState('');
  const [reportBusy, setReportBusy] = useState(false);
  const { scrollY } = useScroll();
  const imgY = useTransform(scrollY, [0, 360], [0, 90]);
  const barOpacity = useTransform(scrollY, [230, 300], [0, 1]);
  useEffect(() => { if (recipe) hist.record(recipe); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [recipe?.id]);

  if (rec.detailState === 'loading') return <div aria-busy><Skeleton className="h-[360px] w-full" /><div className="space-y-4 p-6"><Skeleton className="h-10 w-2/3 rounded-full" /><Skeleton className="h-5 w-full rounded-full" /><Skeleton className="h-40 w-full rounded-card" /></div></div>;
  if (rec.detailState === 'error') return <div className="min-h-dvh"><StateView icon={TriangleAlert} tone="tomato" title={S.errors.generic.title} text={S.errors.generic.text} action={S.nav.back} onAction={() => nav(-1)} /></div>;
  if (!recipe) return <NotFound />; // one 404 screen everywhere (QA round 9): a missing dish is a missing page

  // exact photo only: the image helper falls back to a guess when the id has no match, so compare against a no-id lookup
  const exact = recipeImage(recipe) !== recipeImage({ name: recipe.name, dishType: recipe.dishType });
  const tip = UX2 ? (dishTip(recipe) ? RECIPE_COPY.tipPrefix + dishTip(recipe) : '') : recipe.tips[0] && recipe.tips[0].length <= 90 ? RECIPE_COPY.tipPrefix + recipe.tips[0] : '';
  const left = quota.remaining;
  const suggestAnother = async () => {
    if (left <= 0 || busy) return;
    setBusy(true);
    const out = await rec.another();
    setBusy(false);
    if (out.ok && out.recipes[0]) nav(`/recipe/${out.recipes[0].id}`, { replace: true });
  };
  const factor = servings / (recipe.servings || servings);
  // «بشروط» (owner rule, Ibrahim via main 2026-12-08): the reviewed conditions are shown only while the «صحي» filter is
  // on. With it off the dish page says nothing about health at all - not on the card, not in the ingredient list, not
  // above the steps. The words are the reviewed words, one for one; nothing is invented or summarised.
  const healthOn = HEALTHY_UI && prefs.healthy;
  const allConditions = healthOn ? conditionsOf(recipe.id) : [];
  const sheetConditions = healthOn ? conditionsForSheet(recipe.id, recipe.ingredients.map((i) => i.name)) : [];
  const stepConditions = healthOn ? methodConditions(recipe.id) : [];
  const condForIngredient = (name: string): string[] => (healthOn ? conditionsForIngredient(recipe.id, name).map((c) => c.text) : []);
  const groups = (t: string) => recipe.ingredients.map((ing, i) => ({ i, ing })).filter((x) => x.ing.ingredientType === t);
  const toggle = (i: number) => setChecked((c) => { const n = new Set(c); if (n.has(i)) n.delete(i); else n.add(i); return n; });
  const share = async () => {
    // main 2026-12-16 (Ibrahim via main): the dish leaves with the app link and a channel tag, through the phone's own
    // share sheet (WhatsApp is in it) or a copy on the desktop.
    const r = await shareDish(recipe.name, recipe.description);
    if (r === 'copied') pushToast(S.common.shareCopied);
  };
  const sendReport = async () => {
    const text = reportText.trim();
    if (!text || reportBusy) return;
    setReportBusy(true);
    try {
      await reportProblem({ recipeId: recipe.id ?? '', recipeName: recipe.name, text });
      pushToast(S.detail.reportDone); setReportOpen(false); setReportText('');
    } catch { pushToast(S.detail.reportFail); }
    setReportBusy(false);
  };
  return (
    <div className="pb-[130px]">
      <motion.div style={{ opacity: barOpacity }} className="pointer-events-none fixed inset-x-0 top-0 z-40 mx-auto flex h-16 max-w-[430px] items-center gap-2 border-b border-line bg-cream/95 px-4 backdrop-blur-md [&>*]:pointer-events-auto">
        <IconButton label={S.nav.back} onClick={() => nav(-1)}><ChevronRight size={24} aria-hidden /></IconButton>
        <span className="!pointer-events-none flex-1 truncate text-lg font-bold">{recipe.name}</span>
      </motion.div>
      <div className="relative h-[380px] overflow-hidden">
        <motion.div style={{ y: imgY }} className="absolute inset-x-0 -top-10 bottom-0">{exact ? <Photo src={recipeImage(recipe)} alt={recipe.name} layoutId={`photo-${recipe.id}`} className="h-full w-full" eager /> : <PotHero />}</motion.div>
        <div className="absolute inset-0 bg-gradient-to-b from-black/45 via-transparent to-transparent" />
        <span className="absolute bottom-[104px] start-4 rounded-full bg-gradient-to-b from-golden to-golden-600 px-4 py-1.5 text-[13.5px] font-black text-[#3b2a06] shadow-[0_4px_12px_rgba(0,0,0,0.25)]">{RECIPE_COPY.badge}</span>
        <div className="absolute inset-x-0 top-0 flex items-center justify-between px-4 pt-3">
          <IconButton label={S.nav.back} onClick={() => nav(-1)} className="bg-black/30 text-white backdrop-blur-sm"><ChevronRight size={24} aria-hidden /></IconButton>
          <div className="flex gap-2">
            <IconButton label={S.common.share} onClick={share} className="bg-black/30 text-white backdrop-blur-sm"><Share2 size={20} aria-hidden /></IconButton>
            <FavButton active={fav.isFav(recipe.id)} onClick={() => fav.toggle(recipe)} light />
          </div>
        </div>
      </div>
      <div className="relative -mt-8 rounded-t-[32px] bg-cream px-6 pt-8">
        {tip && <MascotCue moment="recipeTip" inline text={tip} className="absolute end-4 -top-[76px] z-10" />}
        <DemoBadge className="mb-3 border border-line text-ink-soft" />
        <h1 className="display text-[36px]">{recipe.name}</h1>
        {recipe.aiPrepared && <p className="mt-1 text-sm text-ink-soft">{HOME_COPY.dish.prepared}</p>}
        <DishStoryButton name={recipe.name} />
        {recipe.description ? <p className="mt-3 text-base leading-relaxed text-ink-soft">{recipe.description}</p> : null}
        <MetaRow recipe={recipe} servings={servings} className="mt-4 text-ink" />

        {allConditions.length > 0 && (
          <section className="mt-4 rounded-card border border-golden/40 bg-golden-100/60 p-4" aria-label={S.health.conditions}>
            <div className="flex items-center gap-2"><HealthBadge id={recipe.id} /><span className="text-base font-bold text-olive">{S.health.conditions}</span></div>
            {sheetConditions.length > 0 && <ul className="mt-2 space-y-1 text-base leading-relaxed text-ink">{sheetConditions.map((c) => <li key={`${c.code}-${c.text}`}>{c.text}</li>)}</ul>}
          </section>
        )}

        <section className="mt-8" aria-labelledby="sv"><h2 id="sv" className="sr-only">{S.detail.servings}</h2>
          <div className="flex items-center justify-between rounded-card border border-line bg-surface p-4">
            <div><p className="text-base font-bold">{recipe.pieces ? 'عدد القطع' : S.detail.servings}</p><p className="text-[15px] text-ink-soft">{UX2 ? 'الكميات بتتظبط على العدد' : S.detail.servingsNote}</p></div>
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
          <Group title={S.detail.have} items={groups('selected')} checked={checked} toggle={toggle} factor={factor} condOf={condForIngredient} />
          <Group title={S.detail.pantry} items={groups('pantry')} checked={checked} toggle={toggle} factor={factor} condOf={condForIngredient} />
          <Group title={S.detail.optional} items={groups('optional')} checked={checked} toggle={toggle} optional factor={factor} condOf={condForIngredient} />
        </section>

        <section className="mt-8" aria-labelledby="st">
          <h2 id="st" className="section-title mb-4">{S.detail.steps}</h2>
          {stepConditions.length > 0 && (
            <ul className="mb-4 rounded-card border border-golden/40 bg-golden-100/60 p-4 text-base leading-relaxed text-ink" aria-label={S.health.beforeSteps}>
              <li className="mb-1 font-bold text-olive">{S.health.beforeSteps}</li>
              {stepConditions.map((c) => <li key={`${c.code}-${c.text}`}>{c.text}</li>)}
            </ul>
          )}
          <ol className="space-y-6">
            {recipe.steps.map((s) => (
              <li key={s.order} className="flex gap-4">
                <span className="w-10 shrink-0 text-[40px] font-bold leading-none text-golden-600" aria-hidden>{s.order}</span>
                <div className="min-w-0 flex-1 pt-1">
                  <p className="text-lg leading-relaxed"><span className="sr-only">{`خطوة ${s.order}: `}</span>{UX2 ? scaleStepText(s.instruction, factor) : s.instruction}</p>
                  {s.durationMinutes ? <Pill className="mt-2 bg-olive-100 text-olive">{S.results.mins(s.durationMinutes)}</Pill> : null}
                  {s.timerSeconds ? <StepTimer seconds={s.timerSeconds} /> : null}
                </div>
              </li>
            ))}
          </ol>
          {recipe.tips.length > 0 && <div className="mt-8 rounded-card bg-golden-100 p-5"><h3 className="mb-1 font-bold text-olive">{S.detail.tips}</h3>{recipe.tips.map((t) => <p key={t} className="text-base leading-relaxed">{t}</p>)}</div>}
          {recipe.meatOptional && (
            <div className="mt-4 rounded-card bg-cream-200 p-5">
              <p className="text-base leading-relaxed"><span className="font-bold text-olive">{S.detail.meatOptional}: </span>{S.detail.meatOptionalNote}</p>
            </div>
          )}
        </section>
        {UX2 && <CompleteSpread dish={recipe} />}

        <div className="mt-10 flex flex-col items-center gap-1 pb-4 text-center">
          {rec.softError && !busy && <p role="alert" className="mb-2 w-full rounded-card border border-tomato/40 bg-tomato/10 px-4 py-3 text-base font-medium text-ink">{rec.softError}</p>}
          <button type="button" disabled={left <= 0 || busy} onClick={suggestAnother} className="touch min-h-12 px-4 text-base font-bold text-olive underline decoration-olive/40 underline-offset-4 disabled:opacity-50">{busy ? RECIPE_COPY.anotherBusy : RECIPE_COPY.another}</button>
          <p className="text-[15px] text-ink-soft" aria-live="polite">{left <= 0 ? RECIPE_COPY.none : left === 1 ? RECIPE_COPY.leftOne : RECIPE_COPY.left(left)}</p>
          <button type="button" onClick={() => setReportOpen(true)} className="touch mt-3 inline-flex min-h-11 items-center gap-2 px-4 text-[15px] font-bold text-ink-soft"><Flag size={16} aria-hidden />{S.detail.report}</button>
        </div>
      </div>
      <div className="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-[430px] bg-gradient-to-t from-cream via-cream/95 to-transparent px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-6">
        <Button size="lg" className="w-full rounded-[28px]" onClick={() => nav(`/cook/${recipe.id}`)}>{RECIPE_COPY.start}</Button>
      </div>
      <Sheet open={reportOpen} onClose={() => setReportOpen(false)} title={S.detail.reportTitle}>
        <div className="pb-2">
          <textarea value={reportText} onChange={(e) => setReportText(e.target.value.slice(0, 280))} rows={4} placeholder={S.detail.reportPlaceholder}
            className="w-full rounded-2xl border-[1.5px] border-line bg-surface p-4 text-[16px] leading-relaxed text-ink placeholder:text-ink-soft/70 focus:border-olive focus:outline-none" />
          <button type="button" disabled={!reportText.trim() || reportBusy} onClick={sendReport}
            className="touch mt-4 h-12 w-full rounded-full bg-olive text-[16px] font-bold text-cream disabled:opacity-50">{S.detail.reportSend}</button>
        </div>
      </Sheet>
    </div>
  );
}

/** Keyed by id so "suggest another" (same route, new id) starts with fresh servings and checked state. */
export default function RecipeDetail() {
  const { id = '' } = useParams();
  return <RecipeDetailInner key={id} />;
}
