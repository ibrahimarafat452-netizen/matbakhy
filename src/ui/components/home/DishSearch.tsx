import { Search, X } from 'lucide-react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ApiError, generateRecipes } from '@/lib/api/client';
import { closestDishes, searchDishesDetailed, type DishEntry } from '@/lib/library/dishSearch';
import { missingQualifiers } from '@/lib/library/dishSearch';
import { cacheRecipes, type StoredRecipe } from '@/services/storage';
import { useStore } from '../../app/store';
import { goCook } from '../ux2/goCook';
import { useDishAi } from '../../hooks/useDishAi';
import { useQuota } from '../../hooks/useQuota';
import { libraryRecipeById } from '../ux2/pickDish';
import { HOME_COPY } from './homeCopy';

const C = HOME_COPY.dish;
const rowCls = 'touch flex min-h-12 w-full items-center rounded-2xl border border-line/50 bg-cream/70 px-4 text-start text-base font-bold text-olive active:scale-[0.99]';

/** «اكتب اسم أكلتك»: finds a library dish by its name, offline (the index is a static asset the service worker keeps).
 *  A miss shows the closest names and the ingredient search; the AI path runs only when the cook taps for it. */
export function DishSearch({ autoFocus = false, onToFridge }: { autoFocus?: boolean; onToFridge?: () => void }) {
  const nav = useNavigate();
  const st = useStore();
  const [q, setQ] = useState('');
  // Paging inside the sheet (main 2026-12-05): ten rows a page with «التالي»/«السابق» and «1 من 31», because a meal word
  // can be 304 dishes and the sheet was showing six.
  const [page, setPage] = useState(0);
  // The page size is whatever fits the sheet on this screen (Ibrahim, main 2026-12-05): the sheet takes about 85% of the
  // height and every row of the page is shown whole - no scrollbar inside the list, no row cut in half, and «1 من 56»
  // counts the pages that size actually makes.
  const [perPage, setPerPage] = useState(10);
  const listRef = useRef<HTMLDivElement>(null);
  const rowRef = useRef<HTMLLIElement>(null);
  const [index, setIndex] = useState<DishEntry[] | null>(null);
  const [busy, setBusy] = useState<'open' | 'ai' | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [aiOut, setAiOut] = useState(false);
  const quota = useQuota(); // the store re-asks the server after its resetAt, so a new day brings the button back
  const aiOn = useDishAi(); // the server owns the gate (DISH_AI_ENABLED), read once per session // the daily AI quota is used up: the button stays off for this visit
  const [swap, setSwap] = useState<{ id: string; note: string } | null>(null); // a typed ingredient the matched dish does not have
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => {
    let alive = true;
    void fetch('/library/index.json').then((r) => r.json()).then((j) => { if (alive) setIndex(j as DishEntry[]); }).catch(() => { if (alive) setIndex([]); });
    return () => { alive = false; };
  }, []);
  useEffect(() => { if (aiOut && quota.remaining > 0) { setAiOut(false); setMsg((m) => (m === C.quota ? null : m)); } }, [aiOut, quota.remaining]);
  // a meal word («عشاء») answers with that meal's dishes, and the count above the list says how many there are.
  // The whole list is built here and the sheet shows six; «شوف الكل» shows the rest without leaving the sheet.
  const found = useMemo(() => (index ? searchDishesDetailed(index, q, 1000) : { hits: [], meal: null }), [index, q]);
  const all = found.hits;
  const PAGE = perPage;
  const pages = Math.max(1, Math.ceil(all.length / PAGE));
  const paged = all.length > perPage; // a short list is shown whole; a long one is paged to what fits the sheet
  const shown = Math.min(page, pages - 1);
  const hits = paged ? all.slice(shown * PAGE, shown * PAGE + PAGE) : all;
  const meal = found.meal;
  const typed = q.trim().length >= 2;
  const miss = typed && index !== null && hits.length === 0;
  const near = useMemo(() => (miss && index ? closestDishes(index, q, 4) : []), [miss, index, q]);

  // A hard guarantee on top of the estimate: if the rows that were rendered do not fit the box, drop one until they do.
  // Measurement alone left a small screen cutting its last row (main 2026-12-05).
  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    let raf = 0;
    let guard = 0;
    const check = () => {
      if (el.scrollHeight > el.clientHeight + 1 && perPage > 3 && guard < 12) { guard += 1; setPerPage((p) => Math.max(3, p - 1)); return; }
      raf = requestAnimationFrame(check);
    };
    raf = requestAnimationFrame(check);
    return () => cancelAnimationFrame(raf);
  }, [perPage, q, hits.length]);

  useLayoutEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const calc = () => {
      // the row PITCH (row + the gap-2 under it) is what decides how many fit; offsetHeight of the li under-reports it by a
      // few pixels because the button inside sits on a baseline, so the pitch is measured from two real rows when there are
      // two (main 2026-12-05)
      const lis = el.querySelectorAll('li');
      const h0 = lis[0] ? lis[0].getBoundingClientRect().height : 50;
      const pitch = lis.length > 1 ? lis[1]!.getBoundingClientRect().top - lis[0]!.getBoundingClientRect().top : h0 + 8;
      const n = Math.max(3, Math.floor((el.clientHeight + 8) / (pitch || h0 + 8)));
      setPerPage((p) => (p === n ? p : n));
    };
    calc();
    // the first pass can land before the row has its final height (a web font settles a frame later), so measure again
    // once the layout is in: without this a small screen kept six rows and cut the sixth (main 2026-12-05)
    const raf = requestAnimationFrame(calc);
    const later = window.setTimeout(calc, 150);
    const ro = new ResizeObserver(calc);
    ro.observe(el);
    return () => { cancelAnimationFrame(raf); window.clearTimeout(later); ro.disconnect(); };
  }, [hits.length, q, perPage, paged]);

  const open = async (id: string, confirmed = false) => {
    if (busy) return;
    setBusy('open'); setMsg(null);
    const r = await libraryRecipeById(id);
    setBusy(null);
    if (!r) { setMsg(C.openFail); return; }
    // never swap an ingredient she asked for without saying so: «بشاميل بالجمبري» must not open the meat dish silently
    if (!confirmed) {
      const lack = missingQualifiers(q, r.name, (r.ingredients ?? []).map((i: { name: string }) => i.name));
      if (lack.length) { setSwap({ id, note: C.swapNote(q.trim(), r.name, lack) }); return; }
    }
    setSwap(null);
    cacheRecipes([r as unknown as StoredRecipe]);
    st.set({ results: [r] });
    goCook(nav, r, st.servings || r.servings || 4);
  };
  const askAi = async () => {
    if (busy) return;
    setBusy('ai'); setMsg(null);
    try {
      const res = await generateRecipes({ ingredients: [], pantryIngredients: [], mealType: 'any', servings: st.servings, preferences: { healthy: false, quick: false }, excludedRecipeNames: [], count: 1, mode: 'dish', dishName: q.trim().slice(0, 60) });
      const r = res.recipes[0];
      if (!r || !r.id) { setMsg(C.fail); return; }
      // the check could not run, so this is the reviewed library dish of that name, served as itself (main 2026-12-04)
      if (res.metadata?.dishNotInLibrary) {
        // she asked for a dish we do not have: show library dishes under a line that says so, with her word in it
        cacheRecipes(res.recipes as StoredRecipe[]);
        st.set({ results: res.recipes, resultsHead: res.recipes.length, challengeFallback: true, dishMissed: q.trim().slice(0, 60), quota: res.quota });
        nav('/stove');
        return;
      }
      if (res.metadata?.challengeFallback) st.pushToast(C.fallbackLibrary);
      cacheRecipes(res.recipes as StoredRecipe[]);
      st.set({ results: [r], quota: res.quota });
      goCook(nav, r, st.servings || r.servings || 4);
    } catch (e) {
      if (e instanceof ApiError && e.code === 'RATE_LIMITED') { if (e.reason !== 'BURST') setAiOut(true); setMsg(e.reason === 'BURST' ? C.busy : C.quota); }
      else setMsg(C.fail);
    } finally { setBusy(null); }
  };
  // Owner 2026-12-05 (Ibrahim, live): inside the World sheet there is no id=have-h to scroll to, so the button was dead.
  // When the sheet passes onToFridge the button closes the sheet and goes to the fridge; on Home it scrolls to the step.
  const toIngredients = () => {
    if (onToFridge) { onToFridge(); return; }
    document.getElementById('have-h')?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  };

  return (
    <section aria-labelledby="dish-h" className={`mb-6 flex flex-col rounded-[20px] border border-line/40 bg-surface p-5 shadow-[0_2px_10px_rgba(60,40,10,0.06)] ${paged ? 'h-[85vh]' : ''}`} data-testid="dish-search">
      <h2 id="dish-h" className="mb-1 text-xl font-black leading-tight text-olive">{C.label}</h2>
      {/* the sample word is a hint, never text inside the field (owner 2026-12-04): inside, it reads like a value */}
      <p className="mb-2 text-sm text-ink-soft">{C.placeholder}</p>
      <div className="relative w-[260px] max-w-full">
        <Search size={20} aria-hidden className="pointer-events-none absolute start-4 top-1/2 -translate-y-1/2 text-ink-soft" />
        <input ref={box} autoFocus={autoFocus} type="text" role="searchbox" enterKeyHint="search" autoComplete="off" value={q} onChange={(e) => { setQ(e.target.value); setMsg(null); setPage(0); }} aria-labelledby="dish-h"
          className="h-12 w-full rounded-full border-2 border-[#B4781F]/70 bg-cream/60 ps-12 pe-12 text-base text-ink outline-none focus:border-olive" />
        {q && <button type="button" aria-label={C.clear} onClick={() => { setQ(''); setMsg(null); setPage(0); box.current?.focus(); }} className="touch absolute end-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center text-ink-soft"><X size={18} aria-hidden /></button>}
      </div>
      {meal && hits.length > 0 && <p className="mt-3 text-sm font-bold text-ink-soft" data-testid="dish-meal-count">{C.mealCount(meal.label, meal.total)}</p>}
      {hits.length > 0 && !meal && hits.every((h) => h.score < 70) && <p className="mt-3 text-sm text-ink-soft">{C.closest}</p>}
      {hits.length > 0 && (
        <div className="relative flex min-h-0 flex-1 flex-col">
          {/* the page holds exactly the rows that fit the sheet on this screen, so nothing is cut and no scrollbar shows
              (Ibrahim, main 2026-12-05) */}
          <div key={shown} ref={listRef} className="no-sb min-h-0 flex-1 overflow-hidden" data-testid="dish-rows">
            <ul className={`${!meal && hits.every((h) => h.score < 70) ? 'mt-2' : 'mt-3'} flex flex-col gap-2`} aria-label={C.label}>
              {hits.map((h, i) => <li key={h.id} ref={i === 0 ? rowRef : undefined}><button type="button" disabled={!!busy} onClick={() => void open(h.id)} className={rowCls}>{h.name}</button></li>)}
            </ul>
          </div>
        </div>
      )}
      {paged && pages > 1 && (
        <div className="mt-2 flex items-center justify-between gap-2" data-testid="dish-pager">
          <button type="button" disabled={shown === 0} onClick={() => setPage(shown - 1)} className="touch flex min-h-11 min-w-20 items-center justify-center rounded-2xl border border-line/60 px-3 text-sm font-bold text-olive disabled:opacity-40" data-testid="dish-prev">{C.prev}</button>
          <span className="text-sm font-bold text-ink-soft" data-testid="dish-page">{C.pageOf(shown + 1, pages)}</span>
          <button type="button" disabled={shown >= pages - 1} onClick={() => setPage(shown + 1)} className="touch flex min-h-11 min-w-20 items-center justify-center rounded-2xl border border-line/60 px-3 text-sm font-bold text-olive disabled:opacity-40" data-testid="dish-next">{C.next}</button>
        </div>
      )}
      {miss && (
        <div className="mt-3 flex flex-col gap-2" data-testid="dish-miss">
          <p className="text-base font-bold text-ink">{C.none}</p>
          {near.length > 0 && <>
            <p className="text-sm text-ink-soft">{C.closest}</p>
            <ul className="flex flex-col gap-2">{near.map((h) => <li key={h.id}><button type="button" disabled={!!busy} onClick={() => void open(h.id)} className={rowCls}>{h.name}</button></li>)}</ul>
          </>}
          {aiOn && <div className="mt-2 flex flex-col gap-2">
            <div className="flex items-center gap-3 text-sm text-ink-soft" role="separator"><span className="h-px flex-1 bg-line/60" />{C.orElse}<span className="h-px flex-1 bg-line/60" /></div>
            <button type="button" disabled={!!busy || aiOut} onClick={() => void askAi()} className="touch flex min-h-12 w-full items-center justify-center rounded-full bg-gradient-to-b from-golden to-golden-600 px-4 text-base font-bold text-[#3b2a06] disabled:opacity-60">{busy === 'ai' ? C.asking : C.askAi}</button>
          </div>}
          <button type="button" onClick={toIngredients} className="touch mt-1 flex min-h-12 w-full items-center justify-center rounded-full border-2 border-[#B4781F]/70 bg-surface px-4 text-base font-medium">{C.byIngredients}</button>
        </div>
      )}
      {swap && (
        <div className="mt-3 rounded-2xl border-2 border-[#B4781F]/70 bg-cream/70 p-3" data-testid="dish-swap-note" role="alert">
          <p className="text-base font-bold text-ink">{swap.note}</p>
          <button type="button" disabled={!!busy} onClick={() => void open(swap.id, true)} className={`${rowCls} mt-2`}>{C.swapGo}</button>
        </div>
      )}
      <p role="status" aria-live="polite" className="mt-2 min-h-0 text-sm text-ink-soft">{msg}</p>
    </section>
  );
}
