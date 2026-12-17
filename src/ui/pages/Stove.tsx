import { prefsReset } from '../components/ux2/journey';
import { arNum } from '../strings/ar';
import { UX2, WORLD } from '../components/world/worldFlag';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useStore } from '../app/store';
import { stoveCardImage, stoveCardImages } from '../mock/images';
import { STOVE_SCENE } from '../components/stove/stoveFlag';
import { RatingScreen } from '../components/rating/RatingScreen';
import { RATING_SCREEN } from '../components/rating/ratingFlag';
import { S } from '../strings/ar';
import { DAFTAR } from '../components/daftar/daftarFlag';
import { recordCooked } from '../components/daftar/daftarStore';
import { recordHistory } from '../../services/storage';
import { DishStoryButton } from '../components/stories/DishStoryButton';
import { CompleteSpread } from '../components/spread/CompleteSpread';
import { swapEnd } from './swapOutcome';
import { MAX_DISHES, nextPress, swapArrow, swapState, type SwapFail } from './swapRow';
import { back as trailBack, canBack, canWalkForward, forward, grow, onSundusPage, pageOf, sizeOf, startTrail } from './swapTrail';
import { useQuota } from '../hooks/useQuota';
import { isColdLoad } from '../lib/coldLoad';
import { cardTitle } from '../../lib/library/shortNames';
import { CardArt } from '../components/stove/CardArt';
import { useFavorites } from '../hooks/useFavorites';
import { readyFirst, readyRank, stoveOrder } from '../lib/stoveOrder';
import { challengeBlocked, noteChallengeFail } from '../lib/challengeSession';
import { anyChip, chipFit } from '@/lib/library/chipFit';
import { HealthBadge } from '../components/recipe/parts';
import { loadTags } from '@/lib/library/tags';
import { t } from '@/lib/strings';
import { ChevronLeft, ChevronRight, Loader2 } from 'lucide-react';
import { loadLocalIndex } from '../../lib/library/localMatch';
import { unlockHint } from '../../../functions/_lib/library';
import type { Context } from '../../lib/recipe-engine/validate';
import { useRecipes } from '../hooks/useRecipes';
import { goCook } from '../components/ux2/goCook';
import { RECIPE_COPY } from '../components/recipe/recipeCopy';
import { activeShown, timeLines, waitBadge } from '../components/ux2/cookTime';
import { loadServings } from '../components/ux2/servings';
import { HEALTHY_UI } from '@/lib/library/healthyGate';
import { dishesShownPayload, ev } from '@/lib/ev';
import { dishTip } from '../components/ux2/dishTip';
import { ingredientAmount } from '../components/ux2/ingredientLine';
import { U } from '../components/ux2/copy';
import '../components/stove/stove-scene.css';

/** Stove scene - designer spec stove-scene-spec (2026-12-02): the results are 3 steaming pots, each with a
 *  floating dish card; tap a card -> camera zooms onto that exact pot (per-pot transform-origin) + recipe
 *  sheet; «يلا نطبخها» -> cooking mode in the same scene; last step -> the approved rating screen.
 *  No nav, no page hops, every life layer pointer-events:none (dc7fc41 lesson). Behind VITE_STOVE_SCENE.
 *  Pan from the fridge scene is deferred to the unified-world frame (reported to main). */
const POT_FX = [0.274, 0.499, 0.72] as const;
const POT_FY = 0.354;
const OZ = ['20% 40%', '50% 40%', '79% 40%'] as const;
const IW = 822, IH = 1233;


/** The dish name on a stove card: two lines at 12.5px, and a name longer than that ends on an ellipsis (Ibrahim via main
 *  2026-12-07, approved mock-up). That keeps the three cards one height whatever the name length. It replaces the earlier
 *  rule where the name took every line it needed and a four-line name dropped a type step. The full name is never lost:
 *  the dish page and the pot sheet print it whole. b3c47d5 (2026-12-15 03:59) took the clamp off the CSS for a few hours;
 *  Ibrahim via main 2026-12-15 put it back - «الاسم الطويل بيتقصّر بنقط», and he had not asked for the change. */
function CardName({ text }: { text: string }) {
  return <div className="nmwrap"><div className="nm">{text}</div></div>;
}

/** item 7 (Ibrahim via main 2026-12-07): the same filters the fridge offers, reachable from the stove header. */
type ChipKey = 'economy' | 'quick' | 'healthy';
const CHIP_KEYS: ChipKey[] = HEALTHY_UI ? ['economy', 'quick', 'healthy'] : ['economy', 'quick'];
const CHIP_LABEL: Record<ChipKey, string> = { economy: S.fridge.prefBudget, quick: S.prefs.quick, healthy: S.prefs.healthy };
/** The «ناقصك» copy on a card, capped at three items. The card's chip row is three lines tall, so a list longer than
 *  three items is a copy problem, not a layout one: it ends on «وغيرها» instead of running into an ellipsis. */
const missCopy = (items: string[]): string => `${items.slice(0, 2).join(' و')}${items.length > 2 ? ' وغيرها' : ''}`;

