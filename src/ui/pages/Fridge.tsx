import { useCallback, useEffect, useRef, useState } from 'react';
import { HEALTHY_UI } from '@/lib/library/healthyGate';
import { useLocation, useNavigate } from 'react-router-dom';
import { CATALOG, useStore } from '../app/store';
import { fridgeKey, refreshRecentSnapshot } from '../hooks/recentDishes';
import type { MealType } from '../contract';
import type { TaxonomyCategory } from '../../contract/taxonomy';
import { OPENING_SCENE } from '../components/home/sceneFlag';
import { S } from '../strings/ar';
import { ContextBar } from '../components/world/ContextBar';
import { UX2, WORLD } from '../components/world/worldFlag';
import { ev } from '@/lib/ev';
import { addCustom, getCustom, removeCustom, useCustom } from '../components/ux2/customStore';
import { U } from '../components/ux2/copy';
import '../components/fridge/fridge-scene.css';

/** Interactive fridge scene v2 - designer spec fridge-v2-spec (2026-12-02), the owner's seven points from the
 *  8:34 voice note. One connected scene, zero page hops: shamsoon intro + meal pick -> camera zoom (1->1.65) ->
 *  wide single-column ingredient cards (image + name + check circle) -> one bottom sheet (servings + prefs with
 *  defaults) -> results. No bottom nav, no basket bubble; picks show in a top counter. Behind VITE_OPENING_SCENE.
 *  Touch-layer lesson from dc7fc41: every transparent overlay over the scene is pointer-events:none. */
/** Owner ruling 2026-12-05: three meals only - the same three the kitchen board offers. «لقمة خفيفة» and «أي وقت»
 *  are gone from both entry paths. */
const MEALS: MealType[] = ['breakfast', 'lunch', 'dinner'];
type PrefId = 'any' | 'healthy' | 'quick' | 'budget';
/** Owner ruling 2026-12-05: four chips. «سفرة كاملة» left this row - a spread is the default for every meal now
 *  (useRecipes always asks for hearty), and the spread panel in the dish sheet keeps its own pill. */
// main 2026-12-06: صحي is closed until the review lands (src/lib/library/healthyGate.ts), so the chip is not offered
const PREFS: PrefId[] = HEALTHY_UI ? ['any', 'healthy', 'quick', 'budget'] : ['any', 'quick', 'budget'];

const GROUPS: { id: TaxonomyCategory; name: string; color: string }[] = [
  { id: 'protein', name: S.fridge.catProtein, color: '#C0522F' },
  { id: 'vegetables', name: S.fridge.catVeg, color: '#4E7C3A' },
  { id: 'carbs', name: S.fridge.catCarbs, color: '#B4781F' },
  { id: 'dairy', name: S.fridge.catDairy, color: '#437AA0' },
  { id: 'extras', name: S.fridge.catExtras, color: '#7a5aa0' },
];

