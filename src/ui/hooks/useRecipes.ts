import { useCallback, useEffect, useRef } from 'react';
import { UX2 } from '../components/world/worldFlag';
import { pushRecent, readRecent } from './recentDishes';
import { recordShown, rotationStep, shownForRequest } from './rotation';
import { ApiError, generateRecipes } from '@/lib/api/client';
import type { GenerateResponse } from '@/lib/recipe-engine/schema';
import { buildFingerprint, cacheableFresh, readCachedResults, resultsCacheKey, writeCachedResults } from '../lib/resultsCache';
import { generateOnPhone } from '@/lib/library/localMatch';
import { libraryStored } from '@/lib/library/localStore';
import { anyChip, chipFit } from '@/lib/library/chipFit';
import { loadTags } from '@/lib/library/tags';
import { heldDishNames } from '../components/daftar/daftarStore';
import { cacheRecipes, cachedRecipe, type StoredRecipe } from '@/services/storage';
import { useStore, type GenError, type SelectedIngredient } from '../app/store';
import type { GenerateRequest, QuotaInfo, Recipe } from '../contract';
import { S } from '../strings/ar';
import { t } from '@/lib/strings';

export type GenOutcome = { ok: true; recipes: Recipe[]; model?: string; libraryExhausted?: boolean; challengeFallback?: boolean } | { ok: false; error: GenError | 'ABORTED' };
/** The contract's own cap (excludedRecipeNames max 200). It was 120, and the truncation was a real bug: past 120 shown dishes
 *  the oldest names stopped being sent, so the library served them again, the client dropped them all as repeats and the stove
 *  said «خلصت اختياراتك» while the library still had dishes (main 2026-12-04). */
export const MAX_EXCLUDED = 200;

function toError(e: unknown): { error: GenError | 'ABORTED'; quota?: QuotaInfo } {
  if (e instanceof DOMException && e.name === 'AbortError') return { error: 'ABORTED' };
  if (!(e instanceof ApiError)) return { error: 'UNAVAILABLE' };
  const quota = e.quota;
  const q = quota ? { quota } : {};
  if (e.code === 'NETWORK') return { error: 'NETWORK' };
  if (e.code === 'CHALLENGE_REQUIRED') return { error: 'CHALLENGE', ...q };
  if (e.code === 'NO_VALID_RECIPES') return { error: 'NO_RECIPES', ...q };
  if (e.code === 'RATE_LIMITED') {
    // `reason` is a field of the RATE_LIMITED error, not a separate code
    if (e.reason === 'DEVICE_DAILY') return { error: 'RATE_DEVICE', ...q };
    if (e.reason === 'IP_DAILY') return { error: 'RATE_IP', ...q };
    if (e.reason === 'GLOBAL_DAILY') return { error: 'RATE_GLOBAL', ...q };
    return { error: 'RATE_BURST', ...q };
  }
  if (e.code === 'AI_UNAVAILABLE' && e.hint === t.api.busyHint) return { error: 'BUSY', ...q };
  return { error: 'UNAVAILABLE', ...q };
}
// custom names omit `role`: the engine's default for unknown names is 'main' (contract: role is only honoured for custom names)
const asItem = (s: SelectedIngredient) => (s.custom ? { name: s.nameAr } : { name: s.nameAr, id: s.id });

let inflight: AbortController | null = null;

