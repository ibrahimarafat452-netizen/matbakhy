import { DishSearchLauncher } from '../components/home/DishSearchLauncher';
import { DISH_SEARCH } from '@/lib/library/dishSearchFlag';
import { MAP_ENTRY_OPEN } from '../components/ux2/foodmap/mapData';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useReducedMotion } from 'framer-motion';
import type { MealType } from '../contract';
import { useStore } from '../app/store';
import { ContextBar } from '../components/world/ContextBar';
import { Lighting } from '../components/world/Lighting';
import { CAMS, coverGeom, CREDIT_ANCHOR, HOT, HOT_SHELF, HOT_TAGINE_UX2, pointPx, rectPx, SHAMSHON_ANCHOR, type Cam, type Frac, type Geom } from '../components/world/worldGeom';
import { homeReset, mealChangeReset, homeArrivalResets } from '../components/ux2/journey';
import { U } from '../components/ux2/copy';
import { greetingFor, W } from '../components/world/worldCopy';
import { clearMealChosen, markMealChosen, mealChosen } from '../components/world/worldMeal';
import { UX2 } from '../components/world/worldFlag';
import { S } from '../strings/ar';
import '../components/world/world.css';

/** The unified kitchen (designer unified-world-spec): ONE canvas, the camera moves. Home camera = the board, the fridge,
 *  the stove, the tagine, the notebook, the magnet note and the settings drawer as touch objects. Tapping an object flies the
 *  camera in (artwrap transform) and then enters that scene, which opens already "inside" (location.state.from='world').
 *  Behind VITE_WORLD. All overlays are pointer-events:none unless they are the touch targets themselves. */
const BOARD: { id: MealType; label: string }[] = [
  { id: 'breakfast', label: W.board.breakfast }, { id: 'lunch', label: W.board.lunch }, { id: 'dinner', label: W.board.dinner },
];
function MealIcon({ id }: { id: MealType }) {
  const c = { width: 22, height: 22, viewBox: '0 0 24 24', 'aria-hidden': true, className: 'mi' } as const;
  if (id === 'breakfast') return <svg {...c}><circle cx="12" cy="12" r="4.2" fill="#FFD25A" stroke="#7a3d12" strokeWidth="1.6" /><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1" stroke="#7a3d12" strokeWidth="1.6" strokeLinecap="round" /></svg>;
  if (id === 'lunch') return <svg {...c}><circle cx="12" cy="12" r="8.2" fill="#FFF3D6" stroke="#7a3d12" strokeWidth="1.6" /><circle cx="12" cy="12" r="4.4" fill="#E3A33B" stroke="#7a3d12" strokeWidth="1.4" /></svg>;
  return <svg {...c}><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z" fill="#FFE9A8" stroke="#7a3d12" strokeWidth="1.6" strokeLinejoin="round" /><circle cx="17" cy="6" r="1.2" fill="#FFD25A" /></svg>;
}
const INTRO_KEY = 'matbakhy:world:intro:v1';
const introSeen = () => { try { return localStorage.getItem(INTRO_KEY) === '1'; } catch { return true; } };

