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
      {/* Owner 2026-12-04 (late): the bar carries no words when it is empty - just the magnifier - and it is half width on
          the left so it stops competing with the meal board. 44dp tall, hairline warm border, no fill, no shadow. The name
          is still on the button for screen readers and for the opened sheet's title. */}
      <button type="button" onClick={() => setOpen(true)} data-testid="dish-launch" aria-haspopup="dialog"
        aria-label={HOME_COPY.dish.label}
        className="absolute z-[7] flex h-11 min-h-11 items-center justify-center rounded-full border border-[#7A4A1A]/25 bg-[rgba(255,248,236,0.78)] text-olive backdrop-blur-[8px]"
        style={{ left: '5%', width: '50%', margin: 0, top }}>
        <Search size={17} aria-hidden />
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