export default function Stove() {
  const nav = useNavigate();
  const st = useStore();
  // Old finding 29: a cold load with nothing picked has no dishes to blame, so it goes back to the kitchen
  useEffect(() => { if (isColdLoad(st.selection.length, st.results.length)) nav('/', { replace: true }); }, [nav, st.selection.length, st.results.length]);
  // UX2: the server's first answer keeps its order (one dish per pick); a later batch is ordered ready-first
  const byMissing = readyFirst;
  const missing = readyRank;
  // UX2: the pot sheet and the cooking mode live in the history entry, so the phone back button steps out of them inside the app
  const ls = useLocation().state as { sel?: number; cooking?: boolean } | null;
  const [selL, setSelL] = useState<number | null>(null);
  const [cookingL, setCookingL] = useState(false);
  const sel = UX2 ? (ls?.sel ?? null) : selL;
  const cooking = UX2 ? !!ls?.cooking : cookingL;
  const setSel = (v: number | null) => (UX2 ? nav('/stove', { state: { from: 'world', sel: v ?? undefined } }) : setSelL(v));
  const setCooking = (v: boolean) => (UX2 ? (v ? nav('/stove', { state: { from: 'world', sel: sel ?? undefined, cooking: true } }) : undefined) : setCookingL(v));
  const [ingOpen, setIngOpen] = useState(false);
  const ingBtn = useRef<HTMLButtonElement>(null);
  const spreadBtn = useRef<HTMLButtonElement>(null);
  // The dish sheet keeps the keyboard inside itself (reviewer 2026-12-05: Escape closed it, but Tab walked into the page
  // behind it and closing it dropped focus on the body). Same behaviour as the shared dialog.
  const sheetRef = useRef<HTMLDivElement>(null);
  const { isFav, toggle: toggleFav } = useFavorites();
  useEffect(() => {
    if (sel === null) return;
    const back = document.activeElement as HTMLElement | null;
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); setSel(null); return; }
      if (e.key !== 'Tab' || !sheetRef.current) return;
      const nodes = Array.from(sheetRef.current.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')).filter((n) => !n.hasAttribute('disabled') && n.tabIndex !== -1);
      if (!nodes.length) { e.preventDefault(); return; }
      const first = nodes[0]!;
      const last = nodes[nodes.length - 1]!;
      const active = document.activeElement as HTMLElement | null;
      if (!active || !sheetRef.current.contains(active)) { e.preventDefault(); first.focus({ preventScroll: true }); return; }
      if (e.shiftKey && active === first) { e.preventDefault(); last.focus({ preventScroll: true }); }
      else if (!e.shiftKey && active === last) { e.preventDefault(); first.focus({ preventScroll: true }); }
    };
    window.addEventListener('keydown', k);
    // QA 2026-12-05: the sheet was a dialog in name only - focus stayed on BODY when it opened, and the six buttons behind
    // it were still tabbable. Move focus in, and take the rest of the stage out of the tab order while it is open (the
    // backdrop stays live so a tap outside still closes it).
    sheetRef.current?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
    const sheet = sheetRef.current;
    const parent = sheet?.parentElement;
    const behind = parent ? Array.from(parent.children).filter((el) => el !== sheet && !el.classList.contains('sheetback')) : [];
    behind.forEach((el) => el.setAttribute('inert', ''));
    return () => {
      window.removeEventListener('keydown', k);
      behind.forEach((el) => el.removeAttribute('inert'));
      if (back && document.contains(back)) back.focus({ preventScroll: true });
    };
  }, [sel]);
  const [stepIdx, setStepIdx] = useState(0);
  const [done, setDone] = useState(false);
  // UX2: three dishes at a time; «غيّرهم» pages to the next three (wrapping). sel is an index into the full list.
  // Never wraps: pages run forward only; past the last page it asks for fresh dishes (shown names excluded) and, when none
  // are left, says so (QA 2026-12-03: wrapping re-showed served dishes).
  const rec = useRecipes();
  const quota = useQuota();
  // main 2026-12-06: the pages already seen, so a left arrow can walk back through them (five groups, no counter)
  const [trail, setTrail] = useState(startTrail);
  const off = pageOf(trail);
  // Ibrahim via main 2026-12-15: the page carries its own size. The Sundus page opens with one plate and grows to three,
  // so the row can no longer assume three cards.
  const size = sizeOf(trail);
  const sundusPage = onSundusPage(trail);
  // Dishes already served keep their place (nothing the cook has seen moves), and everything from the current page onward is
  // ordered ready -> missing 1 -> missing 2 across ALL batches, not just inside the batch that arrived (QA 3 2026-12-05: a
  // «غيّرهم» batch restarted at ready dishes).
  // how many dishes the server's first answer held: those keep the server's spread order (main 2026-12-05)
  const [spreadEnd, setSpreadEnd] = useState(0);
  useEffect(() => { if (st.round === 0) setSpreadEnd(st.results.length); }, [st.round, st.results.length]);
  // Ibrahim 2026-12-07 (approved mock-up): one name size on every card - 12.5px, two lines, then an ellipsis. The old
  // per-card step-down (15.5px down to 14px until the name fit) is gone on purpose: it gave three cards three type sizes,
  // which is what made the row look uneven. Nothing else changed.
  // main 2026-12-05: a filter that leaks is worse than no filter. The chips are enforced where a page enters the store
  // (useRecipes), but a page restored from sessionStorage - or served before the chip went on - never passed through it.
  // QA caught exactly that on staging: «كاري دجاج» wd-021, economy=false, on the stove with «اقتصادية» on.
  const chipsOn = anyChip(st.prefs);
  const [chipOk, setChipOk] = useState<Set<string> | null>(null);
  /** item 7: the filter chips live in the stove header too, so a cook can change the filter without walking back to the fridge. */
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [safMap, setSafMap] = useState<Map<string, string>>(() => new Map());
  useEffect(() => {
    let live = true;
    void loadTags().then((tags) => {
      if (!live) return;
      // main 2026-12-06: safety notes ride the same load but their own map - they render whatever صحي says
      const sm = new Map<string, string>();
      tags.forEach((t, key) => { if (t.safetyNote && t.safetyNote.trim()) sm.set(key, t.safetyNote); });
      setSafMap(sm);
    });
    return () => { live = false; };
  }, []);
  useEffect(() => {
    let live = true;
    if (!chipsOn) { setChipOk(null); return; }
    setChipOk(null);
    const haveNow = new Set<string>([...st.selection.map((s) => s.id), ...st.pantry]);
    void loadTags().then((tags) => { if (live) setChipOk(new Set(chipFit(st.results, st.prefs, tags, haveNow).map((r) => r.id))); });
    return () => { live = false; };
  }, [st.results, st.prefs, chipsOn]);
  // until the tags are known the list is empty, never unfiltered; when the chips exclude everything the stove says so
  // in the filter's own words and offers the way back, instead of a blank stage (main 2026-12-05).
  const allowed = !chipsOn ? st.results : chipOk ? st.results.filter((r) => chipOk.has(r.id)) : [];
  // Ibrahim via main 2026-12-17: one anonymous count for every page of dishes that actually reached the screen, whatever
  // served it - the phone's own library or the server. It runs after render, is fire-and-forget, and never touches the
  // generation path: no await, no state, and a failure inside ev() is silent by design.
  const shownNow = allowed.length;
  const shownSig = `${st.round}|${st.results.length}|${shownNow}|${st.resultsModel ?? ''}`;
  useEffect(() => {
    if (!shownNow) return;
    const picked = st.lastSelection.length ? st.lastSelection : st.selection;
    ev('dishes_shown', dishesShownPayload(shownNow, st.resultsModel, picked.length));
  }, [shownSig]); // eslint-disable-line react-hooks/exhaustive-deps
  const chipsEmpty = chipsOn && !!chipOk && chipOk.size === 0;
  const sorted = UX2 ? stoveOrder(allowed, off, spreadEnd) : allowed.slice(0, 3);
  const recipes = sorted;
  const [swapBusy, setSwapBusy] = useState(false);
  const [exhausted, setExhausted] = useState(false);
  const [ended, setEnded] = useState(false);
  // a Sundus round that failed for a reason the cook can act on: the arrow stays and says «حاول تاني»
  const [swapFail, setSwapFail] = useState<SwapFail>(null);
  // Ibrahim 2026-12-07: two failed human checks in this session and the stove stops asking for one - the message says so,
  // «ابحث عن أكلة» is the way forward, and no press spends another check (see challengeSession.ts)
  const [challengeOut, setChallengeOut] = useState(() => challengeBlocked());
  // idempotent taps: state updates are async, so the real in-flight guard is a ref (a second tap during the same frame used to slip through)
  const busyRef = useRef(false);
  const n = recipes.length;
  // main 2026-12-06: this array is a dependency of the measuring effect below. Built inline it was a new reference on
  // every render, so that effect re-ran every render, set state, and the screen died with React #185 (Maximum update
  // depth exceeded) - the whole results page was blank. Memoised on the values it is actually made of.
  const shownIdx = useMemo(
    () => (UX2 ? Array.from({ length: Math.max(0, Math.min(size, n - off)) }, (_, k) => off + k) : recipes.map((_, i) => i)),
    [UX2, n, off, size, recipes],
  );
  const rowImgs = stoveCardImages(shownIdx.map((ri) => { const r = recipes[ri]!; return { inventedBy: r.inventedBy, name: r.name, dishType: r.dishType, id: r.id, ingredients: r.ingredients.map((x) => ({ name: x.name })) }; }));
  // one decision for the whole row: when the library has nothing new the row offers Sundus instead of an end line
  // a short library no longer brings Sundus forward (owner voice 2026-12-04 4:29): the quiet «غيّرهم» shows first, and
  // Sundus appears only after a press that came back with nothing new
  // Ibrahim via main 2026-12-14: the fifteen-card ceiling. Once the list holds fifteen, a press has nothing to add.
  // the ceiling only bites on the LAST page: fifteen dishes in hand are five pages to walk, and only the press after
  // the fifth page has nothing to add (Ibrahim via main 2026-12-14)
  const capped = st.results.length >= MAX_DISHES && off + size >= n;
  // Ibrahim via main 2026-12-15: the last page always carries the Sundus offer, so the round is never a dead end.
  const lastPage = !sundusPage && n > 0 && off + size >= n;
  const sw = swapState({ libraryDry: st.libraryDry, exhausted, quotaLeft: quota.remaining > 0, ended, capped, lastPage: lastPage || sundusPage });
  const arrowUi = swapArrow({ state: sw, fail: swapFail });
  // Ibrahim via main 2026-12-14 (point 1): when the library is dry the line names what to add (up to three things, each one
  // the last missing item of more than one dish of this meal) instead of only saying «مفيش غير دول».
  const [addHint, setAddHint] = useState<string | null>(null);
  useEffect(() => {
    if (arrowUi.line !== 'libraryEmpty') { setAddHint(null); return; }
    let alive = true;
    void (async () => {
      const idx = await loadLocalIndex().catch(() => null);
      if (!alive || !idx) return;
      const sel = (st.lastSelection.length ? st.lastSelection : st.selection).map((x) => ({ key: x.id, role: 'main', nameAr: x.nameAr }));
      const ctx = { selected: sel, pantryKeys: [], pantryIngredients: [], excluded: [], servings: 2, invent: false, mealType: st.mealType } as unknown as Context;
      const hint = unlockHint(ctx, idx).map((h) => h.name).filter(Boolean);
      if (alive && hint.length) setAddHint(hint.join(' أو '));
    })();
    return () => { alive = false; };
  }, [arrowUi.line, st.lastSelection, st.selection, st.mealType]);
  // «ناقصك» was repeated on every card when the cards shared the same missing item; one line above the row says it once
  const missOf = (r: (typeof recipes)[number]) => (missing(r) > 0 ? (r.optionalAdditions ?? []) : null);
  const missList = shownIdx.map((ri) => recipes[ri]!).filter(Boolean).map(missOf);
  const sharedMiss = missList.length > 0 && missList.every((m) => m && m.join('|') === missList[0]!.join('|')) ? missList[0] : null;
  const swapNext = async () => {
    if (busyRef.current) return;
    if (challengeOut || challengeBlocked()) { setChallengeOut(true); setSwapFail(null); return; }
    // fifteen cards is the ceiling, and the last page still offers Sundus (Ibrahim via main 2026-12-15): the round REPLACES
    // the last three cards instead of appending a sixteenth, so five pages stay five pages and the button still works.
    // Ibrahim via main 2026-12-15: standing on the Sundus page, a press adds one more plate beside the ones already
    // there (one, then two, then three) and spends one of the day's three generations. Nothing here turns a page.
    // a page the cook walked back from is already in memory: moving forward again returns to it and costs nothing
    if (canWalkForward(trail)) { setTrail((t) => forward(t, 0)); return; }
    if (sundusPage) {
      if (size >= 3) return;
      busyRef.current = true;
      setSwapBusy(true);
      setSwapFail(null);
      try {
        const out = await rec.more([], 1, 'invent');
        if (out.ok && out.recipes.length) {
          st.set({ results: [...st.results, ...byMissing(out.recipes).slice(0, 1)], resultsHead: st.resultsHead });
          setTrail((t) => grow(t, 1));
          setEnded(false);
        } else if (!out.ok) {
          if (out.error === 'CHALLENGE') { if (noteChallengeFail() >= 2) { setChallengeOut(true); setSwapFail(null); } else setSwapFail('challenge'); }
          else if (out.error === 'RATE_DEVICE' || out.error === 'RATE_IP' || out.error === 'RATE_GLOBAL') setSwapFail('quota');
          else { const end = swapEnd(out.error); if (end.kind === 'toast') st.pushToast(end.text); }
        }
      } finally {
        busyRef.current = false;
        setSwapBusy(false);
      }
      return;
    }
    // Ibrahim via main 2026-12-15: the Sundus page opens on the last library page AND when the library is already dry -
    // that second case is the common one (a narrow fridge), and before this the dry press went to a library round that
    // could only come back empty.
    const sundusHere = lastPage || st.libraryDry || exhausted;
    const next = off + 3;
    // the pool already covers the next page: no request, no wait - but never once the library is dry, or the press would keep
    // turning pages of dishes the cook has already seen instead of asking Sundus (Ibrahim, 2026-12-07)
    if (nextPress({ n, off, libraryDry: st.libraryDry, exhausted }) === 'page') { setTrail((t) => forward(t, next)); return; }
    // one request per press. The server answers a library round with every dish it still holds and an AI round with a full
    // page, so there is nothing to top up here - the old loop fired up to 3 requests and then slept 1.5s before letting
    // go of the button (that sleep is what read as a hang and as a dead second tap; main 2026-12-04).
    busyRef.current = true;
    setSwapBusy(true);
    setSwapFail(null);
    try {
      // read before the request: it decides what this press costs. exhausted counts as dry, because a press that came back
      // with nothing usable is followed by a Sundus round, not another library page (main 2026-12-04)
      const dry = st.libraryDry || exhausted;
      // on the last page of a healthy library the press asks Sundus for three new plates, not the next library page
      let out = sundusHere ? await rec.more([], 1, 'invent') : await rec.more([], dry ? 3 : 1);
      // the invention path is a server flag of its own: when it is off, the same press still moves the cook forward with the
      // library round rather than leaving her with a button that answers nothing
      if (sundusHere && !out.ok && out.error === 'UNAVAILABLE') out = await rec.more([], dry ? 3 : 1);
      // main 2026-12-05 (Ibrahim): a press that finds nothing in the library tries Sundus in the SAME press, so the cook never
      // gets an identical screen with no word. Nothing anywhere ends here, on the first press, with the message and a dead button.
      if (!out.ok && (out.error === 'NO_RECIPES' || out.error === 'UNAVAILABLE') && !dry) {
        out = await rec.more([], 3);
        if (!out.ok) { setEnded(true); setExhausted(true); }
      }
      // main 2026-12-06 (the user's Dec-3 rule: a single card must never stand alone): a BOUNDED gather. One answer is usually
      // the whole page (the server sends every dish it still holds on a library round, a full page on an AI round), so this
      // only runs when an answer came back short while the pool is not dry: at most two more asks, never a loop. swapBusy is
      // already on, so the arrow spins while it gathers and it reads as working, not as a hang.
      const GATHER_MAX = 3;
      let got = out.ok ? [...out.recipes] : [];
      let dryNow = st.libraryDry || exhausted || (out.ok && out.libraryExhausted === true);
      for (let attempt = 1; !sundusHere && got.length > 0 && got.length < 3 && attempt < GATHER_MAX && !dryNow; attempt++) {
        const again = await rec.more([], 1);
        if (!again.ok || !again.recipes.length) { dryNow = dryNow || !again.ok; break; }
        got = [...got, ...again.recipes];
        dryNow = dryNow || (again.ok && again.libraryExhausted === true);
      }
      if (got.length && sundusHere) {
        // Ibrahim via main 2026-12-15: a Sundus round is its own page in the trail, not a replacement of the library's
        // last three cards. The first press opens it with one plate; the next presses grow it beside that plate.
        const at = st.results.length;
        st.set({ results: [...st.results, ...byMissing(got).slice(0, 1)], resultsHead: st.resultsHead });
        setTrail((t) => forward(t, at, 1, true));
        setExhausted(false);
        setEnded(false);
      } else if (got.length && capped) {
        // the ceiling on a library round: swap the three cards on this last page for the new ones and stay on it
        st.set({ results: [...st.results.slice(0, Math.max(0, MAX_DISHES - 3)), ...byMissing(got).slice(0, 3)] });
        setExhausted(false);
        setEnded(false);
      } else if (got.length) {
        st.set({ results: [...st.results, ...byMissing(got)].slice(0, MAX_DISHES), resultsHead: Math.min(MAX_DISHES, st.results.length + got.length) }); // the list is ordered from the current page on, so no batch is pinned in place
        setTrail((t) => forward(t, next));
        setExhausted(false);
        setEnded(false);
      } else if (!out.ok) {
        // the check or the allowance is what stopped this round: say it, keep the arrow, let her press again
        if (out.error === 'CHALLENGE') { if (noteChallengeFail() >= 2) { setChallengeOut(true); setSwapFail(null); } else setSwapFail('challenge'); }
        else if (out.error === 'RATE_DEVICE' || out.error === 'RATE_IP' || out.error === 'RATE_GLOBAL') setSwapFail('quota');
        else {
          const end = swapEnd(out.error);
          if (end.kind === 'exhausted') { if (dry) setEnded(true); setExhausted(true); } // already dry and Sundus gave nothing either: that is all there is
          else if (end.kind === 'toast') st.pushToast(end.text);
        }
      }
    } finally {
      busyRef.current = false;
      setSwapBusy(false);
    }
  };
  const immersive = false;
  const [ratingDismissed, setRatingDismissed] = useState(false);
  const [ratingEligible] = useState(() => RATING_SCREEN); // every finished dish (2026-12-04)
  const [geom, setGeom] = useState({ s: 1, ox: 0, oy: 0 });
  const [arrow, setArrow] = useState({ left: 25, right: 25 });
  const stageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!STOVE_SCENE) nav('/', { replace: true });
    else if (!st.results.length) nav('/results', { replace: true });
  }, [nav, st.results.length]);

  useEffect(() => {
    const measure = () => {
      // the stage's own box, not the window: the app column caps at 430px, so desktop windows are wider than the art
      const el = stageRef.current; if (!el) return;
      const vw = el.clientWidth, vh = el.clientHeight;
      const s = Math.max(vw / IW, vh / IH);
      setGeom({ s, ox: (IW * s - vw) / 2, oy: (IH * s - vh) / 2 });
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  const recipe = sel !== null ? recipes[sel] : undefined;
  const total = recipe?.steps.length ?? 0;
  const recorded = useRef<string | null>(null);
  // a finished cook goes into the notebook once (the daftar had no writer before this)
  useEffect(() => {
    if (!done) recorded.current = null;
    if (!done || !recipe || recorded.current === recipe.id) return;
    recorded.current = recipe.id;
    if (UX2) st.set({ selection: [], lastSelection: st.selection.length ? st.selection : st.lastSelection }); // the meal is finished: the picks are released
    recordHistory(recipe); // a finished cook is also a recent recipe («آخر وصفات»)
    if (!DAFTAR) return;
    recordCooked({ id: recipe.id, name: recipe.name, img: stoveCardImage({ inventedBy: recipe.inventedBy, name: recipe.name, dishType: recipe.dishType, id: recipe.id, ingredients: recipe.ingredients.map((x) => ({ name: x.name })) }) });
  }, [done, recipe]);

  const back = () => {
    if (UX2 && (cooking || sel !== null)) { setDone(false); setStepIdx(0); nav(-1); return; }
    if (cooking || sel !== null) { setCooking(false); setDone(false); setSel(null); setStepIdx(0); }
    else nav('/fridge', WORLD ? { state: { from: 'world' } } : undefined);
  };

  const next = () => {
    if (stepIdx < total - 1) setStepIdx((i) => i + 1);
    else setDone(true);
    if ('vibrate' in navigator) navigator.vibrate(10);
  };

  const potX = (i: number) => POT_FX[i]! * IW * geom.s - geom.ox;
  // QA round 9 (via main 2026-12-05): the «مفيش سفرة…» / chip strip used to float at top:62 over the cards and covered their
  // images and titles. When the strip is there the whole pot row moves down by its band, so the strip owns the space above
  // the cards and nothing of a card sits under it.
  const stripOn = UX2 && (st.prefsDropped.length > 0 || !!sharedMiss);
  const potY = POT_FY * IH * geom.s - geom.oy + (stripOn ? 34 : 0);
  // The stage scales by max(vw/IW, vh/IH), so on tall phones the art is wider than the screen and the side pots ride
  // past the edge; the stage clips them. Measured at 360 wide: the third card crosses the right edge above ~855 tall
  // (1px at 860, 13px at 940) and the first card leaves the left edge the same way. Clamp the cards and their tap
  // targets inside the stage so every dish stays whole and tappable at any height.
  const stageW = IW * geom.s - 2 * geom.ox;
  // main 2026-12-06 (Ibrahim's call, via main): «غيّرها» is gone; one quiet arrow on the right of the cards is the only way
  // to the next page. It needs its own strip, so the cards stop short of it instead of running under it.
  // item 4 (Ibrahim, via main 2026-12-06): fixed 104px cards, 14px gap, one centred group, nothing negative. At 390 wide
  // three cards plus two gaps are 340px, so 25px of margin each side. The controls live at the bottom, not beside the cards.
  // Ibrahim via main 2026-12-15 (message 7:17 PM, on his phone): the cards were small and cramped with empty air above
  // them. The card grew by 6px in width and 20px of artwork, the name by one type step, and the gap shrank to 6px so
  // three cards still fit a 360 screen (3x110 + 2x6 = 342, 9px of margin each side). The row is still anchored to the pots
  // from below, so the extra height eats the empty air above the row instead of the stage.
  const CARD_W = 110, CARD_GAP = 6;
  const shownN = shownIdx.length;
  const groupW = shownN * CARD_W + Math.max(0, shownN - 1) * CARD_GAP;
  const slotLeft = (i: number) => Math.round((stageW - groupW) / 2 + i * (CARD_W + CARD_GAP));
  const cls = `stove-stage${immersive ? ' imm-on' : ''}${sel !== null ? ' zoom' : ''}${cooking ? ' cooking' : ''}${filtersOpen ? ' filters-on' : ''}`;
  const showRating = done && ratingEligible && !ratingDismissed;
  // owner 2026-12-05: the cards sit in their own absolutely positioned slots, so nothing makes them equal by itself.
  // Measure the tallest card in the row and give every card that height: a level row with no name cut and no fixed number.
  useLayoutEffect(() => {
    const fit = () => {
      const cards = [...document.querySelectorAll<HTMLElement>('.stove-stage .dish')];
      if (!cards.length) return;
      // the arrows ride the card row: measured, not guessed, because the stage scales with the screen (main 2026-12-06)
      const stage = stageRef.current;
      if (stage && cards[0]) {
        // main 2026-12-06: the stage is wider than the screen, so `right: 4` put half the pill off the edge. The arrows are
        // placed in viewport coordinates, inside the visible box of the stage, with 12px of air from the screen edge.
        const cr = cards[0].getBoundingClientRect(), sr = stage.getBoundingClientRect();
        const visL = Math.max(sr.left, 0), visR = Math.min(sr.right, window.innerWidth);
        void cr; const next = { left: Math.round(visL + 25), right: Math.round(window.innerWidth - visR + 25) };
        // and the setter stays quiet when the numbers did not move: a fresh object is a state change to React even when
        // every field is equal, so this is the second half of the same guard (main 2026-12-06)
        setArrow((prev) => (prev.left === next.left && prev.right === next.right ? prev : next));
      }
      cards.forEach((c) => { c.style.minHeight = ''; });
      const max = Math.max(...cards.map((c) => c.offsetHeight));
      cards.forEach((c) => { c.style.minHeight = `${max}px`; });
      // main 2026-12-10 (Ibrahim): a card contains its own text, always. Measure the deepest thing inside each card against
      // the card's inner floor (its bottom padding edge); a card whose content reaches past that floor grows by the
      // overflow, and the row re-equalises to the new tallest. So no copy, font or screen size can print text outside a
      // card's border - not by a line and not by a pixel.
      let grown = 0;
      cards.forEach((c) => {
        const cr = c.getBoundingClientRect(), cs = getComputedStyle(c);
        const floor = cr.bottom - parseFloat(cs.paddingBottom) - parseFloat(cs.borderBottomWidth);
        let deepest = 0;
        c.querySelectorAll<HTMLElement>('*').forEach((el) => {
          const r = el.getBoundingClientRect();
          if (r.height > 0 && r.width > 0) deepest = Math.max(deepest, r.bottom);
        });
        if (deepest > floor) {
          c.style.minHeight = `${Math.round(c.offsetHeight + Math.ceil(deepest - floor))}px`;
          grown = Math.max(grown, c.offsetHeight);
        }
      });
      if (grown) cards.forEach((c) => { c.style.minHeight = `${grown}px`; });
      // main 2026-12-10 (Ibrahim): the note strips - the «صحي» chip row, «ناقصك …» and the empty-chips line - own a band at
      // the top of the stage. The cards are anchored to the pots from below, so a taller card (or a smaller screen) pushes a
      // card's top up into that band. Measure the band's floor and the row's ceiling here, and drop the cards by the overlap:
      // no strip ever crosses a card, at any screen size, whatever the card's own height is. The offset lives in a custom
      // property, so the bob animation on the card itself still composes with it.
      if (stage) {
        stage.style.setProperty('--cardshift', '0px');
        const strips = [...stage.querySelectorAll<HTMLElement>('.lines')];
        // Ibrahim via main 2026-12-15 (voice, on his phone): the chips row is part of the band too, not only the note
        // strips. His phone renders the row larger than the emulator, the row grew, and the card tops rode up over it -
        // he circled a card-shaped cover sitting on the chips. The topbar's own bottom is in the floor now, so no card
        // can cross that row at any text size, and a wrapped row pushes the cards down instead of being covered.
        const topbar = stage.querySelector<HTMLElement>('.topbar');
        const floor = Math.max(
          strips.reduce((m, el) => Math.max(m, el.getBoundingClientRect().bottom), 0),
          topbar ? topbar.getBoundingClientRect().bottom : 0,
        );
        const top = Math.min(...cards.map((c) => c.getBoundingClientRect().top));
        // 6px covers the card's own 5px bob, so the row never touches the band at the top of its float.
        // Ibrahim via main 2026-12-15: 14px instead of 6, so the row has clean air under the filter chips instead of
        // sitting on them; the 5px bob is inside the 14 and still never crosses the band.
        stage.style.setProperty('--cardshift', `${Math.max(0, Math.round(floor + 14 - top))}px`);
      }
    };
    fit();
    window.addEventListener('resize', fit);
    document.fonts?.ready.then(fit).catch(() => {});
    return () => window.removeEventListener('resize', fit);
  }, [shownIdx, sel, filtersOpen]);

  // Every hook above runs on every render. This guard used to sit before the useLayoutEffect, so the moment the results
  // emptied while the stove was still mounted (leaving it for the home camera) React saw one hook fewer and the whole app
  // fell to a blank screen - React #300, 2026-12-07, from the «ابحث عن أكلة» button on the blocked line.
  if (!STOVE_SCENE || !st.results.length) return null;

  const status = (r: (typeof recipes)[number]) => r.matchStatus === 'fully_matched' ? S.stove.okAll : S.stove.missOne;
  // owner rule (Ibrahim, 11 Dec 2026, via main): a filter that is on stays visible after its panel closes. The button used
  // to say nothing once the panel shut, so a live chip looked off while the request still carried it.
  const activeFilters = (['healthy', 'quick', 'economy'] as const).filter((k) => !!st.prefs[k]).length;
  // one filter on: the button says its name; two or more: it says how many. No filter: «الفلتر».
  const activeKeys = (['healthy', 'quick', 'economy'] as const).filter((k) => !!st.prefs[k]);
  const filterName = activeKeys.length === 1 && activeKeys[0] ? CHIP_LABEL[activeKeys[0]] : activeKeys.length > 1 ? `${U.stove.filter} (${arNum(activeKeys.length)})` : null;
  return (
    <div ref={stageRef} className={cls} role="region" aria-label={S.stove.title} style={{ ['--oz' as string]: sel !== null ? OZ[Math.max(0, shownIdx.indexOf(sel))] : '50% 40%' }}>
      <div className="artwrap">
        {(!WORLD || sel === null) && <div className={`plate${WORLD ? ' pill' : ''}`} style={WORLD ? undefined : { top: 0.725 * IH * geom.s - geom.oy }}>{S.app.credit}</div>}
        <img className="art" src="/art/scene/scene-stove-2x.webp" alt="" draggable={false} />
      </div>

      {shownIdx.map((_, i) => (
        <div key={`steam-${i}`} className="steam" style={{ left: potX(i) - 17, top: potY - 46 }} aria-hidden><i /><i /><i /></div>
      ))}

      {/* Ibrahim via main 2026-12-07: the header names the meal only. The count chip («فردين») is gone: the dish opens on its
          own count now, so a number here said nothing true about the dishes below it. */}
      <div className="topbar">
        <span className="tag plain">{S.meals[st.mealType]}</span>
        {/* Ibrahim via main 2026-12-15: with a filter on, the button names the filter («صحي»), not «الفلتر», and a press on it
            opens nothing: the only thing it could show is the menu that is already applied. */}
        <button type="button" className={`tag${filtersOpen || activeFilters ? ' on' : ''}`} aria-expanded={activeFilters ? false : filtersOpen} aria-controls="stove-filters"
          aria-pressed={activeFilters > 0} aria-label={filterName ?? U.stove.filter}
          onClick={() => { if (activeFilters === 0) setFiltersOpen((o) => !o); }}>{filterName ?? U.stove.filter}</button>
        <button type="button" className="tag" onClick={back}>{S.stove.back}</button>
      </div>
      {/* item 7 (Ibrahim via main 2026-12-07): the filters are reachable from the stove itself, not only from the fridge. */}
      {filtersOpen && (
        <div className="lines stovefilters" id="stove-filters" role="group" aria-label={U.stove.filter}>
          {CHIP_KEYS.map((k) => (
            <button key={k} type="button" className={`pref${st.prefs[k] ? ' on' : ''}`} aria-pressed={!!st.prefs[k]}
              onClick={() => { st.set({ prefs: { ...st.prefs, [k]: !st.prefs[k] } }); setFiltersOpen(false); }}>{CHIP_LABEL[k]}</button>
          ))}
        </div>
      )}

      {UX2 && (st.prefsDropped.length > 0 || sharedMiss) && (
        <div className="lines">
          {st.prefsDropped.map((k) => <div key={k} className={`filterline${k === 'hearty' ? ' calm' : ''}`} role="note">{k === 'hearty' ? U.results.noSpread : U.results.chipUnavailable(k as 'healthy' | 'quick' | 'economy', (['healthy', 'quick', 'economy'] as const).filter((c) => st.prefs[c] && !st.prefsDropped.includes(c)))}</div>)}
          {sharedMiss && <div className="missline" role="note">{`ناقصك ${sharedMiss.join(' و')}`}</div>}
        </div>
      )}
      {chipsEmpty && (
        <div className="lines" role="note">
          {/* the filter's own words, in full (the strip's line clamps to one row), and the topbar's «↩ التلاجة» is the way back */}
          <div className="missline" style={{ whiteSpace: 'normal' }}>{st.prefs.economy && !st.prefs.healthy && !st.prefs.quick ? t.api.economyNoneHint : t.api.chipsNoneHint}</div>
        </div>
      )}
      {UX2 && sel === null && shownIdx.map((ri, i) => { const r = recipes[ri]!; return (
        <button key={`pot-${r.id}`} type="button" className="pothit" aria-label={r.name} style={{ left: slotLeft(i) - 6, top: potY + 18 }}
          onClick={() => { setSel(ri); setDone(false); setStepIdx(0); }} />
      ); })}
      <div className="pots">
        {shownIdx.map((ri, i) => { const r = recipes[ri]!; return (
          <div key={r.id} className="dish-pos" style={{ left: slotLeft(i), top: potY - 10 }}>
            <button type="button" className={`dish${sel === ri ? ' on' : ''}${r.inventedBy ? ' invent' : ''}`}
              onClick={() => { setSel(ri); setCooking(false); setDone(false); setStepIdx(0); }}>
              <CardArt key={r.id} src={rowImgs[i] ?? ""} />
              {/* main 2026-12-05: a saved dish shows a badge on the drawing's top corner - the corner the «ناقصك»
                  chip at the card's floor never reaches - so the heart is visible while scrolling past the stove,
                  not only inside the opened sheet. Decoration: px, never rem, so the phone's text size cannot grow it. */}
              {isFav(r.id) && <><span className="fav" aria-hidden>♥</span><span className="sr-only">{S.favorites.title}</span></>}
              {/* main 2026-12-10 (Ibrahim, on a real phone): the «بشروط» badge has its own line above the name. Inside the
                  chip row it took 66 of the row's 86px and squeezed «ناقصك …» into a one-letter column, which grew the card
                  past the top of the screen. Its own line leaves the chip row its full width. */}
              <HealthBadge id={r.id ?? ''} className="stove-badge" />
              <CardName text={cardTitle(r)} />
              {/* Ibrahim via main 2026-12-15 (item 5): the card of an invented dish says so in one small line under the
                  name, so a dish from Sundus is never mistaken for one from the library. */}
              {r.inventedBy ? <div className="inventline" data-testid="card-invented">{S.stove.inventedBy}</div> : null}
              {/* QA round 9 (via main 2026-12-05): the time the dish takes is on the card, not only inside the sheet. The
                  numbers already exist (totalTimeMinutes); no cost is shown - there is no price in the library. */}
              {/* Ibrahim via main 2026-12-15 (QA on the real preview): a dish served without times printed «٠ دقيقة» on its
                  card, which reads as a broken card. No time at all is the honest answer, so the line is left out and the
                  card keeps its height; the same guard also catches a negative or unusable number. */}
              {UX2 && Math.round(activeShown(r)) > 0 ? <div className="time" data-testid="card-time">{S.results.mins(Math.round(activeShown(r)))}</div> : null}
              {/* item 6.3 (Ibrahim, via main 2026-12-06): the number on the card is the active time; a dish that also waits
                  says how long, and what kind of wait, in one small badge under it. No wait = one clean number, no badge. */}
              {UX2 && waitBadge(r) ? <div className="waitbadge" data-testid="card-wait">{waitBadge(r)}</div> : null}
              {/* main 2026-12-05 (Ibrahim): with the صحي filter on, a dish that is healthy only with a catch says the catch under its name,
                  so nobody presses صحي and gets a dish that is not healthy as it stands. Full text, never cut. */}
              {/* Ibrahim via main 2026-12-06: the condition note is shown nowhere, the card included */}
              {/* main 2026-12-06: a safety note is not a verdict. It shows on the card whatever the صحي filter and whatever
                  the tag says, because af-010 lost «حساسية مكسرات» the moment it stopped being صحي. */}
              {safMap.get(r.id ?? '') ? <div className="safety" data-testid="card-safety">{safMap.get(r.id ?? '')}</div> : null}
              {/* owner 2026-12-05: the chip row keeps its height whether or not a card has a chip, so a dish with nothing
                  missing lines up with one that is missing something. The slot is always there; only its contents vary. */}
              <div className="meta">
                {UX2 && missing(r) > 0 && !sharedMiss && <span className="miss">{missing(r) >= 3 ? `${S.results.shopping}: ` : 'ناقصك '}{missCopy(r.optionalAdditions ?? [])}</span>}
                {!UX2 && r.matchStatus !== 'unknown' && <span className={`st${r.matchStatus === 'fully_matched' ? '' : ' miss'}`}>{status(r)}</span>}
              </div>
            </button>
          </div>
        ); })}
      </div>

      {recipe && sel !== null && <button type="button" className="sheetback" aria-label={S.common.closeBackdrop} onClick={() => setSel(null)} />}
      {recipe && (
        <div className={`sheet${ingOpen ? ' ingsopen' : ''}`} ref={sheetRef} role="dialog" aria-modal="true" aria-label={recipe.name}>
          {/* Owner 2026-12-05: the sheet is a scrolling body with a real footer under it, so the «يلا نطبخ» button is
              never covered by the «المكونات» chip or by content that grew above it, and the last block is never half
              hidden behind the button. The footer is a sibling in the flow, not a sticky child over the text. */}
          {/* QA 2026-12-05: the header was inside the scrolling body, so scrolling the ingredient list carried the title,
              the ♡ and the «×» away with it - at 390x600 the «×» ended up off screen and the sheet could not be closed
              without scrolling back up. It is a pinned row inside the sheet now: header, then the only scrolling body,
              then the footer. */}
          <div className="sheettop">
            <h2>{recipe.name}</h2>
            <button type="button" className={`sheetheart${isFav(recipe.id) ? ' on' : ''}`} aria-pressed={isFav(recipe.id)}
              aria-label={S.favorites.title} onClick={() => toggleFav(recipe)}>{isFav(recipe.id) ? '♥' : '♡'}</button>
            <button type="button" className="sheetx" aria-label={S.common.close} onClick={() => setSel(null)}>×</button>
          </div>
          <div className="sheetbody">
          {recipe.description ? <p className="desc">{recipe.description}</p> : null}
          {/* QA 2026-12-08 (item 6): «٥ خطوات · تحضير ١٥ دقيقة · طبخ ٤ ساعات ونص · تتبيل ٣ ساعات» broke «ساعات» alone onto
              a third line, so the number lost its unit. Each phrase is one unbreakable piece now and the line only breaks
              between phrases; the « · » travels with the phrase it follows, never starting a line. */}
          <div className="sum">{[S.stove.summary(recipe.steps.length, UX2 || recipe.matchStatus === 'unknown' ? null : recipe.matchStatus === 'fully_matched'), ...(UX2 ? timeLines(recipe) : [])].filter(Boolean).map((seg, k, all) => <span key={k}>{seg}{k < all.length - 1 ? ' · ' : ''}</span>)}</div>
          {/* Ibrahim via main 2026-12-06: no healthyCondition note on the dish page */}
          {safMap.get(recipe.id ?? '') ? <p className="sheetsafety" data-testid="sheet-safety">{safMap.get(recipe.id ?? '')}</p> : null}
          {UX2 && dishTip(recipe)
            ? <div className="tipbox"><b>{RECIPE_COPY.tipPrefix.trim()}</b> {dishTip(recipe)}</div>
            : UX2 ? null : (
              <details className="stepsbox">
                <summary>{S.stove.showSteps}</summary>
                <ol>
                  {[...recipe.steps].sort((a, b) => a.order - b.order).map((sp) => <li key={sp.order}>{sp.instruction}</li>)}
                </ol>
              </details>
            )}
          {UX2 && <DishStoryButton name={recipe.name} />}
          {UX2 && (
            <button type="button" ref={spreadBtn} className={`spreadToggle${st.prefs.complete ? ' on' : ''}`} aria-pressed={!!st.prefs.complete} data-testid="sheet-spread-pill"
              onClick={() => st.set({ prefs: { ...st.prefs, complete: !st.prefs.complete } })}>
              {/* owner via main 2026-12-05: the sheet pills look tappable - full-width row with a large chevron that flips open,
                  the same «اعرض/إخفاء» clarity the cook-flow pill got. */}
              <span>{S.prefs.complete}</span>
              <svg aria-hidden viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className={`sheetChev${st.prefs.complete ? ' on' : ''}`}><path d="M6 9l6 6 6-6" /></svg>
            </button>
          )}
          {UX2 && <CompleteSpread dish={recipe} compact={!st.prefs.complete} full={!!st.prefs.complete} />}
          {/* Owner 2026-12-05 (via main): «المكونات» behaves exactly like «سفرة كاملة» - the pill sits in the sheet and the
              content it controls opens directly underneath it, in place. It used to live in the footer, so its list opened
              above it and off the top of the body while the pill stayed put. Same classes and attributes as the spread pill,
              so the two can never drift. */}
          {UX2 && (
            <button type="button" ref={ingBtn} className={`spreadToggle${ingOpen ? ' on' : ''}`} aria-expanded={ingOpen} aria-controls="dish-ings"
              onClick={() => setIngOpen((o) => {
                const next = !o;
                // the pill is the last thing in a scrolling body, so on a long dish it can sit half under the footer; opening it
                // brings the pill to the top of the body, which puts the list it controls directly under it and on screen
                // scrolling the ingredients pill to the top left the spread pill straddling the scroll edge, and a pill cut in half
                // reads as broken. The scroll stops on the spread pill instead, so both pills stay whole above the list.
                if (next) requestAnimationFrame(() => spreadBtn.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }));
                return next;
              })}>
              {/* Ibrahim 2026-12-06 (via main): the count stays visible when the list is open, so the row never loses its size.
                  main 2026-12-07: it stays, and it counts the whole list, not the rows a phone fits. It only read as a lie while
                  the list carried its own 42vh scroller inside the scrolling sheet and three rows could not be reached at all;
                  with that cap gone (see .ingList in stove-scene.css) every row the number names is reachable, and the number is
                  also the only sign that there are rows below the fold. */}
              <span>{`${ingOpen ? 'إخفاء المكونات' : 'المكونات'} (${arNum(recipe.ingredients.length)})`}</span>
              <svg aria-hidden viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className={`sheetChev${ingOpen ? ' on' : ''}`}><path d="M6 9l6 6 6-6" /></svg>
            </button>
          )}
          {UX2 && ingOpen && (
            <ul className="ingList" id="dish-ings" aria-label={S.detail.ingredients}>
              {/* Ibrahim via main 2026-12-07 (9:07pm): the sheet is one plain list again - the موجود/ناقص split is gone. */}
              {recipe.ingredients.map((ing, k) => (
                <li key={k}><span>{ing.name}</span><b>{ingredientAmount(ing, (loadServings(recipe.id ?? '') ?? recipe.servings) / (recipe.servings || 1))}</b></li>
              ))}
            </ul>
          )}
          </div>
          <div className="sheetfoot">
            <button type="button" className="go" onClick={() => { if (UX2) { goCook(nav, recipe, st.servings); return; } setCooking(true); setStepIdx(0); setDone(false); }}>{U.cook.start}</button>
          </div>
        </div>
      )}

      <div className="cook">
        {recipe && (
          <div className="stepcard">
            <img className="cookSham" src={done || stepIdx === total - 1 ? '/art/mascot/girl/celebrate.webp' : '/art/mascot/girl/cooking.webp'} alt="" draggable={false} />
            {showRating ? (
              <RatingScreen onClose={() => setRatingDismissed(true)} dishId={recipe?.id} dishName={recipe?.name} />
            ) : done ? (
              <>
                <div className="cnt">{recipe.name}</div>
                <div className="txt">{S.stove.finish}</div>
                <div className="stepnav">
                  <button type="button" className="primary" onClick={() => { st.set(prefsReset()); nav('/', { state: { stage: 'results' } }); }}>{S.cook.home}</button>
                </div>
              </>
            ) : (
              <>
                <div className="cnt" aria-live="polite">{S.stove.step(stepIdx + 1, total)}</div>
                <div className="txt">{recipe.steps[stepIdx]?.instruction}</div>
                <div className="stepnav">
                  {stepIdx > 0 && <button type="button" onClick={() => setStepIdx((i) => Math.max(0, i - 1))}>{S.stove.prev}</button>}
                  <button type="button" className="primary" onClick={next}>{stepIdx === total - 1 ? S.stove.finish : S.stove.next}</button>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* main 2026-12-06 (Ibrahim's call, via main): one quiet arrow on the right of the cards, and nothing else. No
          «غيّرها» button, no line announcing Sundus, no separate AI offer. The same arrow pages the library while it has
          dishes, and when the library is dry the same press spends one generation - silently. It stops only when the
          library and the allowance are both gone, and that is the one line it ever shows. */}
      {UX2 && sel === null && n > 0 && (
        <>
          {canBack(trail) && (
            <button type="button" className="swaparrow back" aria-label={U.results.back}
              style={{ right: arrow.right }}
              onClick={() => setTrail((t) => trailBack(t) ?? t)}>
              <span>{U.results.back}</span><ChevronRight size={14} aria-hidden strokeWidth={2.4} />
            </button>
          )}
          {arrowUi.show && !challengeOut && (
            <button type="button" className={`swaparrow${arrowUi.label === 'sundus' && (lastPage || sundusPage) ? ' sundus' : ''}`} aria-label={arrowUi.label === 'retry' ? U.results.retry : arrowUi.label === 'sundus' ? U.results.sundusOffer : U.results.swap}
              style={arrowUi.label === 'sundus' && (lastPage || sundusPage) ? undefined : { left: arrow.left }}
              disabled={swapBusy || arrowUi.locked} aria-busy={swapBusy || undefined}
              onClick={() => void swapNext()}>
              {swapBusy ? <Loader2 className="swapspin" size={14} aria-hidden data-testid="swap-busy" /> : <ChevronLeft size={14} aria-hidden strokeWidth={2.4} />}<span>{arrowUi.label === 'retry' ? U.results.retry : arrowUi.label === 'sundus' ? U.results.sundusOffer : U.results.swap}</span>
            </button>
          )}
        </>
      )}
      {/* QA 4: the quota message was a card-shaped pill sitting among the dish cards, reading like a broken card. It is
          one quiet line now, clear of the mascot's bubble. */}
      {sel === null && challengeOut && (
        <div className="quotaline challengeline" role="note" data-testid="challenge-blocked" style={{ whiteSpace: 'normal' }}>
          <div>{U.results.challengeBlocked}</div>
          <div style={{ marginTop: 4 }}>{U.results.challengeLater}</div>
          <button type="button" className="swaparrow" style={{ position: 'static', margin: '10px auto 0' }} onClick={() => nav('/?search=1')}>{U.results.searchDish}</button>
        </div>
      )}
      {sel === null && !swapBusy && !challengeOut && arrowUi.line && (
        <div className="quotaline" role="note" data-testid="swap-line">
          {arrowUi.line === 'challenge' ? U.results.challenge : arrowUi.line === 'quota' ? U.results.quotaLine : addHint ? U.results.addHint(addHint) : U.results.libraryEmpty}
        </div>
      )}
      {sel === null && <div className="bubble">{recipes.length === 1 ? S.stove.bubbleOne : S.stove.bubblePick}</div>}
      {sel === null && <img className="shamsoon" src="/art/mascot/girl/wave.webp" alt="" draggable={false} />}
    </div>
  );
}
