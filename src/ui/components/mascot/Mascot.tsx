import { X } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { MASCOT, type MascotPose } from './config';

/** Decorative character: pops in (scale .6 > 1, spring), bobs gently. Static under reduced motion. */
export function Mascot({ pose = 'wave', width = 125, className = '' }: { pose?: MascotPose; width?: number; className?: string }) {
  const reduce = useReducedMotion();
  return (
    <motion.div aria-hidden className={`pointer-events-none ${className}`} style={{ width, height: width * MASCOT.ratio, transformOrigin: '50% 100%' }}
      initial={reduce ? false : { scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.45, ease: [0.34, 1.56, 0.64, 1] }}>
      <div className={reduce ? '' : 'm-bob'} style={{ animationDuration: '4.2s' }}>
        <img src={MASCOT.src[pose]} alt="" width={width} height={width * MASCOT.ratio} draggable={false} decoding="async" className="block h-full w-full select-none" />
      </div>
    </motion.div>
  );
}

let shown = false; // the bubble appears once per page load
/** Speech bubble: disappears after ~4.5s, on tap, or with the X. Sits beside the mascot and never over the headline or CTA. */
export function MascotBubble({ text, className = '' }: { text: string; className?: string }) {
  const [open, setOpen] = useState(() => !shown);
  useEffect(() => { shown = true; if (!open) return; const t = setTimeout(() => setOpen(false), MASCOT.bubbleMs); return () => clearTimeout(t); }, [open]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div role="status" initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.18 } }}
          transition={{ delay: 0.9, duration: 0.35, ease: [0.34, 1.56, 0.64, 1] }} className={`absolute flex items-center rounded-2xl bg-surface text-ink shadow-md ${className}`}>
          <button type="button" onClick={() => setOpen(false)} className="px-3 py-2 text-[13px] font-medium leading-snug">{text}</button>
          <button type="button" aria-label="اقفل" onClick={() => setOpen(false)} className="touch -ms-2 flex h-12 w-10 shrink-0 items-center justify-center text-ink-soft"><X size={14} aria-hidden /></button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
