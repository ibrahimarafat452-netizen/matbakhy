import { Search, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { DishSearch } from './DishSearch';
import { HOME_COPY } from './homeCopy';

/** World home: a pill above the meal board opens the dish search on its own sheet (room for the keyboard and the results). */
export function DishSearchLauncher({ top }: { top: number }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open]);
  return (
    <>
      {/* Owner review 2026-12-04 (second pass): search is present but quiet - the meal board reads first. 72% wide and
          centred, 44dp tall, no fill and no shadow, just a hairline warm border over the artwork, 13px label, 11.5px
          placeholder, 15px icon. Still 10px above the meal board title and clear of the window/door focal point. */}
      <button type="button" onClick={() => setOpen(true)} data-testid="dish-launch" aria-haspopup="dialog"
        className="absolute z-[7] flex h-11 min-h-11 items-center gap-1.5 rounded-full border border-[#7A4A1A]/25 bg-[rgba(255,248,236,0.78)] px-3 text-start text-[13px] font-semibold text-olive backdrop-blur-[8px]"
        style={{ left: '14%', width: '72%', margin: 0, top }}>
        <Search size={15} aria-hidden /><span className="flex-1 truncate">{HOME_COPY.dish.label}</span><span className="text-[11.5px] font-medium text-ink-soft">{HOME_COPY.dish.placeholder}</span>
      </button>
      {open && (
        <div role="dialog" aria-modal="true" aria-label={HOME_COPY.dish.label} className="fixed inset-0 z-50 overflow-y-auto bg-cream/95 p-4 backdrop-blur-sm">
          <button type="button" aria-label={HOME_COPY.dish.close} onClick={() => setOpen(false)} className="touch mb-3 flex h-12 w-12 items-center justify-center rounded-full border-2 border-[#B4781F]/70 bg-surface text-olive"><X size={22} aria-hidden /></button>
          <DishSearch autoFocus />
        </div>
      )}
    </>
  );
}
