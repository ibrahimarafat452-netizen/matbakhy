import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
export function RollingNumber({ value, className = '' }: { value: number; className?: string }) {
  const reduce = useReducedMotion();
  const digits = String(value).split('');
  return (
    <span className={`inline-flex overflow-hidden tabular-nums leading-none ${className}`} dir="ltr" aria-label={String(value)} role="text">
      {digits.map((d, i) => (
        <span key={digits.length - i} className="relative inline-block">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span key={d} className="inline-block" aria-hidden initial={reduce ? { opacity: 0 } : { y: '70%', opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={reduce ? { opacity: 0 } : { y: '-70%', opacity: 0 }} transition={{ type: 'spring', stiffness: 400, damping: 32 }}>{d}</motion.span>
          </AnimatePresence>
        </span>
      ))}
    </span>
  );
}
