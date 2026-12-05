import { AnimatePresence, motion, useInView, useReducedMotion } from 'framer-motion';
import { createPortal } from 'react-dom';
import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import { MASCOT, MASCOT_FLAGS, MOMENTS, type MascotMomentName } from './config';

/** One appearance at a time: cues queue up (first come, first shown); the active one holds the slot until it times out, is tapped, or its screen unmounts. */
const queue: string[] = []; const subs = new Set<() => void>(); const seen = new Set<string>();
const emit = () => subs.forEach((f) => f());
const active = () => queue[0] ?? '';
function enqueue(id: string) { if (!queue.includes(id)) { queue.push(id); emit(); } }
function dequeue(id: string) { const i = queue.indexOf(id); if (i >= 0) { queue.splice(i, 1); emit(); } }
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };

/** The mascot appears for a moment (welcome, waiting, success, error, cooking) and leaves; it is not fixed on screen.
    Enter: scale .5 to 1 with a spring, 400ms. Exit: scale .7 + fade, 250ms. Reduced motion: fade only. A tap hides it at once.
    It reserves its own box (inline) or floats above the counter bar (floating), so nothing shifts. */
export function MascotCue({ moment, className = '', inView = false, floatClass, inline = false, onShown, text }: { moment: MascotMomentName; className?: string; inView?: boolean; floatClass?: string; inline?: boolean; onShown?: (shown: boolean) => void; text?: string }) {
  const cfg0 = inline ? { ...MOMENTS[moment], place: 'inline' as const } : MOMENTS[moment];
  const cfg = text ? { ...cfg0, text } : cfg0;
  const id = useId();
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const visible = useInView(ref, { once: true, margin: '0px 0px -20% 0px' });
  const ready = !inView || visible;
  const [want, setWant] = useState(false); // delay passed, waiting for / holding the slot
  const [done, setDone] = useState(false);
  const isActive = useSyncExternalStore(subscribe, active, () => '') === id; // getServerSnapshot: prerender has no queue
  useEffect(() => {
    if (!MASCOT_FLAGS.enabled || !ready || done || (cfg.once && seen.has(moment))) return;
    const t = setTimeout(() => { setWant(true); enqueue(id); }, cfg.delayMs);
    return () => clearTimeout(t);
  }, [ready, done, moment, id, cfg.delayMs, cfg.once]);
  useEffect(() => () => dequeue(id), [id]);
  const shown = want && isActive && !done;
  useEffect(() => {
    if (!shown) return;
    seen.add(moment);
    if (!cfg.stayMs) return;
    const t = setTimeout(() => hide(), cfg.stayMs);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown]);
  function hide() { setDone(true); dequeue(id); }
  useEffect(() => { onShown?.(shown); }, [shown, onShown]);
  const w = cfg.widthSm && typeof window !== 'undefined' && window.innerWidth <= 360 ? cfg.widthSm : cfg.width; const h = w * MASCOT.ratio;
  const box = (
    <div ref={ref} data-testid="mascot" data-moment={moment} data-shown={shown ? '1' : '0'} className={`${/\b(absolute|fixed)\b/.test(className) ? '' : 'relative'} ${cfg.place === 'inline' ? className : ''}`} style={{ width: w, height: h }}>
      <AnimatePresence>
        {shown && (
          <motion.button key={moment} type="button" aria-hidden="true" tabIndex={-1} onClick={hide} className="pointer-events-auto absolute inset-0 block select-none bg-transparent p-0 outline-none [-webkit-tap-highlight-color:transparent] focus:outline-none" style={{ transformOrigin: '50% 100%' }}
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.88 }} animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.92, transition: { duration: 0.22 } }} transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}>
            <img src={MASCOT.src[cfg.pose]} alt="" width={w} height={h} draggable={false} decoding="async" className={"block h-full w-full" + (reduce ? "" : " m-bob")} />
            {cfg.text && (
              <span role="status" className={`absolute ${cfg.bubble === 'side' || cfg.bubble === 'start' ? '' : 'end-0'} ${cfg.bubble === 'side' ? 'w-[172px]' : 'w-[190px]'} rounded-xl bg-surface px-2.5 py-1.5 text-start text-[13px] font-medium leading-snug text-ink shadow-[0_1px_4px_rgba(41,40,32,0.12)] ${cfg.bubble === 'below' ? 'top-full mt-1' : cfg.bubble === 'side' ? 'end-full top-1/2 me-2.5 -translate-y-1/2' : cfg.bubble === 'start' ? 'start-full top-1/2 ms-2.5 -translate-y-1/2' : 'bottom-full mb-1'}`}>{cfg.text}{(cfg.bubble === 'side' || cfg.bubble === 'start') && <span aria-hidden className={`absolute ${cfg.bubble === 'side' ? '-end-1' : '-start-1'} top-1/2 h-2.5 w-2.5 -translate-y-1/2 rotate-45 bg-surface`} />}</span>
            )}
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  );
  if (cfg.place === 'inline') return <div aria-hidden={!shown} className="pointer-events-none contents">{box}</div>;
  return createPortal(<div className={`pointer-events-none fixed inset-x-0 z-[55] mx-auto flex max-w-[430px] justify-end px-3 ${floatClass ?? 'bottom-[170px]'}`}>{box}</div>, document.body);
}
