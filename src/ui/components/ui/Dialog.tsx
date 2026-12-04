import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Button } from './Button';
import { S } from '../../strings/ar';

function Overlay({ open, onClose, children, sheet, labelledBy }: { open: boolean; onClose: () => void; children: ReactNode; sheet?: boolean; labelledBy?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const restore = useRef<HTMLElement | null>(null);
  // A dialog keeps the keyboard inside itself: Escape closes it, Tab wraps between its own controls, and closing it
  // puts focus back where the tap started. Without this a screen-reader user tabbed into the page behind the sheet
  // (findings 21/32), and a keyboard user could never reach the buttons that closed it.
  useEffect(() => {
    if (!open) return;
    restore.current = document.activeElement as HTMLElement | null;
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); onClose(); return; }
      if (e.key !== 'Tab' || !ref.current) return;
      const nodes = Array.from(ref.current.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')).filter((n) => !n.hasAttribute('disabled') && n.tabIndex !== -1);
      if (nodes.length === 0) { e.preventDefault(); return; }
      const first = nodes[0]!;
      const last = nodes[nodes.length - 1]!;
      const active = document.activeElement as HTMLElement | null;
      if (!active || !ref.current.contains(active)) { e.preventDefault(); first.focus({ preventScroll: true }); return; }
      if (e.shiftKey && active === first) { e.preventDefault(); last.focus({ preventScroll: true }); }
      else if (!e.shiftKey && active === last) { e.preventDefault(); first.focus({ preventScroll: true }); }
    };
    window.addEventListener('keydown', k);
    ref.current?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true }); /* no scroll to the focused button: a long sheet opens at its top (owner 2026-12-05) */
    return () => {
      window.removeEventListener('keydown', k);
      const back = restore.current;
      restore.current = null;
      if (back && document.contains(back)) back.focus({ preventScroll: true });
    };
  }, [open, onClose]);
  // Rendered on document.body: inside the stove scene (a transformed, zoomed stage) a fixed overlay is laid out against that
  // stage instead of the screen, which clipped the dish story and let the pot sheet's button show through (owner 2026-12-05).
  const tree = (
    <AnimatePresence>
      {open && (
        <motion.div className={`fixed inset-0 z-[80] flex justify-center ${sheet ? 'items-end' : 'items-center'} bg-ink/45 px-4 pb-4`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <motion.div ref={ref} role="dialog" aria-modal="true" aria-labelledby={labelledBy} onClick={(e) => e.stopPropagation()} className="w-full max-w-[398px] rounded-card bg-surface p-6"
            initial={sheet ? { y: 80, opacity: 0 } : { scale: 0.94, opacity: 0 }} animate={{ y: 0, scale: 1, opacity: 1 }} exit={sheet ? { y: 80, opacity: 0 } : { scale: 0.96, opacity: 0 }} transition={{ type: 'spring', stiffness: 380, damping: 32 }}>{children}</motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
  return typeof document === 'undefined' ? tree : createPortal(tree, document.body);
}
export function ConfirmDialog({ open, title, text, confirmLabel, cancelLabel = S.common.cancel, danger, onConfirm, onClose }: { open: boolean; title: string; text?: string; confirmLabel: string; cancelLabel?: string; danger?: boolean; onConfirm: () => void; onClose: () => void }) {
  return (
    <Overlay open={open} onClose={onClose} labelledBy="dialog-title">
      <h2 id="dialog-title" className="section-title">{title}</h2>
      {text && <p className="mt-2 text-base leading-relaxed text-ink-soft">{text}</p>}
      <div className="mt-6 flex gap-3">
        <Button variant={danger ? 'danger' : 'olive'} className="flex-1" onClick={() => { onConfirm(); onClose(); }}>{confirmLabel}</Button>
        <Button variant="outline" className="flex-1" onClick={onClose}>{cancelLabel}</Button>
      </div>
    </Overlay>
  );
}
export function Sheet({ open, onClose, title, children, closeLabel }: { open: boolean; onClose: () => void; title: string; children: ReactNode; closeLabel?: string }) {
  // The panel owns the height: title stays put, the body scrolls inside it, and the close button comes last.
  // Without this the sheet could grow past the viewport and the bottom of a long story was cut off.
  return (
    <Overlay open={open} onClose={onClose} sheet labelledBy="sheet-title">
      <div className="flex max-h-[calc(100dvh-5rem)] min-h-0 flex-col">
        {closeLabel ? (
          <div className="mb-3 flex shrink-0 items-start justify-between gap-3">
            <h2 id="sheet-title" className="section-title">{title}</h2>
            <button type="button" onClick={onClose} aria-label={closeLabel} className="touch flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-[1.5px] border-olive/60 text-[20px] leading-none text-olive">×</button>
          </div>
        ) : <h2 id="sheet-title" className="section-title mb-4 shrink-0">{title}</h2>}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-[calc(env(safe-area-inset-bottom)+8px)]">{children}</div>
      </div>
    </Overlay>
  );
}
