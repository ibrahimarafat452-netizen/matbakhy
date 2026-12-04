import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useState } from 'react';
import { useQuota } from '../../hooks/useQuota';
import { S } from '../../strings/ar';
import { MASCOT } from '../mascot/config';

const KEY = 'matbakhy.welcome.v1';
const seen = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return true; } };
/** One-time welcome after the splash (APP-TEXTS). No privacy or data claims. The mascot appears here only as part of this screen. */
export function Welcome({ ready }: { ready: boolean }) {
  const reduce = useReducedMotion();
  const quota = useQuota();
  const [done, setDone] = useState(seen);
  const close = () => { try { localStorage.setItem(KEY, '1'); } catch { /* private mode: shows again next time */ } setDone(true); };
  const W = S.welcome;
  return (
    <AnimatePresence>
      {ready && !done && (
        <motion.div key="welcome" role="dialog" aria-modal="true" aria-labelledby="welcome-h" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.2 } }}
          className="fixed inset-0 z-[90] mx-auto flex max-w-[430px] flex-col items-center justify-center bg-cream px-8 text-center">
          <div className="relative mb-4">
            <motion.img src={MASCOT.src.wave} alt="" width={150} height={150 * MASCOT.ratio} draggable={false} initial={reduce ? false : { scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 18 }} />
            <span className="absolute -top-2 start-full -ms-4 whitespace-nowrap rounded-xl bg-surface px-3 py-1.5 text-[14px] font-bold text-olive shadow-[0_1px_4px_rgba(41,40,32,0.12)]">{W.bubble}<span aria-hidden className="absolute top-1/2 -mt-1 h-2 w-2 rotate-45 bg-surface" style={{ insetInlineStart: -3 }} /></span>
          </div>
          <h1 id="welcome-h" className="display text-[32px] text-olive">{W.title}</h1>
          <p className="mt-3 text-lg leading-relaxed text-ink-soft">{W.text(quota.limit)}</p>
          <button type="button" onClick={close} className="touch mt-8 h-14 w-full rounded-[28px] bg-olive text-lg font-bold text-cream">{W.go}</button>
          <p className="mt-3 text-[15px] text-ink-soft">{W.note}</p>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
