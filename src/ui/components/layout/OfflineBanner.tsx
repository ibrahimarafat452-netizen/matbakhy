import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { S } from '../../strings/ar';

/** Fixed overlay (no layout shift). The wheel and dish of the day use the local library, so only suggestions need a connection. */
export function OfflineBanner() {
  const [off, setOff] = useState(() => typeof navigator !== 'undefined' && navigator.onLine === false);
  useEffect(() => {
    const a = () => setOff(false); const b = () => setOff(true);
    window.addEventListener('online', a); window.addEventListener('offline', b);
    return () => { window.removeEventListener('online', a); window.removeEventListener('offline', b); };
  }, []);
  return (
    <AnimatePresence>
      {off && (
        <motion.div key="off" role="status" initial={{ y: -40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -40, opacity: 0 }} transition={{ duration: 0.25 }}
          className="fixed inset-x-0 top-0 z-[80] mx-auto max-w-[430px] bg-olive px-4 py-2 text-center text-[14px] leading-snug text-cream">
          {S.offlineBanner}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
