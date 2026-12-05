import { motion, useReducedMotion } from 'framer-motion';
import { Check, X } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Sheet } from '../ui/Dialog';
import { loadLibrary } from '../play/library';
import { Sondos } from '../mascot/Sondos';
import { M } from './copy';
import { NILE_SVG, RIVER_D } from './nileSvg';
import { StoryContent } from './StoryContent';
import { LABELS, STATIONS, STORY_BY_ID, type Station } from './stories';
import './map.css';

const VW = 390; const VH = 1700;
const START = { x: 195, y: 110 }; // where the river leaves the sea
let lastPos = START; // survives leaving and re-opening the map in one session, so the mouse walks on from where it was
const norm = (s: string) => s.replace(/[\u064B-\u065F\u0670\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').trim();

export type StationState = 'visited' | 'current' | 'upcoming';
export function stationStates(read: readonly string[]): { states: StationState[]; current: number } {
  const firstUnread = STATIONS.findIndex((s) => !read.includes(s.id));
  const current = firstUnread === -1 ? STATIONS.length - 1 : firstUnread;
  return { current, states: STATIONS.map((s, i) => (read.includes(s.id) ? 'visited' : i === current ? 'current' : 'upcoming')) };
}

/** Egyptian food map: six stations from the sea to Aswan. Reading a station's story marks it visited and the mouse walks on to the next one. */
export default function FoodMap({ read, onRead, onBack }: { read: string[]; onRead: (id: string) => void; onBack: () => void }) {
  const reduce = !!useReducedMotion();
  const { states, current } = stationStates(read);
  const [sel, setSel] = useState(current);
  const [panel, setPanel] = useState<null | 'story' | 'find'>(null);
  const wrap = useRef<HTMLDivElement>(null); const card = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(0); const [arrivedAt, setArrivedAt] = useState(-1); const arrived = arrivedAt === current;
  useLayoutEffect(() => { const el = wrap.current; if (!el) return; const f = () => setW(el.getBoundingClientRect().width); f(); const ro = new ResizeObserver(f); ro.observe(el); return () => ro.disconnect(); }, []);
  const k = W / VW; const cur = STATIONS[current]!; const side = cur.cx < 200 ? 1 : -1; const target = { x: cur.dot[0] + 27 * side, y: cur.dot[1] + 22 }; const mw = Math.round(Math.min(72, Math.max(56, W * 0.18))); const mh = Math.round(mw * 1.135);
  const from = lastPos;
  useEffect(() => { // bring the current station into view once the map has a size
    if (!W || !wrap.current) return;
    const top = wrap.current.getBoundingClientRect().top + window.scrollY + target.y * k - (window.innerHeight - 110) / 2; // centre above the bottom nav
    window.scrollTo({ top: Math.max(0, top), behavior: reduce ? 'auto' : 'smooth' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [W > 0, current]);
  const dist = Math.hypot(target.x - from.x, target.y - from.y);
  const dur = reduce ? 0 : Math.min(0.9, Math.max(0.6, 0.5 + dist / 1500));
  const done = useCallback(() => { lastPos = target; setArrivedAt(current); }, [target.x, target.y, current]); // eslint-disable-line react-hooks/exhaustive-deps
  const st = STATIONS[sel]!; const story = STORY_BY_ID[st.id]!;
  const openStory = () => { onRead(st.id); setPanel('story'); };
  const pick = (i: number) => { setSel(i); card.current?.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' }); };
  const visitedCount = states.filter((s) => s === 'visited').length;
  return (
    <section className="w-full" aria-label={M.title}>
      <header className="relative mb-12 rounded-[26px] px-4 pb-16 pt-5 text-center" style={{ background: 'linear-gradient(180deg,#0B4028 0%,#0F5B3A 44%,#1B6B4A 100%)' }}>
        <button type="button" onClick={onBack} aria-label={M.close} className="touch absolute end-1 top-1 flex h-12 w-12 items-center justify-center rounded-full text-cream"><X size={24} aria-hidden /></button>
        <span className="inline-block rounded-full border-[1.5px] border-olive bg-golden px-3 py-1 text-[14px] font-extrabold text-goldink">{M.kicker}</span>
        <h2 className="display mt-2 text-[clamp(22px,7vw,30px)] leading-tight text-cream">{M.title}</h2>
        <p className="text-[14px] font-semibold text-cream/90">{M.sub}</p>
        <p className="mx-auto mt-3 flex w-fit max-w-full flex-col items-center gap-1 rounded-[22px] border-[1.5px] border-olive bg-surface px-5 py-2 text-[14px] font-bold text-olive">
          <span className="whitespace-nowrap">{M.progress(current + 1)}</span>
          <span className="flex gap-1" dir="ltr" aria-hidden>{STATIONS.map((s, i) => <i key={s.id} className={`h-2 w-2 rounded-full border-[1.5px] border-olive ${i <= current ? 'bg-golden' : ''}`} />)}</span>
        </p>
        <div className="absolute -bottom-9 end-3 flex items-end gap-2"><span className="mb-4 rounded-2xl border-[1.5px] border-olive bg-surface px-3 py-1 text-[14px] font-bold text-olive" style={{ transform: 'translate(-8px, 8px)' }}>{M.hello}</span><Sondos pose="wave" width={92} /></div>
      </header>
      <div ref={wrap} className="relative -mx-6" style={{ width: 'calc(100% + 3rem)' }}>
        <div dangerouslySetInnerHTML={{ __html: NILE_SVG }} />
        <svg viewBox={`0 0 ${VW} ${VH}`} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden focusable="false">
          <defs><clipPath id="nm-vis"><rect x="0" y="0" width={VW} height={cur.dot[1]} /></clipPath></defs>
          <path d={RIVER_D} fill="none" stroke="#FFB627" strokeWidth="3.4" strokeLinecap="round" clipPath="url(#nm-vis)" />
          <circle className="nm-ring" cx={cur.cx} cy={cur.cy} r="84" fill="none" stroke="#FFB627" strokeWidth="2.6" strokeDasharray="5 7" />
        </svg>
        {STATIONS.map((s, i) => (
          <button key={s.id} type="button" onClick={() => pick(i)} aria-current={i === current ? 'step' : undefined} aria-pressed={i === sel}
            aria-label={`${s.city}، ${s.dish}، ${M.station(i + 1)}، ${M.stationState[states[i]!]}`}
            className="absolute rounded-full focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-olive"
            style={{ left: `${(s.cx / VW) * 100}%`, top: `${(s.cy / VH) * 100}%`, width: `${(132 / VW) * 100}%`, aspectRatio: '1', transform: 'translate(-50%,-50%)' }} />
        ))}
        {STATIONS.map((s, i) => (
          <span key={s.id} className="pointer-events-none absolute" style={{ left: `${((s.cx + 56) / VW) * 100}%`, top: `${((s.cy - 56) / VH) * 100}%`, width: 'max(26px, 7%)', aspectRatio: '1', transform: 'translate(-50%,-50%)' }}>
            <motion.span initial={reduce ? false : { scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.25, delay: i * 0.06 }}
              className={`flex h-full w-full items-center justify-center rounded-full border-[1.6px] text-[14px] font-black ${states[i] === 'visited' ? 'border-cream bg-olive text-cream' : states[i] === 'current' ? 'border-olive bg-golden text-goldink' : 'border-olive bg-cream text-olive'}`}>
              {states[i] === 'visited' ? <Check size={16} strokeWidth={3} aria-hidden /> : <span>{i + 1}</span>}
            </motion.span>
          </span>
        ))}
        {LABELS.map((l, i) => (
          <span key={i} className="pointer-events-none absolute" style={{ left: `${(l.x / VW) * 100}%`, top: `${(l.y / VH) * 100}%`, transform: 'translate(-50%,-50%)' }}>
            <motion.span initial={reduce ? false : { scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.25, delay: Math.floor(i / 2) * 0.06 }}
              className={`block whitespace-nowrap rounded-full px-3 py-[3px] text-[14px] font-extrabold leading-tight ${l.c === '#0F5B3A' ? 'border-[1.5px] border-olive bg-cream text-olive' : l.t === 'أسوان' ? 'border-[1.5px] border-cream/60 bg-[#0B3D2A] text-cream' : 'bg-olive text-cream'}`}>{l.t}</motion.span>
          </span>
        ))}
        {W > 0 && (
          <motion.div className="pointer-events-none absolute" style={{ left: 0, top: 0 }}
            initial={{ x: from.x * k - mw / 2, y: from.y * k - mh }} animate={{ x: target.x * k - mw / 2, y: target.y * k - mh }}
            transition={{ duration: dur, ease: 'easeInOut' }} onAnimationComplete={done}>
            <motion.div animate={arrived && !reduce ? { y: [0, -8, 0] } : { y: 0 }} transition={{ duration: 0.25 }}>
              <Sondos pose={arrived ? 'wave' : 'idle'} width={mw} />
            </motion.div>
          </motion.div>
        )}
      </div>
      <div ref={card} className="relative z-[1] mx-auto mt-4 w-full rounded-[22px] border-2 border-olive bg-surface p-5 text-center shadow-[0_14px_34px_rgba(15,91,58,0.22)]">
        <span className="inline-block rounded-full border-[1.5px] border-olive bg-golden px-3 py-1 text-[14px] font-extrabold text-goldink">{M.cardTag}</span>
        <p className="mt-2 text-[14px] font-bold text-ink-soft">{st.city} · {M.station(sel + 1)}</p>
        <h3 className="display mt-1 text-[28px] text-olive">{st.dish}</h3>
        {st.card.map((n) => <p key={n} className="mt-2 text-[15px] font-semibold leading-[1.7] text-ink">{story.lines[n]}</p>)}
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <button type="button" onClick={openStory} className="touch h-12 rounded-full bg-olive px-7 text-[16px] font-extrabold text-cream">{M.read}</button>
          <button type="button" onClick={() => setPanel('find')} className="touch h-12 rounded-full border-[1.5px] border-olive px-5 text-[15px] font-bold text-olive">{M.find}</button>
        </div>
      </div>
      <p className="mt-6 text-center text-[14px] text-ink-soft">{M.credit}</p>
      <span className="sr-only" role="status">{visitedCount === 6 ? M.progress(6) : ''}</span>
      <Sheet open={panel === 'story'} onClose={() => setPanel(null)} title={st.dish}><StoryContent id={st.id} withExtras onClose={() => setPanel(null)} /></Sheet>
      <Sheet open={panel === 'find'} onClose={() => setPanel(null)} title={M.findTitle(st.dish)}><FindPanel st={st} onClose={() => setPanel(null)} /></Sheet>
    </section>
  );
}

function CloseBtn({ onClose }: { onClose: () => void }) {
  return <button type="button" onClick={onClose} className="touch mt-5 h-12 w-full rounded-full border-[1.5px] border-olive text-[16px] font-bold text-olive">{M.close}</button>;
}

function FindPanel({ st, onClose }: { st: Station; onClose: () => void }) {
  const [res, setRes] = useState<null | { name: string; ings: string[] }[]>(null);
  useEffect(() => {
    let on = true;
    void loadLibrary().then((m) => { if (!on) return; const q = norm(st.search); setRes(m.DISHES.filter((d) => norm(d.name).includes(q)).map((d) => ({ name: d.name, ings: d.mainIngredients }))); });
    return () => { on = false; };
  }, [st.search]);
  return (
    <div className="max-h-[70vh] overflow-y-auto">
      {res === null ? <p className="text-[16px] text-ink-soft" role="status">{M.loading}</p>
        : res.length === 0 ? <p className="text-[16px] text-ink" role="status">{M.empty}</p>
        : <ul className="space-y-3">{res.map((d) => <li key={d.name} className="rounded-2xl bg-cream p-3"><p className="text-[18px] font-bold text-olive">{d.name}</p><p className="mt-1 text-[14px] text-ink-soft">{M.common(d.ings.join('، '))}</p></li>)}</ul>}
      <CloseBtn onClose={onClose} />
    </div>
  );
}