export default function Fridge() {
  const nav = useNavigate();
  const loc = useLocation();
  const { set, mealType: storeMeal, selection: storeSel, servings: storeServings, prefs: storePrefs } = useStore();
  // entered from the kitchen world: the meal is already chosen on the board, so no meal chips; the door opens by itself
  const fromWorld = WORLD && (loc.state as { from?: string } | null)?.from === 'world';
  const tiles = CATALOG.filter((c) => c.image);
  const [geom, setGeom] = useState({ s: 1, oy: 0 });
  const stageRef = useRef<HTMLDivElement>(null);
  // QA 2026-12-05: the ingredient list is 1691px of content in a 565px window with nothing saying it scrolls,
  // so the grid looked cut off at the edge. The app's own «في مكونات تحت ⬇» pill shows while there is more below.
  const listRef = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState(false);
  useEffect(() => {
    // cover-mapping against the stage box (the app column caps at 430px): same maths as the stove pots
    const measure = () => {
      const el = stageRef.current; if (!el) return;
      const vw = el.clientWidth, vh = el.clientHeight;
      const sc = Math.max(vw / 822, vh / 1461);
      setGeom({ s: sc, oy: (1461 * sc - vh) / 2 });
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);
  const [open, setOpen] = useState(false);
  // Reviewer 2026-12-05: the meal chip jumped back to «أي وقت» on every load while the picks survived. It now starts
  // from the meal the request store kept beside them (the world map still overrides it on arrival).
  const [meal, setMeal] = useState<MealType>(MEALS.includes(storeMeal) ? storeMeal : 'lunch');
  // UX2: coming back to edit keeps the picks (the store holds them until the meal is finished)
  const [picked, setPicked] = useState<string[]>(() => (UX2 ? storeSel.map((x) => x.id).filter((id) => CATALOG.some((c) => c.id === id && c.image) || getCustom().some((c) => c.id === id)) : []));
  const custom = useCustom();
  const [typed, setTyped] = useState('');
  const [addMsg, setAddMsg] = useState('');
  const [sheet, setSheet] = useState(false);
  // servings is not asked in the fridge any more: the store value rides along untouched until the dish screen
  const [servings] = useState(UX2 ? storeServings : 2);
  // QA 2026-12-05: the chips came back off after a reload while the picks and the meal survived, so «اقتصادي» looked saved and
  // was not. All three chips start from the request store, exactly like the meal and the picks do.
  const [prefSet, setPrefSet] = useState<PrefId[]>(() => [
    ...(HEALTHY_UI && storePrefs.healthy ? ['healthy' as const] : []), ...(storePrefs.quick ? ['quick' as const] : []), ...(UX2 && storePrefs.economy ? ['budget' as const] : []),
  ]);
  // main 2026-12-08 (QA 1): the chips only reached the request store inside go(), so «سريعة» came back off after a reload
  // while the meal and the picks survived. Each tap is written to the store now, the way the meal is.
  const togglePref = (p: PrefId) => {
    const next: PrefId[] = p === 'any' ? [] : !UX2 ? [p] : prefSet.includes(p) ? prefSet.filter((x) => x !== p) : [...prefSet, p];
    setPrefSet(next);
    set({ prefs: { healthy: next.includes('healthy'), quick: next.includes('quick'), economy: UX2 && next.includes('budget') } });
  };
  const isOn = (p: PrefId) => (p === 'any' ? prefSet.length === 0 : prefSet.includes(p));
  const [pose, setPose] = useState<'wave' | 'cheer'>('wave');
  const [cat, setCat] = useState<'all' | TaxonomyCategory>('all');
  // temporary debug instrumentation (?debug=1) per main 8:30: visible on-screen tap log for the owner's phone
  const debug = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('debug') === '1';
  const [taps, setTaps] = useState<string[]>([]);
  useEffect(() => {
    if (!debug) return;
    const h = (e: PointerEvent) => {
      const t = e.target as HTMLElement | null;
      const cls = (t?.className ?? '').toString().split(' ').slice(0, 2).join('.');
      setTaps((prev) => [`${Math.round(e.clientX)},${Math.round(e.clientY)} ${t?.tagName ?? '?'}.${cls}`, ...prev].slice(0, 6));
    };
    window.addEventListener('pointerdown', h, true);
    return () => window.removeEventListener('pointerdown', h, true);
  }, [debug]);

  useEffect(() => {
    if (!fromWorld) return;
    const t = window.setTimeout(() => { setOpen(true); setPose('cheer'); window.setTimeout(() => setPose('wave'), 1600); }, 350);
    return () => window.clearTimeout(t);
  }, [fromWorld]);

  useEffect(() => {
    if (!OPENING_SCENE) nav('/', { replace: true });
  }, [nav]);

  const pickMeal = useCallback((m: MealType) => {
    setMeal(m);
    // main 2026-12-08 (QA 4): the chip only lived in this page's state until the cook went on, so a reload brought back
    // «غداء» while the picks survived. It is written to the store (and so to the request store) the moment it is tapped.
    set({ mealType: m });
    setOpen((was) => {
      if (was) return was;
      setPose('cheer');
      window.setTimeout(() => setPose('wave'), 1600);
      if ('vibrate' in navigator) navigator.vibrate(10);
      return true;
    });
  }, [set]);

  const toggle = useCallback((id: string) => {
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  }, []);
  // UX2: keep the store copy in step with the picks, so leaving (phone back, gear) and returning loses nothing
  useEffect(() => {
    if (!UX2) return;
    const chosen = [...tiles.filter((t) => picked.includes(t.id)).map((t) => ({ id: t.id, nameAr: t.nameAr })), ...getCustom().filter((c) => picked.includes(c.id))];
    set({ selection: chosen });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [picked]);

  const [needOne, setNeedOne] = useState(false);
  const go = useCallback(() => {
    // main 2026-12-08 (QA): with an empty fridge the button looked live and the tap did nothing visible. It now opens the
    // fridge and says what is missing, so the tap always has an answer on screen.
    if (picked.length === 0) { setNeedOne(true); setOpen(true); return; }
    const chosen = [...tiles.filter((t) => picked.includes(t.id)).map((t) => ({ id: t.id, nameAr: t.nameAr })), ...(UX2 ? getCustom().filter((c) => picked.includes(c.id)) : [])];
    set({
      selection: chosen, // Loading guards on selection; lastSelection is the restore copy
      lastSelection: chosen,
      mealType: meal,
      servings,
      // أي حاجة = all off, صحي = healthy, سريعة = quick, اقتصادية = economy (sent to the API and applied server-side).
      // complete is left alone: it is the dish sheet's spread panel, not a filter, and it starts closed.
      prefs: { healthy: prefSet.includes('healthy'), quick: prefSet.includes('quick'), economy: UX2 && prefSet.includes('budget') },
    });
    // main 2026-12-08 (QA): a SECOND «يلا نشوف» from the same fridge sent the identical request, because the recent list
    // is frozen per fridge and only a finished cook re-froze it. Entering from the fridge re-freezes it with the dishes the
    // last round showed, so the next round ranks those back; a reload never passes through here, so it stays stable.
    refreshRecentSnapshot(fridgeKey(chosen, meal), true);
    ev('ingredients_pick');
    nav('/loading');
  }, [tiles, picked, meal, servings, prefSet, set, nav]);

  if (!OPENING_SCENE) return null;
  const updateMore = useCallback(() => {
    const el = listRef.current;
    if (!el) return;
    setMore(open && el.scrollTop + el.clientHeight < el.scrollHeight - 24);
  }, [open]);
  useEffect(() => { const t = window.setTimeout(updateMore, 260); return () => window.clearTimeout(t); }, [updateMore, cat, picked.length, open]);
  const stageCls = `fridge-stage${open ? ' zoom' : ''}${picked.length ? ' has' : ''}${sheet ? ' sheetup' : ''}`;
  // empty open fridge: Sundus asks what is in the kitchen, in the free strip beside her (never over the cards)
  const kitchenAsk = open && !sheet && picked.length === 0;
  const bubble = kitchenAsk ? S.fridge.kitchenAsk : sheet || open ? '' : picked.length ? S.fridge.picked : open ? S.fridge.openBubble : S.fridge.introBubble;
  return (
    <div ref={stageRef} className={stageCls} role="region" aria-label={S.fridge.title}>
      <div className="artwrap">
        <div className={`plate${WORLD ? ' pill' : ''}`} style={WORLD ? undefined : { top: 0.645 * 1461 * geom.s - geom.oy }}>{S.app.credit}</div>
        <img className="art closed" src="/art/scene/fridge-closed-2x.webp" alt="" draggable={false} />
        <img className="art open" src="/art/scene/fridge-open-2x.webp" alt="" draggable={false} aria-hidden={!open} />
      </div>
      <div className="burst" aria-hidden />
      {fromWorld ? (
        <ContextBar ingredients={picked.length} />
      ) : (
        <div className="topbar" aria-hidden={!open}>
          <span className="tag">{S.meals[meal]}</span>
          <span className="tag" aria-live="polite">{S.fridge.pickedCount(picked.length)}</span>
        </div>
      )}

      <div className="rail" role="tablist" aria-label={S.fridge.catTitle} aria-hidden={!open}>
        {[{ id: 'all' as const, name: S.fridge.catAll, color: '#7a3d12' }, ...GROUPS.filter((g) => tiles.some((t) => t.category === g.id))].map((g) => (
          <button key={g.id} type="button" role="tab" aria-selected={cat === g.id} tabIndex={open ? 0 : -1}
            className={`cat${cat === g.id ? ' on' : ''}`} style={{ ['--cc' as string]: g.color }} onClick={() => setCat(g.id)}>
            <span className="ic" aria-hidden /><span className="cn">{g.name}</span>
          </button>
        ))}
      </div>

      <div className="gridpanel" aria-hidden={!open}>
        {more && <div className="morefade" aria-hidden />}
        <div className="gscroll" role="group" aria-label={S.fridge.title} ref={listRef} onScroll={updateMore}>
          {UX2 && (
            <section className="addbox" aria-label={U.fridge.addTitle}>
              <div className="addtitle">{U.fridge.addTitle}</div>
              <form className="addrow" onSubmit={(e) => {
                e.preventDefault();
                const r = addCustom(typed);
                if (r.ok) {
                  const tile = tiles.some((t) => t.id === r.ing.id);
                  if (tile) removeCustom(r.ing.id); // a known ingredient with a tile in the fridge: just pick that tile
                  setPicked((p) => (p.includes(r.ing.id) ? p : [...p, r.ing.id])); setTyped('');
                  setAddMsg(r.known ? U.fridge.found(r.ing.nameAr) : U.fridge.added);
                  if (tile) setCat('all');
                }
                else if (r.reason === 'exists') setAddMsg(U.fridge.exists);
                else setAddMsg(r.reason === 'long' ? U.fridge.limit : r.reason === 'unknown' ? (r.suggestion ? U.fridge.didYouMean(r.suggestion) : U.fridge.unknown) : '');
              }}>
                <input value={typed} onChange={(e) => { setTyped(e.target.value); setAddMsg(''); }} placeholder={U.fridge.addPlaceholder} maxLength={60} aria-label={U.fridge.addPlaceholder} enterKeyHint="done" tabIndex={open ? 0 : -1} />
                <button type="submit" disabled={!typed.trim()} tabIndex={open ? 0 : -1}>{U.fridge.add}</button>
              </form>
              <div className="addmsg" aria-live="polite">{addMsg}</div>
              {custom.length > 0 && (
                <div className="addlist">{custom.map((c) => (
                  <button key={c.id} type="button" className={`chip${picked.includes(c.id) ? ' on' : ''}`} aria-pressed={picked.includes(c.id)} tabIndex={open ? 0 : -1} onClick={() => toggle(c.id)}>{c.nameAr}</button>
                ))}</div>
              )}
            </section>
          )}
          {GROUPS.filter((g) => (cat === 'all' || cat === g.id) && tiles.some((t) => t.category === g.id)).map((g) => {
            const list = tiles.filter((t) => t.category === g.id);
            return (
              <section key={g.id}>
                <div className="cathead" style={{ ['--cc' as string]: g.color }}><span>{g.name}</span><small>{S.fridge.catCount(list.length)}</small></div>
                <div className="ggrid">
                  {list.map((t) => {
                    const on = picked.includes(t.id);
                    return (
                      <button key={t.id} type="button" className={`ing${on ? ' on' : ''}`} tabIndex={open ? 0 : -1}
                        aria-pressed={on} onClick={() => toggle(t.id)}>
                        <img src={t.image} alt="" loading="lazy" draggable={false} />
                        <span className="nm">{t.nameAr}</span>
                        <span className="ck" aria-hidden />
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      </div>

      {UX2 ? (
        // owner ruling 2026-12-04 (via main): one button in the bar. «كمّل» brings the preferences step up by itself -
        // servings once, the five chips, then «يلا نشوف هنعمل إيه» - because a filter behind an icon is a filter nobody
        // finds. The bar carries no stepper and no icon any more.
        <div className="fbar" aria-hidden={!open || !picked.length || sheet}>
          <button type="button" className="fbar-go" onClick={() => setSheet(true)}>{S.fridge.barGo}</button>
        </div>
      ) : (
        <button type="button" className="next" onClick={() => setSheet(true)}>{S.fridge.next}</button>
      )}

      {!fromWorld && <div className="intro">
        <div className="mealtitle">{S.fridge.mealTitle}</div>
        <div className="meals" role="radiogroup" aria-label={S.fridge.mealTitle}>
          {MEALS.map((m) => (
            <button key={m} type="button" role="radio" aria-checked={meal === m && open}
              className={`meal${open && meal === m ? ' on' : ''}`} onClick={() => pickMeal(m)}>
              {S.meals[m]}
            </button>
          ))}
        </div>
      </div>}

      <div className="sheet" role="dialog" aria-label={S.fridge.sheetTitle} aria-hidden={!sheet}>
        <button type="button" className="sheet-x" aria-label={S.common.close} onClick={() => setSheet(false)}>
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
        {/* owner ruling 2026-12-04 (via main): no title on this step - it opens straight to the question. Servings does
            not appear in the fridge path at all (it is asked where the dish is chosen); this step is the five filters
            and the go button, nothing else. */}
        {/* main 2026-12-08 (blocker): the sheet was anchored to the bottom of the 1461px art stage, not to the screen, so
            «يلا نشوف هنعمل إيه» sat ~150px below a 390x844 viewport in a page that does not scroll - the cook could not
            reach the only button that moves on. The sheet is fixed to the viewport now, the question and chips scroll
            inside it, and the go button is outside that scroll area so it is always on screen. */}
        <div className="sheet-body">
          <div className="q q-first">{S.fridge.prefQ}</div>
          <div className="prefs">
            {PREFS.map((p) => (
              <button key={p} type="button" className={`pref${isOn(p) ? ' on' : ''}`} aria-pressed={isOn(p)}
                onClick={() => togglePref(p)}>
                {p === 'any' ? S.fridge.prefAny : p === 'budget' ? S.fridge.prefBudget : S.prefs[p]}
              </button>
            ))}
          </div>
          {needOne && picked.length === 0 && <div className="addmsg" role="alert">اختار مكون واحد على الأقل</div>}
        </div>
        <button type="button" className="go" onClick={go} aria-disabled={picked.length === 0}>{S.fridge.go}</button>
      </div>

      {bubble && <div className={`bubble${kitchenAsk ? ' kitchen' : ''}`}>{bubble}</div>}
      <img className="shamsoon" src={pose === 'cheer' ? '/art/mascot/girl/celebrate.webp' : '/art/mascot/girl/wave.webp'} alt="" draggable={false} />

      {debug && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, zIndex: 99, background: 'rgba(255,255,255,.95)', color: '#000', fontSize: 11, direction: 'ltr', padding: 4, fontFamily: 'monospace' }} data-testid="fridge-debug">
          open={String(open)} sheet={String(sheet)} picked={picked.length} vw={window.innerWidth}x{window.innerHeight}
          {taps.map((t, i) => <div key={i}>{t}</div>)}
        </div>
      )}
    </div>
  );
}
