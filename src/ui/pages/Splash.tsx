import { useEffect } from 'react';
import { motion } from 'framer-motion';
import { TilePattern } from '../components/ui/TilePattern';
import { S } from '../strings/ar';

export function Splash({ onDone }: { onDone: () => void }) {
  useEffect(() => { const t = setTimeout(onDone, 1200); return () => clearTimeout(t); }, [onDone]);
  return (
    <motion.div role="button" tabIndex={0} aria-label="تخطي" onClick={onDone} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onDone()}
      className="fixed inset-0 z-[100] mx-auto flex max-w-[430px] flex-col items-center justify-center overflow-hidden bg-olive text-cream" initial={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.3 } }}>
      <TilePattern id="splash-tile" opacity={0.06} draw size={96} />
      <motion.h1 initial={{ scale: 0.7, opacity: 0, y: 16 }} animate={{ scale: 1, opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 200, damping: 14, delay: 0.15 }} className="relative text-[64px] font-bold leading-none tracking-tight">{S.app.name}</motion.h1>
      <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.65, duration: 0.4 }} className="relative mt-4 text-lg text-cream">{S.app.tagline}</motion.p>
    </motion.div>
  );
}
