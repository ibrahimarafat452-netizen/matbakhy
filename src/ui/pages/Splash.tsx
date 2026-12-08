import { useEffect } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { TilePattern } from '../components/ui/TilePattern';
import { S } from '../strings/ar';
import { MASCOT_NAME, POSE_SRC } from '../components/mascot/poses';
import './splash.css';

/** The first moment of the app: the guide herself, the name, and the kitchen's own colours. One gentle breath on her, one
 *  rise on the words, nothing else moving.
 *  Duration (Ibrahim via main 2026-12-08, QA): the old fixed 3000 ms hold kept «سندس بتجهّز المطبخ» on screen for 2-3 s on
 *  a warm load, covering an app that was already ready. It now leaves as soon as the page is ready - 200 ms floor so the
 *  mark registers, then out on the next tick after `load`, and never more than 600 ms. It still shows on every open
 *  (owner 2026-12-05) and still stores nothing. */
/** main 2026-12-05: the splash leaves on a cut, never a fade. A fade showed the splash's own words over the page's words
 *  (two layers of Arabic text on screen at once), so the exit duration is 0 and the page appears the moment it is gone. */
export function Splash({ onDone }: { onDone: () => void }) {
  const reduce = useReducedMotion();
  useEffect(() => {
    let done = false;
    const finish = () => { if (done) return; done = true; onDone(); };
    const floor = setTimeout(finish, 200); // long enough to read the name, short enough not to sit in the way
    const cap = setTimeout(finish, 600); // a slow network never holds the app behind the splash
    const ready = () => { setTimeout(finish, 60); }; // the app is ready: one tick to paint, then out
    if (document.readyState === 'complete') ready(); else window.addEventListener('load', ready, { once: true });
    return () => { clearTimeout(floor); clearTimeout(cap); window.removeEventListener('load', ready); };
  }, [onDone]);
  return (
    <motion.div role="button" tabIndex={0} aria-label="تخطي" onClick={onDone} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onDone()}
      className="splash fixed inset-0 z-[100] mx-auto flex max-w-[430px] flex-col items-center justify-center overflow-hidden text-ink" initial={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0 } }}>
      <div className="splash-glow" aria-hidden />
      <div className="splash-arch" aria-hidden />
      <div className="splash-halo" aria-hidden />
      <TilePattern id="splash-tile" opacity={0.05} color="#B5702F" draw size={96} />
      <div className="splash-vignette" aria-hidden />
      <div className="splash-sill" aria-hidden />
      <motion.img src={POSE_SRC.idle} alt="" aria-hidden draggable={false}
        className="splash-girl relative h-[62vh] max-h-[540px] w-auto select-none"
        initial={reduce ? false : { opacity: 0, y: 14, scale: 0.985 }}
        animate={reduce ? { opacity: 1 } : { opacity: 1, y: [0, -3.5, 0], scale: 1 }}
        transition={reduce ? { duration: 0.3 } : { opacity: { duration: 0.7 }, y: { duration: 5.2, repeat: Infinity, ease: 'easeInOut' }, scale: { duration: 0.9, ease: 'easeOut' } }} />
      <motion.h1 initial={reduce ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08, duration: 0.28 }}
        className="splash-name relative mt-6 px-6 text-center text-[44px] font-bold">{S.app.name}</motion.h1>
      <motion.p initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.14, duration: 0.24 }}
        className="splash-tag relative">{S.app.tagline}</motion.p>
      <motion.p initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.2, duration: 0.24 }}
        className="splash-status relative"><span className="splash-dots" aria-hidden><i /><i /><i /></span>{MASCOT_NAME} بتجهّز المطبخ</motion.p>
    </motion.div>
  );
}
