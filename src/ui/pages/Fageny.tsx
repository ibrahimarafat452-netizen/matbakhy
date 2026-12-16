import { UX2 } from '../components/world/worldFlag';
import { pushRecent } from '../hooks/recentDishes';
import { play } from '../components/ux2/sfx';
import { pickLibraryRecipe } from '../components/ux2/pickDish';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { generateRecipes } from '@/lib/api/client';
import type { Recipe } from '@/lib/recipe-engine/schema';
import { goCook } from '../components/ux2/goCook';
import { U } from '../components/ux2/copy';
import { Button } from '../components/ui/Button';
import { cacheRecipes, type StoredRecipe } from '@/services/storage';
import { useStore } from '../app/store';
import { FAGENY } from '../components/fageny/fagenyFlag';
import { ContextBar } from '../components/world/ContextBar';
import { WORLD } from '../components/world/worldFlag';
import { markKind } from '../components/fageny/fagenyStore';
import { catalogByName, loadLibrary, type LibDish } from '../components/play/library';
import { stoveCardImage } from '../mock/images';
import { S } from '../strings/ar';
import { useCover } from '../components/daftar/useCover';
import '../components/fageny/fageny.css';

/** «فاجئني» gacha moment (designer spec 2026-12-02): tap the cloche -> anticipation -> reveal -> cook or replay.
 *  50/50 library dish vs shamshon invention (never two inventions in a row, localStorage). Inventions fire the
 *  invent API at tap time and count within the daily AI quota; any invent failure falls back to a library dish -
 *  the moment never dies and no raw error reaches the user. */
type Phase = 'idle' | 'anticipate' | 'reveal';
type Outcome = { kind: 'library'; dish: LibDish; recipe?: Recipe } | { kind: 'fantasy'; recipe: Recipe };

// deterministic spark field (purity rule): 14 sparks around the cloche/plate
const SPARKS = Array.from({ length: 14 }, (_, i) => ({
  left: 30 + ((i * 197 + 41) % 45), top: 42 + ((i * 131 + 19) % 22), delay: ((i * 83 + 7) % 90) / 100,
}));