export default function World() {
  const nav = useNavigate();
  const loc = useLocation();
  const reduce = useReducedMotion();
  const st = useStore();
  const ref = useRef<HTMLDivElement>(null);
  const [geom, setGeom] = useState<Geom>(() => coverGeom(390, 780));
  const [cam, setCam] = useState<Cam>('home');
  const [busy, setBusy] = useState(false);
  const [intro, setIntro] = useState<number>(() => (introSeen() ? 0 : 1));
  const [msg, setMsg] = useState<string | null>(null);
  const [pulseOv, setPulseOv] = useState<boolean | null>(null);
  const [cheer, setCheer] = useState(false);
  const [chosen, setChosen] = useState(() => (UX2 && homeArrivalResets(loc.state as { stage?: string } | null) ? false : mealChosen()));
  useEffect(() => {
    if (!UX2 || !homeArrivalResets(loc.state as { stage?: string } | null)) return;
    st.set(homeReset());
    clearMealChosen();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const fromBack = (loc.state as { stage?: string } | null)?.stage === 'board';

  useEffect(() => {
    const measure = () => { const el = ref.current; if (el) setGeom(coverGeom(el.clientWidth, el.clientHeight)); };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  // bubble text is derived: an explicit message (taps) wins, else the first-run intro, else the time-of-day greeting that
  // gives way to the board hint once settled. No setState inside effects.
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setSettled(true), 3600);
    return () => window.clearTimeout(t);
  }, []);
  const greeting = (() => {
    const d = new Date();
    return greetingFor(d.getHours(), Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 86400000));
  })();
  const bubbleAuto = intro ? [W.intro.bubble1, W.intro.bubble2, W.intro.bubble3][intro - 1]! : settled ? (chosen ? '' : W.point.board) : fromBack ? W.board.title : greeting;
  const bubble = msg ?? bubbleAuto;
  const pulse = pulseOv ?? (!intro && settled && !chosen);
  const finishIntro = useCallback(() => {
    try { localStorage.setItem(INTRO_KEY, '1'); } catch { /* private mode */ }
    setIntro(0); setMsg(W.intro.point); setPulseOv(true);
  }, []);
  const nextIntro = () => (intro >= 3 ? finishIntro() : setIntro(intro + 1));

  const fly = useCallback((to: Cam, path: string) => {
    if (busy) return;
    setBusy(true); setMsg(''); setPulseOv(false);
    if (!reduce) setCam(to);
    window.setTimeout(() => nav(path, { state: { from: 'world' } }), reduce ? 220 : 950);
  }, [busy, nav, reduce]);

  const needMeal = () => { setMsg(W.point.board); setPulseOv(true); if ('vibrate' in navigator) navigator.vibrate(8); };
  const pickMeal = (m: MealType) => {
    if (busy) return;
    st.set(UX2 && st.mealType !== m ? { mealType: m, ...mealChangeReset() } : { mealType: m }); markMealChosen(); setChosen(true);
    setPulseOv(false); setCheer(true); setMsg(W.board.picked);
    window.setTimeout(() => { setCheer(false); fly('fridge', '/fridge'); }, 650);
  };
  const toFridge = () => (chosen ? fly('fridge', '/fridge') : needMeal());
  // QA 4: a tap on the stove with nothing to cook looked like a dead tap, because the nudge said the same thing the
  // bubble already said. It now says what the stove is waiting for, and with no dishes it goes to the fridge and says so.
  const toStove = () => {
    if (busy) return;
    if (!chosen) { setMsg(W.point.stoveFirstMeal); setPulseOv(true); if ('vibrate' in navigator) navigator.vibrate(8); return; }
    if (!st.results.length) { st.pushToast(W.point.stoveNoDishes); fly('fridge', '/fridge'); return; }
    fly('stove', '/stove');
  };

  const hot = (k: keyof typeof HOT, label: string, onClick: () => void, extra = '') => {
    const frac = (UX2 && k === 'tagine' ? HOT_TAGINE_UX2 : HOT[k]) as Frac;
    const r0 = rectPx(frac, geom);
    // a hotspot never hangs off the screen edge (QA 2 item 7: the fridge box started at x=-27)
    const cl = Math.max(0, r0.left), cr = Math.min(geom.vw, r0.left + r0.width);
    const r = { ...r0, left: cl, width: Math.max(0, cr - cl) };
    let style: React.CSSProperties = r;
    // No cut-out any more: the tagine hotspot is gone, and the old clipPath left a hole in the stove's own hit area
    // (measured 2026-12-05: every sample point inside the stove box fell through to the canvas).
    return (
      <button type="button" key={k} className={`hot ${k}${extra}`} aria-label={label} style={style} onClick={onClick} disabled={busy}>
        <span className="hint" aria-hidden />
      </button>
    );
  };
  const camS = CAMS[cam];
  const anchor = pointPx(SHAMSHON_ANCHOR.x, SHAMSHON_ANCHOR.y, geom);
  // Ibrahim via main 2026-12-15: on the home screen her hair touched the bottom of the «عشاء» chip (6.7px at 390x844, and
  // she overlapped it by 32px at 360x640). A computed drop was not enough on short screens, so the drop is MEASURED once per
  // viewport from the real gap between her hair and the board's bottom, and capped by the room left above the bottom edge so
  // she never leaves the screen. Home only: the stove, the fridge and the daftar place her with their own CSS.
  const [fit, setFit] = useState({ w: 0, h: 0, drop: 0 });
  const boardRef = useRef<HTMLDivElement | null>(null);
  const mascotRef = useRef<HTMLImageElement | null>(null);
  useLayoutEffect(() => {
    if (cam !== 'home') return;
    if (fit.w === geom.vw && fit.h === geom.vh) return; // measured once per viewport
    const m = mascotRef.current, b = boardRef.current;
    if (!m || !b) return;
    // Static geometry only: her own untransformed height (offsetHeight ignores the rock animation and the .6s top
    // transition), the CSS translate(-50%,-82%), and the transparent rows at the top and bottom of the artwork. Reading
    // getBoundingClientRect here measured a half-finished position and under-corrected to an 11px gap.
    const h = m.offsetHeight || 108 * (528 / 462);
    const clear = (11 / 528) * h;
    const hairStatic = anchor.top - 0.82 * h + clear;
    const bottomAtDrop0 = anchor.top + 0.18 * h - clear;
    // the real bottom edge of the phone, not the scene's own height: geom.vh under-reads it on short screens, and the cap
    // that came from it left her 6px inside the «عشاء» chip at 360x640.
    const room = Math.max(0, Math.floor(window.innerHeight - 4 - bottomAtDrop0));
    // the last chip («عشاء») is the line she must clear - the board's own box is not always the same height as the chips
    const chips = b.querySelectorAll('.plank');
    const lastChip = chips.length ? chips[chips.length - 1]!.getBoundingClientRect().bottom : b.getBoundingClientRect().bottom;
    const need = lastChip + 22 - hairStatic;
    setFit({ w: geom.vw, h: geom.vh, drop: Math.max(0, Math.min(Math.round(need), room)) });
  }, [geom.vw, geom.vh, cam, fit, anchor.top]);
  const drop = cam === 'home' ? fit.drop : 0;
  const mascotTop = cam === 'home' ? anchor.top + drop : anchor.top;
  const credit = pointPx(CREDIT_ANCHOR.x, CREDIT_ANCHOR.y, geom);
  const board = rectPx(HOT.board, geom);
  const shelf = rectPx(HOT_SHELF, geom);
  return (
    <div ref={ref} onPointerDownCapture={() => { if (intro > 0) finishIntro(); }} className={`world${cam !== 'home' ? ' zoomed' : ''}${pulse ? ' glow' : ''}`} role="region" aria-label={S.app.name}>
      <div className="artwrap" style={reduce ? undefined : { transform: `scale(${camS.scale})`, transformOrigin: camS.origin }}>
        <img className="canvas" src="/art/scene/kitchen-noor-2x.webp" alt="" draggable={false} />
        <span className="credit" style={credit}>{S.app.credit}</span>
        {hot('fridge', S.fridge.title, toFridge)}
        {hot('stove', S.stove?.title ?? 'البوتاجاز', toStove)}
        {/* The tagine and the settings drawer no longer carry their own hotspots (QA 3 2026-12-05): the tagine box covered most of
            the stove, so the stove was barely tappable and taps on the table opened surprise or settings by accident. Surprise lives
            on the shelf token «فاجئني» and settings on the gear, both unambiguous targets. */}
        {hot('daftar', W.point.daftar, () => fly('daftar', '/daftar'))}
        {UX2 && !intro && (
          <div className="shelf" style={{ left: Math.max(shelf.left, 68), top: shelf.top, width: geom.vw - 12 - Math.max(shelf.left, 68) }} role="group" aria-label={U.shelf.title}>
            <button type="button" className="tok" onClick={() => fly('fageny', '/fageny')} disabled={busy}><svg className="ico" viewBox="0 0 24 24" aria-hidden><path d="M12 2l2.2 6.8L21 11l-6.8 2.2L12 20l-2.2-6.8L3 11l6.8-2.2z" fill="#E3A33B" stroke="#9A5224" strokeWidth="1.4" strokeLinejoin="round"/><path d="M19 3v4M17 5h4" stroke="#C8561E" strokeWidth="1.8" strokeLinecap="round"/></svg><span>{U.shelf.surprise}</span></button>
            <button type="button" className="tok" onClick={() => fly('daftar', '/daftar')} disabled={busy}><svg className="ico" viewBox="0 0 24 24" aria-hidden><path d="M12 6.5C10 5 7 4.6 3.5 5v13c3.5-.4 6.5 0 8.5 1.5 2-1.5 5-1.9 8.5-1.5V5c-3.5-.4-6.5 0-8.5 1.5z" fill="#FFF8EC" stroke="#9A5224" strokeWidth="2" strokeLinejoin="round"/><path d="M12 6.5v13" stroke="#9A5224" strokeWidth="2"/><path d="M6.5 9.5c1.2-.2 2.3 0 3.2.5M6.5 12.5c1.2-.2 2.3 0 3.2.5" stroke="#E3A33B" strokeWidth="1.6" strokeLinecap="round" fill="none"/><path d="M15.5 3.5v6l1.5-1.2 1.5 1.2v-6" fill="#C8561E"/></svg><span>{U.shelf.days}</span></button>
            {MAP_ENTRY_OPEN && <button type="button" className="tok" onClick={() => fly('home', '/map')} disabled={busy}><svg className="ico" viewBox="0 0 24 24" aria-hidden><path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z" fill="#FFF8EC" stroke="#9A5224" strokeWidth="2" strokeLinejoin="round"/><path d="M9 4v14M15 6v14" stroke="#9A5224" strokeWidth="1.6"/><circle cx="12" cy="11" r="2" fill="#C8561E"/></svg><span>{U.shelf.map}</span></button>}
          </div>
        )}
        <div className={`boardtitle`} style={{ left: board.left + board.width / 2, top: board.top - 34 }}>{W.board.title}</div>
        <div ref={boardRef} className={`board${pulse ? ' glow' : ''}`} style={{ left: board.left, top: board.top, width: board.width, height: board.height }} role="radiogroup" aria-label={W.board.title}>
          {BOARD.map((b) => (
            <button key={b.id} type="button" role="radio" aria-checked={chosen && st.mealType === b.id} className={`plank${chosen && st.mealType === b.id ? ' on' : ''}`} onClick={() => pickMeal(b.id)} disabled={busy}>{UX2 && <MealIcon id={b.id} />}{b.label}</button>
          ))}
        </div>
      </div>

      {UX2 && !reduce && (() => { const t = rectPx(HOT_TAGINE_UX2, geom); return (
        <div className="tagsteam" style={{ left: t.left + t.width * 0.5 - 20, top: t.top - 6 }} aria-hidden><i /><i /><i /></div>
      ); })()}

      {UX2 && DISH_SEARCH && !intro && cam === 'home' && <DishSearchLauncher top={Math.max(52, board.top - 34 - 50)} onToFridge={() => nav('/fridge', { state: { from: 'world' } })} />}

      <Lighting geom={geom} />

      <img ref={mascotRef} className="shamsoon" style={{ left: anchor.left, top: mascotTop }} alt="" draggable={false}
        src={cheer ? '/art/mascot/girl/celebrate.webp' : '/art/mascot/girl/wave.webp'} />
      {bubble && cam === 'home' && <div className="bubble" style={{ left: Math.max(8, Math.min(anchor.left + 36, geom.vw - 208)), top: mascotTop - 74 }} aria-live="polite">{bubble}</div>}

      {intro > 0 && (
        <>
          <button type="button" className="intro-tap" aria-label={W.intro.skip} onClick={nextIntro} />
          <button type="button" className="skip" onClick={finishIntro}>{W.intro.skip}</button>
        </>
      )}

      {!intro && <ContextBar home />}

    </div>
  );
}
