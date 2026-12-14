import { HOME_COPY } from '../components/home/homeCopy';
import { useDishSafetyNote } from '../hooks/useDishCondition';
import { play } from '../components/ux2/sfx';
import { stepSeconds, shrinkPhoto } from '../components/ux2/cookTime';
import { useStore } from '../app/store';
import { pantryStore, recordHistory } from '../../services/storage';
import { recordCooked, savePhotoFreeingSpace, setPhoto } from '../components/daftar/daftarStore';
import { stoveCardImage } from '../mock/images';
import { Camera, Share2 } from 'lucide-react';
import { MascotCue } from '../components/mascot/MascotCue';
import { ownTip } from '../components/ux2/dishTip';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Button, IconButton } from '../components/ui/Button';
import { ConfirmDialog } from '../components/ui/Dialog';
import { TilePattern } from '../components/ui/TilePattern';
import { TimerRing, cue } from '../components/ui/TimerRing';
import { useStepTimer } from '../components/ux2/useStepTimer';
import { useFavorites } from '../hooks/useFavorites';
import { useRecipes } from '../hooks/useRecipes';
import NotFound from './NotFound';
import { RatingScreen } from '../components/rating/RatingScreen';
import { RATING_SCREEN } from '../components/rating/ratingFlag';
import { arNum, S, servingsFor } from '../strings/ar';
import { UX2 } from '../components/world/worldFlag';
import { loadServings, loadStep, saveServings, saveStep } from '../components/ux2/servings';
import { usePrefs, setPrefs } from '../components/ux2/prefs';
import { U } from '../components/ux2/copy';
import { timeLines, totalLine } from '../components/ux2/cookTime';
import { shareDishLink } from '../components/ux2/shareDish';
import { isDishLinkId } from './dishLinkId';
import { blip, hasArabicVoice, speak, stopSpeech, voicesReady } from '../components/ux2/sound';
import { scaleStepText } from '@/lib/recipe-engine/scaleQty';
import { cleanStep, splitStepSentences } from '../components/ux2/stepText';
import { isMissing } from '../components/ux2/ingredientStatus';
import { ingredientAmount } from '../components/ux2/ingredientLine';
import { conditionsForIngredient, conditionsForSheet, conditionsOf, methodConditions } from '@/lib/library/healthConditions';
import { HEALTHY_UI } from '@/lib/library/healthyGate';
import { pickHandArt } from '../components/cook/hands';
import '../components/cook/cook-fx.css';

