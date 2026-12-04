import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useRef, type ReactNode } from 'react';
import { Button } from './Button';
import { S } from '../../strings/ar';

function Overlay({ open, onClose, children, sheet }: { open: boolean; onClose: () => void; children: ReactNode; sheet?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!open) return; const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); ref.current?.querySelector<HTMLElement>('button')?.focus(); return () => window.removeEventListener('keydown', k); }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div className={`fixed inset-0 z-[80] flex justify-center ${sheet ? 'items-end' : 'items-center'} bg-ink/45 px-4 pb-4`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <motion.div ref={ref} role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()} className="w-full max-w-[398px] rounded-card bg-surface p-6"
            initial={sheet ? { y: 80, opacity: 0 } : { scale: 0.94, opacity: 0 }} animate={{ y: 0, scale: 1, opacity: 1 }} exit={sheet ? { y: 80, opacity: 0 } : { scale: 0.96, opacity: 0 }} transition={{ type: 'spring', stiffness: 380, damping: 32 }}>{children}</motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
export function ConfirmDialog({ open, title, text, confirmLabel, cancelLabel = S.common.cancel, danger, onConfirm, onClose }: { open: boolean; title: string; text?: string; confirmLabel: string; cancelLabel?: string; danger?: boolean; onConfirm: () => void; onClose: () => void }) {
  return (
    <Overlay open={open} onClose={onClose}>
      <h2 className="section-title">{title}</h2>
      {text && <p className="mt-2 text-base leading-relaxed text-ink-soft">{text}</p>}
      <div className="mt-6 flex gap-3">
        <Button variant={danger ? 'danger' : 'olive'} className="flex-1" onClick={() => { onConfirm(); onClose(); }}>{confirmLabel}</Button>
        <Button variant="outline" className="flex-1" onClick={onClose}>{cancelLabel}</Button>
      </div>
    </Overlay>
  );
}
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  // The panel owns the height: title stays put, the body scrolls inside it, and the close button comes last.
  // Without this the sheet could grow past the viewport and the bottom of a long story was cut off.
  return (
    <Overlay open={open} onClose={onClose} sheet>
      <div className="flex max-h-[calc(100dvh-2rem)] min-h-0 flex-col">
        <h2 className="section-title mb-4 shrink-0">{title}</h2>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-[env(safe-area-inset-bottom)]">{children}</div>
      </div>
    </Overlay>
  );
}
