import { Loader2, Search, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { generateRecipes } from '@/lib/api/client';
import { askFailure } from './askFailure';
import { closestDishes, searchDishesDetailed, type DishEntry } from '@/lib/library/dishSearch';
import { missingQualifiers } from '@/lib/library/dishSearch';
import { cacheRecipes, type StoredRecipe } from '@/services/storage';
import { useStore } from '../../app/store';
import { goCook } from '../ux2/goCook';
import { useDishAi } from '../../hooks/useDishAi';
import { useQuota } from '../../hooks/useQuota';
import { libraryRecipeById } from '../ux2/pickDish';
import { HOME_COPY } from './homeCopy';
import { challengeBlocked, noteChallengeFail } from '../../lib/challengeSession';

const C = HOME_COPY.dish;
const rowCls = 'touch flex min-h-12 w-full items-center rounded-2xl border border-line/50 bg-cream/70 px-4 text-start text-base font-bold text-olive active:scale-[0.99]';

/** «اكتب اسم أكلتك»: finds a library dish by its name, offline (the index is a static asset the service worker keeps).
 *  A miss shows the closest names and the ingredient search; the AI path runs only when the cook taps for it. */
export function DishSearch({ autoFocus = false, onToFridge }: { autoFocus?: boolean; onToFridge?: () => void }) {
  const nav = useNavigate();
  const st = useStore();
  const [q, setQ] = useState('');
  // Paging inside the sheet (main 2026-12-05): eight rows a page with «التالي»/«السابق» and «1 من 31», because a meal word
  // can be 304 dishes and the sheet was showing six. Eight is Ibrahim's number (owner 2026-12-05): one page he can read
  // without scrolling, and the pager still says how many pages the meal makes.
  const [page, setPage] = useState(0);
  // One rule decides the page size: start with room for a full screen of rows and drop one until the rendered rows fit the
  // sheet. Two estimators fighting each other was what left a small screen cutting its last row (main 2026-12-05).
  const perPage = 8; // fixed: eight rows a page on every screen, 390 included (Ibrahim via main 2026-12-05); no fit-to-sheet shrinking
  // The page size is whatever fits the sheet on this screen (Ibrahim, main 2026-12-05): the sheet takes about 85% of the
  // height and every row of the page is shown whole - no scrollbar inside the list, no row cut in half, and «1 من 56»
  // counts the pages that size actually makes.
  const [index, setIndex] = useState<DishEntry[] | null>(null);
  const [busy, setBusy] = useState<'open' | 'ai' | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  // the AI quota is spent: one line under the search box, gone on the next successful request (main 2026-12-05)
  const [quotaNote, setQuotaNote] = useState(false);
  const [aiOut, setAiOut] = useState(false);
  const quota = useQuota(); // the store re-asks the server after its resetAt, so a new day brings the button back
  const aiOn = useDishAi(); // the server owns the gate (DISH_AI_ENABLED), read once per session // the daily AI quota is used up: the button stays off for this visit
  const [swap, setSwap] = useState<{ id: string; note: string } | null>(null); // a typed ingredient the matched dish does not have
  // main 2026-12-06 (Ibrahim): «مش دول؟ دوس هنا» opens one box. What she writes there is the dish Sundus cooks from.
  // Ibrahim 2026-12-07 (via main): a failed human check gets its own line, one retry button and a waiting state - never the
  // generic «سندس مقدرتش تجهّزها» and never mixed with the daily-quota line.
  const [challenge, setChallenge] = useState(false);
  // Ibrahim 2026-12-07: two failed checks in this session and the search stops asking for one (see challengeSession.ts)
  const [blocked, setBlocked] = useState(() => challengeBlocked());
  const [lastAsk, setLastAsk] = useState('');
  const [descOpen, setDescOpen] = useState(false);
  const [desc, setDesc] = useState('');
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

  const open = async (id: string, confirmed = false) => {
    if (busy) return;
    setBusy('open'); setMsg(null);
    const r = await libraryRecipeById(id);
    setBusy(null);
    if (!r) { setMsg(C.openFail); return; }
    setQuotaNote(false);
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
  // main 2026-12-06 (Ibrahim): the description she writes is what Sundus cooks from. The typed search word rides along as
  // the name so the library's own name match still gets its chance first.
  const askAi = async (description?: string) => {
    // Ibrahim 2026-12-07: once two checks have failed in this session the app never asks for another one - it says so
    if (blocked) { setBlocked(true); return; }
    if (busy) return;
    setBusy('ai'); setMsg(null);
    const desc = (description ?? '').trim().slice(0, 200);
    setLastAsk(desc);
    try {
      const res = await generateRecipes({ ingredients: [], pantryIngredients: [], mealType: 'any', servings: st.servings, preferences: { healthy: false, quick: false }, excludedRecipeNames: [], count: 1, mode: 'dish', dishName: q.trim().slice(0, 60) || desc.slice(0, 60), ...(desc ? { dishDescription: desc } : {}) });
      setChallenge(false);
      const r = res.recipes[0];
      if (!r || !r.id) { setMsg(C.fail); return; }
      // the check could not run, so this is the reviewed library dish of that name, served as itself (main 2026-12-04)
      setQuotaNote(false);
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
      // the check failing says so; the allowance running out keeps its own line; neither is «سندس مقدرتش تجهّزها»
      const f = askFailure(e);
      if (f === 'challenge') { setMsg(null); if (noteChallengeFail() >= 2) { setChallenge(false); setBlocked(true); } else setChallenge(true); }
      else if (f === 'burst') { setChallenge(false); setMsg(C.busy); }
      else if (f === 'quota') { setChallenge(false); setAiOut(true); setQuotaNote(true); setMsg(null); }
      else { setChallenge(false); setMsg(C.fail); }
    } finally { setBusy(null); }
  };
  // Owner 2026-12-05 (Ibrahim, live): inside the World sheet there is no id=have-h to scroll to, so the button was dead.
  // When the sheet passes onToFridge the button closes the sheet and goes to the fridge; on Home it scrolls to the step.
  const toIngredients = () => {
    if (onToFridge) { onToFridge(); return; }
    document.getElementById('have-h')?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  };

  return (
    <section aria-labelledby="dish-h" className={`mb-6 flex flex-col rounded-[20px] border border-line/40 bg-surface p-5 shadow-[0_2px_10px_rgba(60,40,10,0.06)] ${paged ? 'max-h-[85vh]' : ''}`} data-testid="dish-search">
      <h2 id="dish-h" className="mb-1 text-xl font-black leading-tight text-olive">{C.label}</h2>
      {/* the sample word is a hint, never text inside the field (owner 2026-12-04): inside, it reads like a value */}
      <p className="mb-2 text-sm text-ink-soft">{C.placeholder}</p>
      <div className="relative w-[260px] max-w-full">
        <Search size={20} aria-hidden className="pointer-events-none absolute start-4 top-1/2 -translate-y-1/2 text-ink-soft" />
        <input ref={box} autoFocus={autoFocus} type="text" role="searchbox" enterKeyHint="search" autoComplete="off" value={q} onChange={(e) => { setQ(e.target.value); setMsg(null); setPage(0); }} aria-labelledby="dish-h"
          className="h-12 w-full rounded-full border-2 border-[#B4781F]/70 bg-cream/60 ps-12 pe-12 text-base text-ink outline-none focus:border-olive" />
        {q && <button type="button" aria-label={C.clear} onClick={() => { setQ(''); setMsg(null); setPage(0); box.current?.focus(); }} className="touch absolute end-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center text-ink-soft"><X size={18} aria-hidden /></button>}
      </div>
      {quotaNote && <p role="status" className="mt-2 text-sm font-bold leading-relaxed text-ink-soft" data-testid="dish-quota-note">{C.quotaInline}</p>}
      {/* Ibrahim 2026-12-07 (via main): the human check failing says exactly that, with one retry that re-sends the same words
          and a visible wait while it runs (the check takes 18-25 s). It never borrows the quota line's words. */}
      {blocked && (
        <div className="mt-3 rounded-2xl border-2 border-[#B4781F]/70 bg-cream/70 p-3" role="status" data-testid="dish-challenge-blocked">
          <p className="text-base font-bold text-ink">{C.challengeBlocked}</p>
          <p className="mt-1 text-sm font-bold text-ink-soft">{C.challengeLater}</p>
        </div>
      )}
      {challenge && !blocked && (
        <div className="mt-3 rounded-2xl border-2 border-[#B4781F]/70 bg-cream/70 p-3" role="status" data-testid="dish-challenge">
          <p className="text-base font-bold text-ink">{C.challenge}</p>
          {busy === 'ai'
            ? <p className="mt-2 flex min-h-12 items-center justify-center gap-2 text-sm font-bold text-ink-soft" data-testid="dish-challenge-wait"><Loader2 className="animate-spin" size={16} aria-hidden />{C.challengeWait}</p>
            : <button type="button" onClick={() => void askAi(lastAsk)} className="touch mt-2 flex min-h-12 w-full items-center justify-center rounded-full bg-gradient-to-b from-golden to-golden-600 px-4 text-base font-bold text-[#3b2a06]" data-testid="dish-challenge-retry">{C.challengeRetry}</button>}
        </div>
      )}
      {meal && hits.length > 0 && <p className="mt-3 text-sm font-bold text-ink-soft" data-testid="dish-meal-count">{C.mealCount(meal.label, meal.total)}</p>}
      {hits.length > 0 && !meal && hits.every((h) => h.score < 70) && <p className="mt-3 text-sm text-ink-soft">{C.closest}</p>}
      {hits.length > 0 && (
        <div className="relative flex min-h-0 flex-1 flex-col">
          {/* the page holds exactly the rows that fit the sheet on this screen, so nothing is cut and no scrollbar shows
              (Ibrahim, main 2026-12-05) */}
          <div key={shown} className="no-sb min-h-0 flex-1 overflow-y-auto" data-testid="dish-rows">
            {/* the rows share the box so the page fills the sheet instead of leaving a gap under the last row
                (Ibrahim, main 2026-12-05) */}
            <ul className={`${!meal && hits.every((h) => h.score < 70) ? 'mt-2' : 'mt-3'} flex flex-col gap-2`} aria-label={C.label}>
              {hits.map((h) => <li key={h.id}><button type="button" disabled={!!busy} onClick={() => void open(h.id)} className={rowCls}>{h.name}</button></li>)}
            </ul>
          </div>
        </div>
      )}
      {/* main 2026-12-06 (Ibrahim 10:00): the AI button belongs to an unresolved name, not to every result list. An exact
          name, a spelling correction or a normal close match answers with ordinary results and no button; only when every
          row is a weak «closest» match (score < 70) does the button open the description and then the AI. */}
      {hits.length > 0 && aiOn && !descOpen && hits.every((h) => h.score < 70) && (
        <button type="button" onClick={() => setDescOpen(true)} data-testid="dish-describe"
          className="mt-3 min-h-11 w-full rounded-2xl border border-line/40 bg-cream/40 px-4 text-sm font-bold text-ink-soft">
          {C.describe}
        </button>
      )}
      {descOpen && aiOn && (
        <div className="mt-3 flex flex-col gap-2" data-testid="dish-describe-box">
          <label htmlFor="dish-desc" className="text-sm font-bold text-ink-soft">{C.describeHint}</label>
          <textarea id="dish-desc" value={desc} onChange={(e) => setDesc(e.target.value)} rows={2} maxLength={200}
            className="w-full rounded-2xl border-2 border-[#B4781F]/70 bg-cream/60 p-3 text-base text-ink outline-none focus:border-olive" />
          <button type="button" disabled={!!busy || !desc.trim()} onClick={() => void askAi(desc)}
            className="touch flex min-h-12 w-full items-center justify-center rounded-full border-2 border-[#B4781F]/70 bg-surface px-4 text-base font-bold disabled:opacity-50">
            {busy === 'ai' ? C.asking : C.describeSend}
          </button>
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
          {aiOn && !descOpen && (
            <button type="button" disabled={!!busy || aiOut} onClick={() => setDescOpen(true)}
              className="touch mt-2 flex min-h-12 w-full items-center justify-center rounded-full bg-gradient-to-b from-golden to-golden-600 px-4 text-base font-bold text-[#3b2a06] disabled:opacity-60">
              {C.describe}
            </button>
          )}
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
