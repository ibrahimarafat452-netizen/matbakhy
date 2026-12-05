import { AnimatePresence, motion } from 'framer-motion';
import { useLocation } from 'react-router-dom';
import { applyUpdate, useUpdateAvailable } from '../../../lib/pwa';
import { S } from '../../strings/ar';

/** A new service worker is waiting: the user decides when to reload (SKIP_WAITING). Fixed overlay, no layout shift. */
export function UpdateBanner() {
  const loc = useLocation();
  // never over a game scene or the cooking flow: it would cover sheets/rating; it appears again on the next normal screen
  // main 2026-12-05: home was excluded in world mode, so a returning cook on the home screen never saw the update at all.
  const inScene = /^\/(fridge|fageny|stove|daftar|cook|loading)/.test(loc.pathname);
  const ready = useUpdateAvailable() && !inScene;
  return (
    <AnimatePresence>
      {ready && (
        <motion.div key="upd" role="status" initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 60, opacity: 0 }} transition={{ duration: 0.25 }}
          className="fixed inset-x-3 bottom-24 z-[85] mx-auto flex max-w-[400px] items-center justify-between gap-3 rounded-2xl bg-olive px-4 py-2 text-cream shadow-lg">
          <span className="text-[15px]">{S.update.text}</span>
          <button type="button" onClick={applyUpdate} className="touch rounded-full bg-golden px-5 text-[15px] font-bold text-goldink">{S.update.go}</button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
