import { AnimatePresence, motion } from 'framer-motion';
import { useStore } from '../../app/store';
export function Toaster({ bottom = 96 }: { bottom?: number }) {
  const { toasts, dismissToast } = useStore();
  return (
    <div className="pointer-events-none fixed inset-x-0 z-[70] mx-auto flex max-w-[430px] flex-col items-center gap-2 px-4" style={{ bottom }} role="status" aria-live="polite">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div key={t.id} layout initial={{ opacity: 0, y: 16, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8 }} transition={{ type: 'spring', stiffness: 400, damping: 30 }}
            className="pointer-events-auto flex min-h-12 items-center gap-3 rounded-full bg-ink py-2 ps-5 pe-2 text-base text-cream">
            <span>{t.text}</span>
            {t.actionLabel && <button type="button" onClick={() => { t.onAction?.(); dismissToast(t.id); }} className="touch rounded-full px-4 font-bold text-golden">{t.actionLabel}</button>}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