export function useRecipes() {
  const st = useStore();
  const { set, results, pushToast } = st;
  const ref = useRef(st);
  useEffect(() => { ref.current = st; });

  const run = useCallback(async (count: 1 | 3, exclude: string[], mode?: 'invent'): Promise<GenOutcome & { quota?: QuotaInfo }> => {
    const c = ref.current;
    // one step per MEAL, advanced at most once per Cairo day, plus a per-dish freshness map (Ibrahim 2026-12-08, per-dish
    // state main 2026-12-11): the page carries two thirds of what this cook saw last step and fills a third with dishes that
    // have been out longest. Keyed on the dish, so a changed fridge, an added ingredient or a skipped day need no reset.
    // the counter is per ingredient SET, not per calendar (Ibrahim 2026-12-12, points 13-16): coming back to the same set
    // moves it one step, a different set has its own counter, and the same day with the same set gives the same page with
    // zero rotation. The per-dish freshness map still decides which ten rotate in.
    // the counter is per MEAL now (Ibrahim 2026-12-12, approved): one step the first time he opens that meal on a new day,
    // whatever the ingredients are. Same day + same meal = the same page with zero rotation, a day he never opens it is not
    // a step, and coming back after days is one step. The per-dish freshness map still decides which dishes rotate in.
    const step = rotationStep(c.mealType);
    const body: GenerateRequest = {
      ingredients: c.selection.map(asItem), pantryIngredients: c.pantry.slice(0, 20), mealType: c.mealType, servings: c.servings,
      // owner ruling 2026-12-05: a spread is the default for every meal, always on - hearty is not a chip any more
      preferences: { healthy: c.prefs.healthy, quick: c.prefs.quick, ...(c.prefs.economy ? { economy: true } : {}), ...(UX2 ? { hearty: true } : {}) },
      excludedRecipeNames: exclude.slice(-MAX_EXCLUDED), recentRecipeNames: readRecent(), count, ...(mode ? { mode } : {}),
      // the device's own rotation counter (Ibrahim 11 Dec 2026, via main): the day rotation moves with the cook's use
      rotationStep: step,
      ...(() => { const r = shownForRequest(step); return r.length ? { shownRecently: r } : {}; })(),
      ...(() => { const h = heldDishNames(); return h.length ? { heldDishNames: h } : {}; })(),
    };
    /** Record the page that actually reached the screen, whatever its length: a short page is still a page, and a fixed
     *  15-dish bar left a fridge whose pool is smaller (the documented lunch fridge serves 11) with a freshness map that
     *  never filled, so the rotation never moved at all (Ibrahim 2026-12-11, via main). A failed or empty load still records
     *  nothing, and a «غيّرها» press is a walk past the page, not a new page. */
    const remember = (recipes: readonly Recipe[]) => { if (!exclude.length && recipes.length) recordShown(step, recipes.map((r) => r.id)); };
    // QA 2026-12-05: with a chip on, a dish that fails it is never allowed into the store, whatever path served it (the stove
    // showed eg-044 طاجن كبدة, quick=false, under «سريعة»). The matcher already filters; this is the screen's own guarantee.
    const onChips = anyChip(c.prefs);
    // main 2026-12-06: the guard judges economy the way the server did - with the fridge known, so a dish whose expensive
    // protein the cook already owns is not dropped for a cost he is not paying.
    const haveNow = new Set<string>([...c.selection.map((s) => s.id), ...c.pantry]);
    const chipsFit = async (recipes: Recipe[]): Promise<Recipe[]> => (onChips ? chipFit(recipes, c.prefs, await loadTags(), haveNow) : recipes);
    inflight?.abort();
    const ctl = new AbortController();
    inflight = ctl;
    try {
      // Ibrahim via main 2026-12-15 (7:54 PM): the same fridge opened again sent the same request every time - measured 10
      // openings, 10 POSTs, the same three dishes. A fresh page (nothing excluded) now reads the device's cache first; any
      // «غيّرها»/«اقترح غيرها» carries names already shown and always reaches the server, so the button always does something.
      const cacheKey = cacheableFresh(exclude)
        ? resultsCacheKey({ ingredients: body.ingredients, pantry: body.pantryIngredients ?? [], mealType: body.mealType, servings: body.servings, prefs: body.preferences ?? {}, step, now: new Date(), build: buildFingerprint() })
        : null;
      const cached = cacheKey ? readCachedResults(cacheKey) : null;
      // main 2026-12-16 (chatevent-01M9ZKDE6B0000000000000000, Ibrahim via main): the library lives on the phone. The
      // match runs here first, through the same shared functions the server calls (multiLibrary/servePage/zoneSort), so
      // the same dishes come back in the same order; only the AI path needs the server. A phone that has not stored the
      // library yet (first visit, or the bundle could not be kept) sends the request exactly as before.
      let res: GenerateResponse;
      if (cached) res = cached;
      else if (await libraryStored()) {
        const local = await generateOnPhone(body).catch(() => null);
        res = local && local.recipes.length
          ? ({ recipes: local.recipes, metadata: { model: 'library-phone', attempts: 0, requestId: 'phone', ...(local.prefsDropped?.length ? { prefsDropped: local.prefsDropped } : {}) }, quota: c.quota ?? { limit: 5, remaining: 5, used: 0, resetAt: '' } } as unknown as GenerateResponse)
          : await generateRecipes(body, ctl.signal);
      } else res = await generateRecipes(body, ctl.signal);
      if (cacheKey && !cached) writeCachedResults(cacheKey, res);
      // «سفرة» sends hearty:true and the server's hearty rule is the only one. Filtering again here could empty a page the
      // cook can actually make and show «مفيش أكل» over real dishes (R4), so the client no longer drops cards.
      const served = await chipsFit(res.recipes as Recipe[]);
      if (!served.length && onChips) { set({ quota: res.quota, prefsDropped: res.metadata?.prefsDropped ?? [] }); return { ok: false, error: 'NO_RECIPES', quota: res.quota }; }
      cacheRecipes(served as StoredRecipe[]);
      remember(served);
      set({ quota: res.quota, prefsDropped: res.metadata?.prefsDropped ?? [] });
      return { ok: true, recipes: served, quota: res.quota, model: res.metadata?.model, libraryExhausted: res.metadata?.libraryExhausted, challengeFallback: res.metadata?.challengeFallback === true };
    } catch (e) {
      const f = toError(e);
      if (f.error === 'NETWORK' || f.error === 'CHALLENGE') { // no server (or the verification could not mint): serve the library on the phone instead of an error: match on the phone (library index and dish files, else saved dishes)
        const local = await generateOnPhone(body).catch(() => null);
        // nothing on the phone either: the chip filtered everything out («مفيش نت» would be wrong), but a failed human check is
        // still a failed check - say that, so the stove offers «حاول تاني» instead of pretending the dishes ran out (2026-12-07)
        if (local && !local.recipes.length && !ctl.signal.aborted) return { ok: false, error: f.error === 'CHALLENGE' ? 'CHALLENGE' : 'NO_RECIPES' };
        if (local && !ctl.signal.aborted) {
          const servedLocal = await chipsFit(local.recipes as Recipe[]);
          if (!servedLocal.length && onChips) return { ok: false, error: 'NO_RECIPES' };
          cacheRecipes(servedLocal as StoredRecipe[]);
          remember(servedLocal);
          // the phone names a chip it had no dish for exactly like the server does (owner 2026-12-05: never dropped in silence)
          set({ prefsDropped: local.prefsDropped ?? [] });
          // a press that fell back here because the check failed keeps that fact: when the phone has only dishes already on
          // screen, the press brought nothing new BECAUSE the check stopped it - that is «حاول تاني», not «مفيش غير دول» (2026-12-07)
          return { ok: true, recipes: servedLocal, model: 'library-phone', challengeFallback: f.error === 'CHALLENGE' }; // a phone-side library match is a library dish, never an invented one
        }
      }
      if (f.quota) set({ quota: f.quota });
      return { ok: false, error: f.error };
    } finally {
      if (inflight === ctl) inflight = null;
    }
  }, [set]);

  /** New suggestions (3). `fresh` starts a new session; otherwise every name already shown is excluded. */
  const generate = useCallback(async (fresh = true, quiet = false): Promise<GenOutcome> => {
    const c = ref.current;
    if (c.selection.length) set({ lastSelection: c.selection });
    set({ softError: null });
    // Main decision 2026-12-05: ask for three, not one. The stove has three pots and one request filled one of them, so a
    // multi-pick dinner (بامية+كبد+سجق+ملوخية) came back as a single card while the library held four ready dishes.
    let out = await run(3, fresh ? [] : c.shownNames);
    if (!fresh && out.ok) { // never re-show a served dish, whatever the server sent back
      const seen = new Set(c.shownNames.map((n) => n.trim()));
      const novel = out.recipes.filter((r) => !seen.has(r.name.trim()));
      out = novel.length ? { ...out, recipes: novel } : { ok: false, error: 'NO_RECIPES' };
    }
    if (out.ok) pushRecent(out.recipes.map((r) => r.name));
    if (out.ok) set((s) => ({ results: out.recipes, resultsHead: out.recipes.length, resultsModel: out.model ?? null, libraryDry: out.libraryExhausted ?? false, challengeFallback: out.challengeFallback === true, aiNames: (out.model ?? '').startsWith('library') ? [] : out.recipes.map((r) => r.name), round: fresh ? 0 : s.round + 1, genError: null, softError: null, shownNames: [...(fresh ? [] : s.shownNames), ...out.recipes.map((r) => r.name)].slice(-MAX_EXCLUDED) }));
    else if (out.error !== 'ABORTED' && !quiet) {
      // a failed "another" keeps the recipes already on screen
      if (!fresh && c.results.length) { const msg = out.error === 'RATE_DEVICE' ? S.toast.quotaDone : out.error === 'CHALLENGE' ? S.toast.challenge : S.toast.genFailed; set({ softError: msg }); pushToast(msg); }
      // QA 2026-12-05: a fresh request that finds nothing (a chip with no dish) left the PREVIOUS session's dishes on the stove,
      // so the screen showed كبدة under «سريعة» while the honest answer was an empty one. A fresh answer clears the old page.
      else set({ genError: out.error, resultsModel: null, ...(fresh ? { results: [], resultsHead: 0, shownNames: [], prefsDropped: [], aiNames: [], libraryDry: false, round: 0 } : {}) });
    }
    return out;
  }, [run, set, pushToast]);
  /** Fresh dishes for the stove's «غيّرهم» past the last page: never replaces the cards on screen. The caller collects batches
   *  (`alsoSeen` = names it already collected this tap) and swaps them in once. Every shown name is excluded; a returned dish
   *  that was already served is dropped, so an empty list comes back as NO_RECIPES. */
  const more = useCallback(async (alsoSeen: string[], count: 1 | 3 = 1, mode?: 'invent'): Promise<GenOutcome> => {
    const c = ref.current;
    const seen = new Set([...c.shownNames, ...alsoSeen].map((n) => n.trim()));
    const out = await run(count, [...c.shownNames, ...alsoSeen], mode);
    if (!out.ok) return out;
    const novel = out.recipes.filter((r) => !seen.has(r.name.trim()));
    // nothing new only because the human check sent this press to the phone: say the check failed, so the stove keeps the
    // arrow and offers «حاول تاني» instead of ending the screen with «مفيش غير دول» (Ibrahim 2026-12-07)
    if (!novel.length) return { ok: false, error: out.challengeFallback ? 'CHALLENGE' : 'NO_RECIPES' };
    pushRecent(novel.map((r) => r.name));
    const fromAi = !(out.model ?? '').startsWith('library');
    set((s) => ({ shownNames: [...s.shownNames, ...novel.map((r) => r.name)].slice(-MAX_EXCLUDED), libraryDry: out.libraryExhausted ?? s.libraryDry, aiNames: fromAi ? [...s.aiNames, ...novel.map((r) => r.name)].slice(-120) : s.aiNames }));
    return { ...out, recipes: novel };
  }, [run, set]);
  const another = useCallback((quiet = false) => generate(false, quiet), [generate]);

  /** Replace only card `index` with one new recipe (count 1). The other cards and the old name are excluded. */
  const swap = useCallback(async (index: number): Promise<GenOutcome> => {
    const c = ref.current;
    set({ softError: null });
    const out = await run(1, [...c.shownNames, ...c.results.map((r) => r.name)]);
    if (out.ok && out.recipes[0]) {
      const next = out.recipes[0];
      set((s) => ({ results: s.results.map((r, i) => (i === index ? next : r)), shownNames: [...s.shownNames, next.name].slice(-MAX_EXCLUDED) }));
    } else if (!out.ok && out.error !== 'ABORTED') { const msg = out.error === 'RATE_DEVICE' ? S.toast.quotaDone : out.error === 'CHALLENGE' ? S.toast.challenge : S.toast.swapFailed; set({ softError: msg }); pushToast(msg); }
    return out;
  }, [run, set, pushToast]);

  const cancel = useCallback(() => { inflight?.abort(); }, []);
  const getById = useCallback((id: string): Recipe | undefined => results.find((r) => r.id === id) ?? st.favorites.find((r) => r.id === id) ?? st.history.find((h) => h.recipe.id === id)?.recipe ?? cachedRecipe(id), [results, st.favorites, st.history]);
  return { results, resultsModel: st.resultsModel, generate, another, more, swap, cancel, getById, genError: st.genError, softError: st.softError, state: st.dev.results, detailState: st.dev.detail, servings: st.servings, setServings: (n: number) => set({ servings: Math.min(12, Math.max(1, n)) }) };
}
