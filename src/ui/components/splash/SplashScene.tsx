import { motion, useReducedMotion } from 'framer-motion';
import { TilePattern } from '../ui/TilePattern';
import { POSE_SRC } from '../mascot/poses';
import '@/ui/pages/splash.css';

/** The splash's own picture, shared by the opening screen and the first-run preparation screen so both are one look
 *  (main 2026-12-16, Ibrahim via main: «استخدم صورة السبلاش نفسها»). Same layers, same pose, same css - the caller
 *  supplies the words. */
export function SplashScene({ children }: { children?: React.ReactNode }) {
  const reduce = useReducedMotion();
  return (
    <>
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
      {children}
    </>
  );
}