/** One step: spot art on a cream tile (steam above it, a saffron glow under it while the step timer runs), the instruction, the timer. The art is decoration and never blocks cooking. */
function StepBlock({ text, seconds, cueSlot, timer }: { text: string; seconds?: number; cueSlot?: React.ReactNode; timer: ReturnType<typeof useStepTimer> }) {
  const cd = timer;
  const ringRef = useRef<HTMLDivElement>(null);
  const art = pickHandArt(text);
  return (
    /* main 2026-12-05: the step text used to live in its own bounded scroller (min-h-[120px] flex-1 overflow-y-auto),
       so any instruction longer than about two lines was cut mid-line behind the box edge and the «التايمر تحت» pill sat
       on the cut line. 2,450 of the library's 3,284 steps are longer than 34 characters, so that was most of cook mode.
       The step now takes the height it needs and the page scrolls instead; the pill and the ring follow it in flow. */
    <div className="flex w-full flex-col" style={{ paddingBottom: seconds ? 108 : 84 }}>
      <div className="w-full pb-1">
      {/* main 2026-12-04: the cook-step mascot floats in the art row, opposite the hand art, so it can never sit on the
          «المكونات» pill, the step text or the ingredient chips. */}
      <div className={`flex w-full items-start justify-between gap-2 ${seconds && text.length > 200 ? 'hidden' : text.length > 240 ? 'mb-1 mt-0' : 'mb-3 mt-1'}`}>
        <div className={`relative ${text.length > 240 ? 'h-[52px] w-[52px]' : 'h-[72px] w-[72px]'}`} aria-hidden>
          <div className="flex h-full w-full items-center justify-center rounded-2xl bg-cream p-2"><svg viewBox="0 0 48 48" width={text.length > 240 ? 40 : 56} height={text.length > 240 ? 40 : 56} focusable="false"><use href={`/art/cook/hands-sprite.svg#${art}`} /></svg></div>
          <div className={`cookFX !top-0 ${cd.running ? 'is-on' : ''}`} data-testid="cookfx"><span className="steamFX"><i /><i /><i /></span><span className="flameFX" /></div>
        </div>
        {/* main 2026-12-05: the cook-step mascot was hidden whenever the step had a timer (`seconds ? null : cueSlot`),
            which is why QA saw it on eg-001/wd-001/af-006/tb-026 and not on ar-023/lt-001/mt-004: those three open on a
            step whose text carries a duration. It lives in the art row opposite the hand art, and the timer pill and
            ring sit below the scroller, so it can be shown in both cases. */}
        {cueSlot}
      </div>
      {/* owner 2026-12-05 (via main, two screenshots): no dark panel/frame around the step text and its ingredient chips; the chips keep their own darker fill. */}
      <div className="relative">
        {/* Ibrahim via main 2026-12-07 (9:04pm): one shape for every step, not one per length - the text is right aligned
            (RTL) in a short measure at a size a cook can read standing at the stove, the same 22px on a narrow phone and
            24px above it. The four sizes the length used to pick are gone. */}
        {/* Ibrahim via main 2026-12-07: short sentences with room to breathe - one line of text per sentence, a clear gap between
            them, and a measure a cook can follow standing up. Never one solid block. */}
        <p className="relative flex max-w-[30ch] flex-col gap-2 text-start font-medium text-[1.375rem] leading-[1.5] [text-wrap:pretty] min-[361px]:text-[1.5rem]">{splitStepSentences(text).map((line, k) => <span key={k} className="block">{line}</span>)}</p>
        {/* Ibrahim via main 2026-12-08 (12:23am): no ingredients under a step at all. The step screen is the steps; the amounts
            live in the «المكونات» pill at the top and open only if the cook asks. The chip list is gone from this screen. */}
      </div>
      {/* main 2026-12-04: a half circle above the nav bar read as broken, so the ring is sized to sit whole above the bar
          at 360 and at 412 (it was 150/200 and the bottom of it fell under the bar at both widths). */}
      {/* Owner ruling (via main 2026-12-04): the ring belongs below the step content, where he feels it. The scroller
          reaches it, and a small «التايمر تحت» pill above it makes it obvious there is a timer down there. */}
      </div>
      {seconds ? (
        /* Ibrahim via main 2026-12-07 (9:28pm): the timer is one short row that rides above the bottom bar - «المؤقت», a
           compact ring and its buttons side by side, never a tall block that eats the step's room. */
        <div ref={ringRef} className="mt-3 -mx-4 flex w-[calc(100%+2rem)] shrink-0 items-center justify-center gap-3 rounded-2xl border border-cream/15 bg-[rgba(35,34,27,0.6)] px-3 py-1">
          {/* Ibrahim via main 2026-12-08 (12:55am): the strip is quieter - the word «المؤقت» is gone, so the ring and the
              one button are what the eye lands on. The ring stays and counts down, and the reset arrow only appears once
              the timer has been started (see TimerRing). */}
          <TimerRing cd={cd} size={window.innerWidth <= 360 ? 74 : 84} stroke={window.innerWidth <= 360 ? 5 : 6} light compact />
        </div>
      ) : null}
    </div>
  );
}
export default function Cooking() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const { getById } = useRecipes();
  const prefs = usePrefs();
  const [arVoice, setArVoice] = useState(hasArabicVoice());
  useEffect(() => voicesReady(() => setArVoice(hasArabicVoice())), []);
  const fav = useFavorites();
  const recipe = getById(id);
  // the reviewed condition, from tags.json - never from a copy inside the app (main 2026-12-06)
  // main 2026-12-06: the safety note shows here too, whatever the verdict says
  const cookSafety = useDishSafetyNote(recipe?.id);
  // the step the cook was on, restored from this session (Ibrahim via main 2026-12-08): a refresh used to drop them
  // back to step one while the timer kept counting
  const [i, setI] = useState(() => { const s = loadStep(recipe?.id); return s ? Math.min(s.i, recipe?.steps.length ?? 0) : 0; });
  /** main 2026-12-04: cook mode opens on a preview step (photo, time, difficulty, servings, ingredients) instead of step 1.
   *  Same screen, one step earlier: no new route and no modal. «يلا نطبخ» advances to step 1. */
  const [started, setStarted] = useState(() => loadStep(recipe?.id)?.started ?? false);
  const [servPick, setServPick] = useState<number | null>(null);
  const [dir, setDir] = useState(1);
  const [exit, setExit] = useState(false);
  const total = recipe?.steps.length ?? 0;
  const done = i >= total;
  useEffect(() => { if (recipe?.id) saveStep(recipe.id, { i, started }); }, [recipe?.id, i, started]);
  const [ratingDismissed, setRatingDismissed] = useState(false);
  const [ratingEligible] = useState(() => RATING_SCREEN); // every finished dish (2026-12-04); was once per 7 days
  // Owner 2026-12-05 (voice note): the stars open by themselves the moment the finish screen is reached - there is no
  // «كمّل» and no «قيّم الأكلة» button any more, and closing the stars leaves the finish screen with its photo button.
  const ratingPending = done && ratingEligible && !ratingDismissed;
  const showRating = ratingPending;
  const [ingOpen, setIngOpen] = useState(false);
  const [prevIngOpen, setPrevIngOpen] = useState(false); // the preview's own «المكونات» pill, collapsed by default
  const st = useStore(); const recorded = useRef<string | null>(null); const [photoState, setPhotoState] = useState<'' | 'saved' | 'fail' | 'art' | 'full'>('');
  const [freedPhotos, setFreedPhotos] = useState(0);
  const pendingPhoto = useRef<string | null>(null);
  // UX2: the screen stays awake while cooking mode is open (released on leaving, and taken again when the tab comes back)
  useEffect(() => {
    if (!UX2 || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null; let off = false;
    const take = () => { navigator.wakeLock.request('screen').then((l) => { if (off) void l.release(); else lock = l; }).catch(() => { /* denied: the screen may dim, cooking still works */ }); };
    const vis = () => { if (document.visibilityState === 'visible') take(); };
    take(); document.addEventListener('visibilitychange', vis);
    return () => { off = true; document.removeEventListener('visibilitychange', vis); void lock?.release(); };
  }, []);
  // a finished cook goes in the notebook and recent recipes once, and the picks are released (the steps screen used to skip this)
  useEffect(() => {
    if (!UX2) return;
    if (!done) { recorded.current = null; return; }
    if (!recipe?.id || recorded.current === recipe.id) return;
    recorded.current = recipe.id;
    st.set({ selection: [], lastSelection: st.selection.length ? st.selection : st.lastSelection });
    recordHistory(recipe);
    recordCooked({ id: recipe.id, name: recipe.name, img: stoveCardImage({ inventedBy: recipe.inventedBy, name: recipe.name, dishType: recipe.dishType, id: recipe.id, ingredients: recipe.ingredients.map((x) => ({ name: x.name })) }) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done, recipe?.id]);
  const go = (d: number) => { const n = Math.min(total, Math.max(0, i + d)); if (n === i) return; if (UX2) blip(n >= total ? 'done' : 'step'); setDir(d); setI(n); if ('vibrate' in navigator) navigator.vibrate(10); };
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'ArrowLeft') go(1); if (e.key === 'ArrowRight') go(-1); if (e.key === 'Escape') setExit(true); };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  });
  // Hooks first, early returns after (owner bug 2026-12-04: going back from the steps screen to Home went white).
  // The recipe comes from the store, and leaving the scene resets the store while this page is still animating out,
  // so `recipe` can become undefined on a later render. With the two speech effects below the `if (!recipe)` return,
  // that render called two fewer hooks and React threw #300 and unmounted the whole tree.
  // Ibrahim via main 2026-12-07: the count on this dish is the one chosen here, else the one saved for this dish, else the
  // count the recipe is written for. The app-wide count used to sit between them, so every dish opened on «فردين».
  const factorC = recipe && UX2 ? (servPick ?? loadServings(recipe.id ?? '') ?? recipe.servings) / (recipe.servings || 1) : 1;
  const shownServings = recipe ? Math.max(1, Math.round((recipe.servings || 1) * factorC)) : 1;
  const missingAdds = ((recipe as { optionalAdditions?: string[]; matchStatus?: string } | undefined)?.matchStatus === 'needs_small_addition'
    ? (recipe as { optionalAdditions?: string[] }).optionalAdditions ?? []
    : []);
  const step = recipe?.steps[i];
  // QA 2026-12-04: the timer used to live inside the step block, so leaving the step threw it away. It is held per
  // step here, above the early returns, so it keeps counting while the cook reads another step.
  const timerSeconds = step?.timerSeconds ?? (UX2 ? stepSeconds(step?.instruction ?? '') || undefined : undefined);
  const timer = useStepTimer(recipe?.id ?? '', i, timerSeconds ?? 0, cue);
  /** Ibrahim via main 2026-12-07: one shape, and it is the one that shipped - the step text in short sentences, the amounts in the
   *  same chip list as always. The procedural parentheses and the thermometer are cleaned at render time for the whole library. */
  const cookRaw = step?.instruction ?? '';
  const cookStepText = UX2 ? scaleStepText(cleanStep(cookRaw, recipe?.ingredients ?? []), factorC) : scaleStepText(cookRaw, factorC);
  const spoken = step ? scaleStepText(step.instruction, factorC) : '';
  useEffect(() => { if (UX2 && prefs.voice && arVoice && spoken) speak(spoken); else stopSpeech(); }, [spoken, prefs.voice, arVoice]);
  useEffect(() => () => stopSpeech(), []);
  /** Share this dish: the public /d/<id> page, so whoever gets the link opens the dish itself (src=share marks it a share).
   *  Native sheet where the phone has one, clipboard where it does not. Only real library ids have a page to point at. */
  const shareDish = async () => {
    if (!recipe || !isDishLinkId(recipe.id)) return;
    const out = await shareDishLink(recipe.id ?? '', recipe.name, window.location.origin, {
      share: typeof navigator !== 'undefined' && navigator.share ? (d) => navigator.share(d) : undefined,
      copy: typeof navigator !== 'undefined' && navigator.clipboard ? (t) => navigator.clipboard.writeText(t) : undefined,
    });
    if (out === 'copied') st.pushToast(S.common.shareCopied);
    else if (out === 'failed') st.pushToast(S.toast.genFailed);
  };
  // main 2026-12-10 (Ibrahim): one world on every screen - the cook screen shows the same health block as the classic dish
  // page: the verdict, the condition lines under the ingredients, and the method conditions above the steps. Gated on the
  // «صحي» filter exactly as the classic page is (owner rule 2026-12-08: with the filter off a dish page says nothing about
  // health at all - not the badge, not the ingredient lines, not the steps).
  const healthOn = HEALTHY_UI && !!st.prefs?.healthy;
  const dishConditions = healthOn && recipe ? conditionsOf(recipe.id) : [];
  const sheetConditions = healthOn && recipe ? conditionsForSheet(recipe.id, recipe.ingredients.map((x) => x.name)) : [];
  const stepConditions = healthOn && recipe ? methodConditions(recipe.id) : [];
  const condForIngredient = (name: string) => (healthOn && recipe ? conditionsForIngredient(recipe.id, name).map((c) => c.text) : []);
  if (!recipe) return <NotFound />; // one 404 screen everywhere (QA round 9): a missing dish is a missing page
  if (!step && !done) return null; // done: last step passed, step is undefined but the finish screen must still render
  return (
    <div className="relative flex h-dvh flex-col overflow-hidden bg-olive text-cream">
      {UX2 && <><img src="/art/scene/scene-stove-2x.webp" alt="" aria-hidden draggable={false} className="pointer-events-none absolute inset-0 h-full w-full object-cover" /><div aria-hidden className="pointer-events-none absolute inset-0" style={{ background: 'linear-gradient(rgba(38,18,4,.78), rgba(38,18,4,.7) 55%, rgba(38,18,4,.82))' }} /></>}
      <div className="pointer-events-none absolute inset-y-0 start-0 w-12 overflow-hidden" style={{ maskImage: 'linear-gradient(to right, black, transparent)', WebkitMaskImage: 'linear-gradient(to right, black, transparent)' }} aria-hidden><TilePattern id="cook-tile" opacity={0.06} size={64} /></div>
      <header className={`relative z-10 px-4 pt-3${done && showRating ? ' hidden' : ''}`}>
        {/* interface review 2026-12-04: the dish name was truncated to «فلفل ش…» between the counter and «المكونات».
            Two rows now: the title owns its line at 17/700, then the step counter and the ingredients pill. */}
        <div className="flex items-center gap-2">
          {/* QA round 9 (via main 2026-12-05): cooking is over on the rating and summary screens and the dish is already in
              the notebook, so X leaves straight away - «تخرج من الطبخ؟» only makes sense mid-cook. */}
          <IconButton label={S.cook.exit} onClick={() => (done ? (UX2 ? nav('/stove', { replace: true }) : nav(`/recipe/${recipe.id}`, { replace: true })) : setExit(true))} className="text-cream hover:bg-cream/10"><X size={24} aria-hidden /></IconButton>
          {/* one share control, right beside close in the top bar (QA 2026-12-04: the one beside the preview title read as a stray glyph on the name) */}
          {isDishLinkId(recipe.id) && <IconButton label={S.common.share} onClick={() => void shareDish()} className="text-cream hover:bg-cream/10"><Share2 size={22} aria-hidden /></IconButton>}
          {/* main 2026-12-05: a dish opened from المفضلة or from a /d/<id> link lands on this page, so it has to be
              favouritable here too, with the same label and the same store as the sheet's heart. */}
          <button type="button" aria-pressed={fav.isFav(recipe.id)} aria-label={S.favorites.title} onClick={() => fav.toggle(recipe)}
            className={`touch flex h-11 w-11 items-center justify-center rounded-full text-[1.5rem] leading-none ${fav.isFav(recipe.id) ? 'text-golden' : 'text-cream'}`}>{fav.isFav(recipe.id) ? '♥' : '♡'}</button>
          {/* owner via main 2026-12-05: no dish name in the cook header; «المكونات» takes its place. */}
          {UX2 ? <span className="flex-1" aria-hidden /> : <h1 className="flex-1 text-[1.0625rem] font-bold leading-tight text-cream">{started ? recipe.name : ''}{recipe.aiPrepared && <span className="ms-2 text-xs font-normal text-cream/60">· {HOME_COPY.dish.prepared}</span>}</h1>}
          {UX2 && started && <button type="button" aria-expanded={ingOpen} onClick={() => { setIngOpen((o) => !o); if (UX2) blip('step'); }} className="touch rounded-full border border-cream/40 px-3 text-sm text-cream/80">{S.detail.ingredients}</button>}
          {UX2 && arVoice && <button type="button" aria-pressed={prefs.voice} onClick={() => setPrefs({ voice: !prefs.voice })} className={`touch rounded-full border px-3 text-sm ${prefs.voice ? 'border-golden bg-golden/20 text-golden' : 'border-cream/40 text-cream/80'}`}>{prefs.voice ? U.cook.stopSpeak : U.cook.speak}</button>}
          {/* the share link (main 2026-12-04): production had sharing and the UX2 cook screen lost it. Small control next to
              the title, native sheet with a copy fallback, and the URL is the public dish page so a friend opens the dish. */}
        </div>
        {started && <div className="mt-0 flex gap-1.5 px-2" role="progressbar" aria-label={S.cook.progress} aria-valuemin={0} aria-valuemax={total} aria-valuenow={Math.min(i + 1, total)}>
          {Array.from({ length: total }, (_, k) => <span key={k} className="h-1.5 flex-1 overflow-hidden rounded-full bg-cream/20"><motion.span className="block h-full origin-right rounded-full bg-golden" initial={false} animate={{ scaleX: k <= i ? 1 : 0 }} transition={{ duration: 0.3, ease: 'easeOut' }} /></span>)}
        </div>}
      </header>
      {done && showRating ? (
        <RatingScreen onClose={() => setRatingDismissed(true)} dishId={recipe?.id} dishName={recipe?.name} />
      ) : (
      <div className={`relative flex min-h-0 flex-1 flex-col overflow-y-auto overflow-x-hidden px-8 ${done ? '' : 'pb-[calc(env(safe-area-inset-bottom)+24px)]'}`}>
        <AnimatePresence mode="wait" custom={dir} initial={false}>
          {!started ? (
            <motion.div key="preview" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.25 }} className="flex min-h-full flex-1 flex-col pb-2">
              <img src={stoveCardImage(recipe)} alt="" aria-hidden draggable={false} className="h-32 w-full rounded-[20px] object-cover" />
              {/* the share control sits with the dish's own title, where a cook looks when she wants to send the dish on */}
              <div className="mt-4">
                <h2 className="display text-[1.75rem] leading-tight">{recipe.name}</h2>
              </div>
              <p className="mt-1 text-base text-cream/80">{[...timeLines(recipe), totalLine(recipe), S.results.difficulty[recipe.difficulty]].filter(Boolean).join(' · ')}</p>
              {/* main 2026-12-05: /cook is where a shared /d/<id> link lands, and it was the one dish screen without the
                  description. Same text, same guard as the detail screen (nothing rendered when there is no description). */}
              {recipe.description ? <p data-testid="cook-desc" className="mt-2 text-base leading-relaxed text-cream/75">{recipe.description}</p> : null}
              {/* Ibrahim via main 2026-12-06: the condition note is no longer shown on any dish page (data field and healthy tags untouched) */}
              {cookSafety ? <p data-testid="safety-note" className="mt-2 rounded-lg border border-[#E8B24A] bg-[#3A2A0E] px-3 py-2 text-[15px] font-bold leading-relaxed text-[#FFD98A]">{cookSafety}</p> : null}
              {/* Ibrahim via main 2026-12-07: every tap on + or - is saved for this dish straight away, so a reload keeps
                  the count the cook set (it used to be saved only on the way out, and a reload brought back the old number). */}
              <div className="mt-4 flex items-center justify-between rounded-full border border-cream/25 ps-4 pe-1 py-1">
                <span className="text-base text-cream/90">{servingsFor(recipe, shownServings)}</span>
                <span className="flex items-center gap-1">
                  <button type="button" aria-label={S.common.more} onClick={() => { const x = Math.min(12, shownServings + 1); setServPick(x); saveServings(recipe.id ?? '', x); st.set({ servings: x }); }} className="touch flex h-11 w-11 items-center justify-center rounded-full border-2 border-golden/70 text-xl font-bold text-golden">+</button>
                  <button type="button" aria-label={S.common.fewer} onClick={() => { const x = Math.max(1, shownServings - 1); setServPick(x); saveServings(recipe.id ?? '', x); st.set({ servings: x }); }} className="touch flex h-11 w-11 items-center justify-center rounded-full border-2 border-golden/70 text-xl font-bold text-golden">−</button>
                </span>
              </div>
              {/* owner 2026-12-04: the ingredient list is gone from the preview - the cook sees it once «يلا نطبخ» opens the
                  flow (the «المكونات» pill and each step's own ingredients). The preview keeps the tip card, right under the
                  servings row, and nothing sits under the nav bar on a short screen. */}
              {ownTip(recipe) !== '' && (
                <div className="mt-4 shrink-0 rounded-card bg-golden-100 p-4" data-testid="cook-tip">
                  <h3 className="mb-1 font-bold text-olive">{S.detail.tips}</h3>
                  <p className="text-base leading-relaxed text-ink">{ownTip(recipe)}</p>
                </div>
              )}
              {/* ingredients restored on the preview (owner via main 2026-12-04): collapsed behind the «المكونات» pill, the same
                  single-column rows as the cook-flow dialog, inside the normal scroll so nothing sits under the sticky bar. */}
              <button type="button" aria-expanded={prevIngOpen} data-testid="preview-ing-pill" onClick={() => setPrevIngOpen((o) => !o)} className="touch mt-4 flex min-h-14 w-full shrink-0 items-center justify-between gap-3 rounded-2xl border border-cream/50 bg-cream/15 px-4 text-lg font-bold text-cream active:bg-cream/25">
                <span>{prevIngOpen ? 'إخفاء المكونات' : `اعرض المكونات (${recipe.ingredients.length.toLocaleString('ar-EG-u-nu-latn')})`}</span>
                <svg aria-hidden viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 text-golden transition-transform ${prevIngOpen ? 'rotate-180' : ''}`}><path d="M6 9l6 6 6-6" /></svg>
              {dishConditions.length > 0 && (
                <section className="mt-3 rounded-2xl border border-golden/50 bg-cream/10 p-3" aria-label={S.health.conditions} data-testid="cook-health">
                  <div className="flex items-center gap-2"><span className="rounded-full bg-golden-100 px-2 py-0.5 text-sm font-black text-ink">{S.health.badge}</span><span className="text-base font-bold text-golden">{S.health.conditions}</span></div>
                  {sheetConditions.length > 0 && <ul className="mt-2 space-y-1 text-base leading-relaxed text-cream/90">{sheetConditions.map((c) => <li key={`${c.code}-${c.text}`}>{c.text}</li>)}</ul>}
                </section>
              )}
              </button>
              {prevIngOpen && (
                <div data-testid="preview-ing-list" className="shrink-0">
                  {/* Ibrahim via main 2026-12-07 (9:10pm): one plain list of every ingredient, and what he does not have at the
                      end under a small «ناقص» heading - no «عندك» / «أساسيات» / «اختياري» groups. */}
                  {(() => {
                    const sel = new Set(st.selection.map((x) => x.id)), pan = new Set(pantryStore.load());
                    const rows = recipe.ingredients.map((ing, k) => ({ ing, k }));
                    // nothing picked in the fridge = nothing to call missing: the list stays one block (Ibrahim's own rule
                    // for the stove sheet, 2026-12-07 8:35pm, applied to the same shape here)
                    const miss = sel.size ? rows.filter((r) => isMissing(r.ing.name, sel, pan)) : [];
                    const have = rows.filter((r) => !miss.includes(r));
                    const row = (r: { ing: (typeof recipe.ingredients)[number]; k: number }) => (
                      <li key={r.k} className="flex min-h-12 flex-wrap items-center justify-between gap-x-3 gap-y-0.5 border-b border-cream/10 px-4 py-2 text-cream last:border-0">
                        <span className="text-base">{r.ing.name}{r.ing.optional ? <span className="ms-2 text-sm text-cream/60">· {S.detail.optionalBadge}</span> : null}{condForIngredient(r.ing.name).map((t) => <span key={t} className="mt-1 block text-sm font-bold text-golden" data-testid="ing-condition">{t}</span>)}</span>
                        <span className="shrink-0 text-base font-bold text-golden">{ingredientAmount(r.ing, factorC)}</span>
                      </li>
                    );
                    return (
                      <>
                        <ul className="mt-3 overflow-hidden rounded-2xl border border-cream/20 bg-olive/90">{have.map(row)}</ul>
                        {miss.length ? (
                          <div className="mt-4">
                            <h3 className="mb-2 text-sm font-bold text-golden">{U.stove.missing}</h3>
                            <ul className="overflow-hidden rounded-2xl border border-cream/20 bg-olive/90">{miss.map(row)}</ul>
                          </div>
                        ) : null}
                      </>
                    );
                  })()}
                </div>
              )}
              {missingAdds.length > 0 && <p className="mt-3 text-sm font-bold text-golden">{U.cook.missing}: {missingAdds.join('، ')}</p>}
              <div aria-hidden className="h-6 shrink-0" />
            </motion.div>
          ) : done ? (
            <motion.div key="done" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.5 }} className="my-auto flex w-full flex-col items-center justify-center py-4 text-center">
              <motion.div animate={{ scale: [1, 1.04, 1] }} transition={{ duration: 3.6, repeat: Infinity, ease: 'easeInOut' }} className="mb-4 flex h-24 w-24 shrink-0 items-center justify-center rounded-full border-2 border-golden/70"><span className="flex h-16 w-16 items-center justify-center rounded-full bg-golden/90 text-goldink"><svg viewBox="0 0 14 14" width="32" height="32" aria-hidden className="m-check-draw"><path d="M3 7.5 L6 10 L11 4" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg></span></motion.div>
              <MascotCue moment="cookDone" className="mb-2 shrink-0" />
              <h1 className="display text-[2.5rem] leading-tight">{S.cook.done}</h1>
              <p className="mt-2 text-lg text-cream/80">{S.cook.doneText}</p>
              <div className="mt-6 flex w-full shrink-0 flex-col gap-2.5">
                {UX2 && (
                  <label className="touch inline-flex min-h-14 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-golden px-5 py-2.5 text-lg font-bold leading-tight text-goldink">
                    <Camera size={22} aria-hidden />{photoState === 'saved' ? 'الصورة اتحفظت في أكلاتي' : 'صوّر أكلتك وخلّيها في أكلاتي'}
                    <input type="file" accept="image/*" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (!f || !recipe.id) return; shrinkPhoto(f).then((d) => { pendingPhoto.current = d; const r = setPhoto(recipe.id!, d); setPhotoState(r === 'ok' ? 'saved' : r === 'full' ? 'full' : 'fail'); if (r === 'ok') play('save'); }).catch(() => setPhotoState(/^image\//.test(f.type) || /\.(heic|heif|avif|webp|png|jpe?g)$/i.test(f.name) ? 'art' : 'fail')); e.target.value = ''; }} />
                  </label>
                )}
                {photoState === 'art' && <p className="text-base text-cream/80" role="status">الصورة دي مش بتفتح عندنا، جرّب صورة تانية.</p>}
                {photoState === 'saved' && freedPhotos > 0 && <p className="text-base text-cream/80" role="status">فضّينا {freedPhotos} صورة قديمة عشان صورتك تتحفظ.</p>}
                {photoState === 'full' && (
                  <div className="rounded-2xl border border-golden/50 p-3 text-base text-cream/90" role="status">
                    مساحة الصور على الجهاز اتملّت. لو عايز، نفضّي صور أكلات قديمة ونسيب الأكلة دي؟
                    <button type="button" className="touch mt-2 min-h-11 rounded-full border-2 border-golden/70 px-4 font-bold text-golden"
                      onClick={() => { const pending = pendingPhoto.current; if (!pending) return; const r = savePhotoFreeingSpace(recipe.id!, pending); setFreedPhotos(r.removed); setPhotoState(r.result === 'ok' ? 'saved' : r.result === 'full' ? 'full' : 'fail'); if (r.result === 'ok') play('save'); }}>فضّي مساحة</button>
                  </div>
                )}
                {photoState === 'fail' && <p className="text-base text-cream/80" role="status">مقدرناش نحفظ الصورة. جرّب تاني.</p>}
              </div>
            </motion.div>
          ) : (
            <motion.div key={i} drag="x" dragConstraints={{ left: 0, right: 0 }} dragElastic={0.25} onDragEnd={(_, info) => { if (info.offset.x < -70) go(1); else if (info.offset.x > 70) go(-1); }}
              custom={dir} initial={{ opacity: 0, x: dir * -60 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: dir * 60 }} transition={{ duration: 0.22 }} className={`relative flex min-h-0 flex-1 touch-pan-y flex-col ${cookStepText.length <= 120 && !timerSeconds ? 'justify-center' : 'justify-start'} pb-2 pt-2`}>
              <span aria-hidden className="pointer-events-none absolute -end-4 top-4 select-none text-[260px] font-bold leading-none text-cream/[0.07]">{step?.order}</span>
              {stepConditions.length > 0 && (
                <ul className="mb-3 rounded-2xl border border-golden/50 bg-cream/10 p-3 text-base leading-relaxed text-cream/90" aria-label={S.health.beforeSteps} data-testid="cook-method-conditions">
                  <li className="mb-1 font-bold text-golden">{S.health.beforeSteps}</li>
                  {stepConditions.map((c) => <li key={`${c.code}-${c.text}`}>{c.text}</li>)}
                </ul>
              )}
              <StepBlock key={i} text={cookStepText} seconds={timerSeconds} timer={timer} cueSlot={UX2 ? <MascotCue key={i} moment="cookStep" /> : undefined} />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      )}
      {UX2 && ingOpen && (
        <div className="absolute inset-0 z-30 flex flex-col bg-olive/97 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label={S.detail.ingredients}>
          <header className="flex items-center gap-2 px-4 pt-3">
            <IconButton label={S.common.close} onClick={() => setIngOpen(false)} className="text-cream hover:bg-cream/10"><X size={24} aria-hidden /></IconButton>
            <h2 className="flex-1 text-lg font-bold text-cream">{S.detail.ingredients}</h2>
            <span className="text-sm text-cream/70">الكميات على {arNum(shownServings)}</span>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-[max(24px,env(safe-area-inset-bottom))] pt-3">
            {/* Ibrahim via main 2026-12-07 (9:10pm): the same one plain list here, with «ناقص» at the end. */}
            {(() => {
              const sel = new Set(st.selection.map((x) => x.id)), pan = new Set(pantryStore.load());
              const rows = recipe.ingredients.map((ing, k) => ({ ing, k }));
              const miss = sel.size ? rows.filter((r) => isMissing(r.ing.name, sel, pan)) : [];
              const have = rows.filter((r) => !miss.includes(r));
              const row = (r: { ing: (typeof recipe.ingredients)[number]; k: number }) => (
                <li key={r.k} className="flex min-h-12 flex-wrap items-center justify-between gap-x-3 gap-y-0.5 border-b border-cream/10 px-4 py-2 text-cream last:border-0">
                  <span className="text-base">{r.ing.name}{r.ing.optional ? <span className="ms-2 text-sm text-cream/60">· {S.detail.optionalBadge}</span> : null}{condForIngredient(r.ing.name).map((t) => <span key={t} className="mt-1 block text-sm font-bold text-golden" data-testid="ing-condition">{t}</span>)}</span>
                  <span className="shrink-0 text-base font-bold text-golden">{ingredientAmount(r.ing, factorC)}</span>
                </li>
              );
              return (
                <>
                  <ul className="overflow-hidden rounded-2xl border border-cream/20 bg-cream/[0.06]">{have.map(row)}</ul>
                  {miss.length ? (
                    <div className="mb-5 mt-4">
                      <h3 className="mb-2 text-sm font-bold text-golden">{U.stove.missing}</h3>
                      <ul className="overflow-hidden rounded-2xl border border-cream/20 bg-cream/[0.06]">{miss.map(row)}</ul>
                    </div>
                  ) : null}
                </>
              );
            })()}
          </div>
        </div>
      )}
      {!done && (
        /* main 2026-12-04: the nav bar is its own row, fixed to the bottom of the column, on the safe area. One row, two
           buttons, a real gap, and nothing else in it. A long label used to overflow its pill and paint over its neighbour. */
        <footer className="relative z-10 flex w-full shrink-0 gap-2 border-t border-cream/10 bg-olive/85 px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-3 backdrop-blur-sm">
          {started ? (
            <>
              <Button variant="outlineLight" size="lg" className="min-w-0 flex-1 !h-auto !min-h-14 !px-2 !py-2 leading-tight" disabled={i === 0} onClick={() => go(-1)}><ChevronRight size={20} aria-hidden />{S.cook.prev}</Button>
              <Button variant="golden" size="lg" className="min-w-0 flex-1 !h-auto !min-h-14 !px-2 !py-2 leading-tight" onClick={() => go(1)}>{i === total - 1 ? S.cook.finishCta : S.cook.next}<ChevronLeft size={20} aria-hidden /></Button>
            </>
          ) : (
            <Button variant="golden" size="lg" className="w-full" onClick={() => { saveServings(recipe.id ?? '', shownServings); st.set({ servings: shownServings }); setStarted(true); }}>{U.cook.start}</Button>
          )}
        </footer>
      )}
      <ConfirmDialog open={exit} title={S.cook.exitTitle} text={S.cook.exitText} confirmLabel={S.cook.leave} cancelLabel={S.cook.stay} danger onConfirm={() => (UX2 ? nav(-1) : nav(`/recipe/${recipe.id}`, { replace: true }))} onClose={() => setExit(false)} />
    </div>
  );
}