export default function Fageny() {
  const nav = useNavigate();
  const st = useStore();
  const [phase, setPhase] = useState<Phase>('idle');
  const { ref: coverRef, g: cg } = useCover(822, 1461);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const timers = useRef<number[]>([]);
  useEffect(() => () => { for (const t of timers.current) window.clearTimeout(t); }, []);
  useEffect(() => { if (!FAGENY) nav('/', { replace: true }); }, [nav]);

  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)); };

  const libraryDirect = useCallback((): boolean => {
    // UX2: a library surprise opens straight on one dish (ingredients and steps), never through the three-pot page
    void pickLibraryRecipe(st.mealType, st.prefs).then((r) => {
      if (r) { pushRecent([r.name]); later(() => { markKind('library'); setOutcome({ kind: 'library', recipe: r, dish: { id: r.id ?? r.name, name: r.name, dishType: r.dishType, mealType: r.mealType, mainIngredients: [] } }); setPhase('reveal'); }, 1150); return; }
      later(() => setPhase('idle'), 600);
    });
    return true;
  }, [st.mealType]); // eslint-disable-line react-hooks/exhaustive-deps

  const open = useCallback(() => {
    if (phase !== 'idle') return;
    setPhase('anticipate');
    if ('vibrate' in navigator) navigator.vibrate(10);
    // main 2026-12-16 (Ibrahim via main): «فاجئني مكتبة ١٠٠٪». The surprise is always a reviewed library dish now - no
    // invention, no server request, no quota, and it works offline. The 60/30/10 mix is unchanged; only the AI half is gone.
    const kind = 'library';
    if (UX2 && kind === 'library') return void libraryDirect();
    if (kind === 'library') {
      void loadLibrary().then(({ DISHES }) => {
        const pool = DISHES.filter((x) => x.mainIngredients.some((n) => catalogByName(n)));
        const dish = pool[Math.floor(Math.random() * pool.length)]!;
        later(() => { markKind('library'); setOutcome({ kind: 'library', dish }); setPhase('reveal'); }, 1150);
      });
      return;
    }
    // fantasy: fire the invent request now; the reveal waits for it (or falls back to a library dish)
    const req = generateRecipes({
      ingredients: [], pantryIngredients: [], mealType: st.mealType, servings: st.servings,
      preferences: { healthy: st.prefs.healthy, quick: st.prefs.quick }, excludedRecipeNames: [], count: 1, mode: 'invent',
    });
    const started = Date.now();
    void req.then((res) => {
      const wait = Math.max(0, 1150 - (Date.now() - started));
      later(() => {
        const recipe = res.recipes[0];
        if (recipe) { markKind('fantasy'); setOutcome({ kind: 'fantasy', recipe }); setPhase('reveal'); return; }
        if (UX2) { libraryDirect(); return; }
        void loadLibrary().then(({ DISHES }) => {
          const pool = DISHES.filter((x) => x.mainIngredients.some((n) => catalogByName(n)));
          markKind('library'); setOutcome({ kind: 'library', dish: pool[Math.floor(Math.random() * pool.length)]! }); setPhase('reveal');
        });
      }, wait);
    }).catch(() => {
      const wait = Math.max(0, 1150 - (Date.now() - started));
      later(() => {
        if (UX2) { libraryDirect(); return; }
        void loadLibrary().then(({ DISHES }) => {
          const pool = DISHES.filter((x) => x.mainIngredients.some((n) => catalogByName(n)));
          markKind('library'); setOutcome({ kind: 'library', dish: pool[Math.floor(Math.random() * pool.length)]! }); setPhase('reveal');
        });
      }, wait);
    });
  }, [phase, st.mealType, st.servings, st.prefs, libraryDirect]);

  useEffect(() => { if (UX2 && phase === 'reveal') play('reveal'); }, [phase]);
  const replay = useCallback(() => { setOutcome(null); setPhase('idle'); }, []);

  const cook = useCallback(() => {
    if (!outcome) return;
    if (outcome.kind === 'fantasy') {
      cacheRecipes([outcome.recipe as StoredRecipe]);
      st.set({ results: [outcome.recipe] });
      if (UX2) goCook(nav, outcome.recipe, st.servings); else nav(`/recipe/${outcome.recipe.id}`);
      return;
    }
    if (outcome.recipe) {
      cacheRecipes([outcome.recipe as StoredRecipe]);
      st.set({ results: [outcome.recipe] });
      if (UX2) goCook(nav, { id: outcome.recipe.id ?? outcome.dish.id }, st.servings); else nav(`/recipe/${outcome.recipe.id ?? outcome.dish.id}`);
      return;
    }
    const d = outcome.dish;
    const found = d.mainIngredients.map((n) => catalogByName(n)).filter((c): c is NonNullable<typeof c> => !!c).slice(0, 4);
    st.set({ mealType: (['breakfast', 'lunch', 'dinner', 'snack'] as const).includes(d.mealType as never) ? (d.mealType as typeof st.mealType) : 'lunch', selection: found.map((c) => ({ id: c.id, nameAr: c.nameAr })) });
    nav('/loading');
  }, [outcome, st, nav]);

  if (!FAGENY) return null;
  const fantasy = outcome?.kind === 'fantasy';
  const name = outcome ? (outcome.kind === 'fantasy' ? outcome.recipe.name : outcome.dish.name) : '';
  // same card art as the stove (QA 3 item 4): the curated per-dish overrides apply, a Shamshon invention gets the
  // fantasy card, and only a dish with an honestly matching photo shows one - the raw recipeImage pool skipped all of that
  const img = outcome
    ? (outcome.kind === 'fantasy'
      ? stoveCardImage(outcome.recipe)
      : outcome.recipe
        ? stoveCardImage(outcome.recipe)
        : stoveCardImage({ name: outcome.dish.name, dishType: outcome.dish.dishType, id: outcome.dish.id, ingredients: outcome.dish.mainIngredients.map((n) => ({ name: n })) }))
    : '';
  return (
    <div ref={coverRef} className={`fageny-stage${phase === 'anticipate' ? ' anticipate' : ''}${phase === 'reveal' ? ' reveal' : ''}${fantasy ? ' fantasy' : ''}`} role="region" aria-label={S.fageny.title}>
      {WORLD && <ContextBar />}
      {WORLD && phase === 'idle' && <div className="plate" style={WORLD ? undefined : { top: 0.955 * 1461 * cg.s - cg.oy }}>{S.app.credit}</div>}
      <img className="fageny-art closed" src="/art/scene/fageny-closed-2x.webp" alt="" draggable={false} role="button" tabIndex={0} aria-label={S.fageny.bubble1}
        onClick={open} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') open(); }} style={{ cursor: phase === 'idle' ? 'pointer' : 'default' }} />
      <img className="fageny-art open" src="/art/scene/fageny-open-2x.webp" alt="" draggable={false} aria-hidden={phase !== 'reveal'} />
      <div className="fageny-leak" aria-hidden />
      <div className="fageny-burst" aria-hidden />
      {SPARKS.map((s, i) => <span key={i} className="fageny-spark" style={{ left: `${s.left}%`, top: `${s.top}%`, animationDelay: `${s.delay}s` }} aria-hidden />)}
      {outcome && (
        <div className="fageny-card">
          <img className="fageny-dish" src={img} alt="" draggable={false} />
          {!(UX2 && !fantasy) && <div><span className="fageny-badge">{fantasy ? S.fageny.badgeFantasy : S.fageny.badgeLibrary}</span></div>}
          <h2 className="fageny-dishname">{name}</h2>
          {/* QA 2026-12-05: the third door to the same cooking screen. Same word and same gold pill as the results sheet and /cook. */}
          <Button variant="golden" size="lg" className="mb-[7px] w-full" onClick={cook}>{U.cook.start}</Button>
          <button type="button" className="fageny-btn fageny-btn-g" onClick={replay}>{S.fageny.replay}</button>
        </div>
      )}
      {/* owner 2026-12-04: the words «افتح المفاجأة» were redundant - the surprise already sits under lunch - so the control
          is the icon alone. The cloche itself stays tappable, and this keeps its own 48dp target and accessible name. */}
      {phase === 'idle' && <button type="button" className="fageny-open fageny-open-icon" aria-label={S.fageny.open} onClick={open}><Sparkles size={22} aria-hidden /></button>}
      <div className="fageny-hint" aria-live="polite">{phase === 'reveal' ? (fantasy ? S.fageny.bubbleFantasy : UX2 ? 'طلعتلك أكلة حلوة!' : S.fageny.bubbleLibrary) : S.fageny.bubble1}</div>
      <img className="fageny-shamsoon" src={phase === 'reveal' ? '/art/mascot/girl/celebrate.webp' : '/art/mascot/girl/surprised.webp'} alt="" draggable={false} />
    </div>
  );
}
