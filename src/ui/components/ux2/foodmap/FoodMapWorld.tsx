import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { play } from '../sfx';
import { libraryRecipeById } from '../pickDish';
import { M } from '../../stories/copy';
import { goCook } from '../goCook';
import { useStore } from '../../../app/store';
import { cacheRecipes, type StoredRecipe } from '../../../../services/storage';
import { MAP_DISHES, MAP_W, MAP_PX_H, TRAIL, type MapDish } from './mapData';
import { readDaftar } from '../../daftar/daftarStore';

/** The trail: a calm dotted line through the stops in their order, drawn in map pixels so it scales with the art. */
function trailPath(points: Array<[number, number]>): string {
  if (points.length < 2) return '';
  const at = (i: number): [number, number] => points[Math.max(0, Math.min(points.length - 1, i))] as [number, number];
  let d = `M ${at(0)[0]} ${at(0)[1]}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    d += ` C ${p1[0] + (p2[0] - p0[0]) / 6} ${p1[1] + (p2[1] - p0[1]) / 6} ${p2[0] - (p3[0] - p1[0]) / 6} ${p2[1] - (p3[1] - p1[1]) / 6} ${p2[0]} ${p2[1]}`;
  }
  return d;
}
/** the dish circle sits on the painted plate; plate inner diameter in map px */
const PLATE_W = 284; const PLATE_H = 336;
const AR = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
// Arabic-Indic digits on the map (QA round 9, via main 2026-12-05): the stop numbers and counts read ١ ٢ ٣ like the rest of the Arabic copy
/** QA round 9: the story text carried Western digits (1936, 1914, 2025) while the map itself reads Arabic-Indic. */
const arDigits = (t: string): string => t.replace(/[0-9]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.charAt(Number(d)));
const arNum = (n: number): string => String(n).replace(/[0-9]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.charAt(Number(d)));
void AR;
const TOP_H = 2384;
const TOT_H = 3860;
import './foodmap.css';

/** The food map: a long painted paper map that grows downward as governorates are added. Tap a dish, hear its story. */
export default function FoodMapWorld() {
  const nav = useNavigate(); const st = useStore();
  const [sel, setSel] = useState<MapDish | null>(null);
  // Closing never blocks pointer events (QA round 9): the veil is pointer-events:none the moment sel is null, so the
  // next tap always lands. No time guard - a fast double-tap on a plate opens the sheet again, which is the right thing.
  const openedAt = useRef(0);
  // A double tap on a plate: the 2nd tap lands on the veil that the 1st one just raised. Taps on the veil within 400ms of opening are no-ops (QA 2026-12-03).
  const veilTap = (e: { timeStamp: number }) => { if (e.timeStamp - openedAt.current < 400) return; setSel(null); }; const [busy, setBusy] = useState(false); const [miss, setMiss] = useState(false);
  const cookIt = async (d: MapDish) => { if (busy) return; setBusy(true); setMiss(false); const r = await libraryRecipeById(d.dishId); setBusy(false); if (!r) { setMiss(true); play('error'); return; } play('start'); cacheRecipes([r as unknown as StoredRecipe]); st.set({ results: [r] }); goCook(nav, r, st.servings || r.servings || 4); };
  const cooked = new Set(readDaftar().map((e) => e.id));
  const nextStop = [...MAP_DISHES].sort((a, b) => a.stop - b.stop).find((d) => !cooked.has(d.dishId));
  const box = useRef<HTMLDivElement>(null); const [k, setK] = useState(1);
  useLayoutEffect(() => { const el = box.current; if (!el) return; const f = () => setK(( el.getBoundingClientRect().width / MAP_W)); f(); const ro = new ResizeObserver(f); ro.observe(el); return () => ro.disconnect(); }, []);
  useEffect(() => { play('open'); }, []);
  useEffect(() => { if (!sel) return; const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setSel(null); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [sel]);
  const open = (d: MapDish, at: number) => { play('place'); setMiss(false); openedAt.current = at; setSel(d); };
  const close = () => setSel(null);
  return (
    <section className="fm" aria-label={M.name}>
      <header className="fm-head">
        <div className="fm-banner" aria-hidden><i className="bl" /><i className="bm" /><i className="br" /></div>
        <button type="button" className="fm-back fm-back-top" onClick={() => nav(-1)} aria-label="رجوع">↩</button>
        <div className="fm-headtxt"><h1>{M.name}</h1><p>دوس على أي طبق واعرف حكايته</p></div>
      </header>
      {/* Sheet state machine (QA round 9): while a sheet is open the map layer is inert, so a tap that misses the
          card (the veil is capped at 430px on a wide viewport) can never open a second sheet underneath. */}
      <div className="fm-map" ref={box} style={{ height: MAP_PX_H * k }} inert={sel ? true : undefined}>
        <img className="fm-slice" src="/art/map/map-1.webp" alt="" width={MAP_W} height={TOP_H} style={{ top: 0, height: TOP_H * k }} draggable={false}/>
        <img className="fm-slice" src="/art/map/map-2.webp" alt="" width={MAP_W} height={TOT_H - TOP_H} style={{ top: TOP_H * k, height: (TOT_H - TOP_H) * k }} draggable={false}/>
        <svg className="fm-trail" viewBox={`0 0 ${MAP_W} ${MAP_PX_H}`} preserveAspectRatio="none" aria-hidden>
          <path className="rim" d={trailPath(TRAIL)} />
          <path className="dot" d={trailPath(TRAIL)} />
        </svg>
        {MAP_DISHES.map((d, i) => {
          const vw = MAP_W * k; const R = 190 * k; const Bw = Math.round(2 * R); const C = Math.round(PLATE_W * k); const CH = Math.round(PLATE_H * k);
          const left = Math.min(Math.max(d.cx * k - R, 2), Math.max(2, vw - Bw - 2));
          const px = d.cx * k - left; const isNext = nextStop?.id === d.id; const done = cooked.has(d.dishId);
          // main's QA 2026-12-04: the label sat on its plate photo, so it now starts below the plate's bottom edge with a real gap
          const labTop = Math.round(R + CH / 2 + 12); const right = d.cx > MAP_W / 2;
          // main 2026-12-04: the badge number sat on the plate rim and read as empty at the last stop; push it clear of the art
          const badge = Math.round(0.707 * (PLATE_W / 2 + 34) * k + 26);
          // Ibrahim 2026-12-07 (approved mock-up): the frame ends with the art, so the last stop's plate and its label are
          // lifted enough to sit inside the drawing instead of hanging over its edge.
          const lift = i === MAP_DISHES.length - 1 ? Math.round(56 * k + 40) : 0;
          return (
            <button key={d.id} type="button" className={`fm-dish${isNext ? ' is-next' : ''}${done ? ' is-done' : ''}`} style={{ left, top: Math.round(d.cy * k - R) - lift, width: Bw, height: labTop + 96, animationDelay: `${0.05 + i * 0.12}s` }} onClick={(e) => open(d, e.timeStamp)} aria-label={`${d.gov}، ${d.dish}. افتح الحكاية`}>
              {isNext && <span className="fm-halo" style={{ width: C * 1.5, height: C * 1.5, left: px - C * 0.75, top: R - C * 0.75 }} aria-hidden />}
              <img className="fm-plate" src={`/art/map/dish-${d.id}.webp`} alt="" width={288} height={288} style={{ width: C, height: CH, left: px - C / 2, top: R - CH / 2 }} draggable={false}/>
              {isNext
                ? <span className="fm-pin" style={{ width: Math.round(C * 0.5), left: px - C * 0.25, top: R - CH / 2 - C * 0.62 }} aria-hidden><img src="/art/map/ui/pin.webp" srcSet="/art/map/ui/pin.webp 1x, /art/map/ui/pin@2x.webp 2x" alt="" width={100} height={145} draggable={false}/><b>{arNum(d.stop)}</b></span>
                : <span className="fm-num" style={{ left: Math.max(2, Math.round(px - badge)), top: Math.max(2, Math.round(R - badge)) }} aria-hidden>{arNum(d.stop)}</span>}
              {done && <span className="fm-done" style={{ left: px + C * 0.3, top: R + C * 0.3 }} aria-hidden>✓</span>}
              <span className="fm-labels" style={{ top: labTop, ...(right ? { right: Math.round(Math.max(0, left + Bw - (vw - 8))), alignItems: 'flex-end' as const } : { left: Math.round(Math.max(left, 8) - left), alignItems: 'flex-start' as const }) }}>
                <span className="fm-tag"><b className="fm-tn">{d.dish}</b><i className="fm-tg">{d.gov}</i></span>
              </span>
            </button>
          );
        })}
      </div>

      <AnimatePresence>
        {sel && (
          <motion.div className="fm-veil" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transitionEnd: { pointerEvents: 'none' } }} style={{ pointerEvents: sel ? 'auto' : 'none' }} onClick={veilTap}>
            <div className="fm-sheet">
              <img className="fm-sondos" src="/art/mascot/girl/wave.webp" alt="" draggable={false} aria-hidden />
              <img className="fm-sheetplate" src={`/art/map/dish-${sel.id}.webp`} alt="" width={288} height={288} draggable={false} aria-hidden />
              <motion.div className="fm-card" role="dialog" aria-modal="true" aria-label={sel.dish} initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 60, opacity: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 28 }} onClick={(e) => e.stopPropagation()}>
                <span className="fm-chip">{sel.gov}</span>
                <h2>{sel.dish}</h2>
                <div className="fm-body">{sel.story.map((t) => <p key={t}>{arDigits(t)}</p>)}</div>
                {miss && <p className="fm-miss" role="status">مقدرناش نفتح الوصفة دلوقتي. جرّب تاني.</p>}
                <div className="fm-acts"><button type="button" className="fm-cook" disabled={busy} onClick={() => void cookIt(sel)}>نطبخها</button><button type="button" className="fm-close" onClick={close}>تمام</button></div>
              </motion.div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
