import { Search, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { DishSearch } from './DishSearch';
import { HOME_COPY } from './homeCopy';

/** World home: a pill above the meal board opens the dish search on its own sheet (room for the keyboard and the results). */
export function DishSearchLauncher({ top, onToFridge }: { top: number; onToFridge?: () => void }) {
  // Ibrahim 2026-12-07: «ابحث عن أكلة» on the stove is a route here, so the sheet opens on arrival (?search=1)
  const [params] = useSearchParams();
  const [open, setOpen] = useState(params.get('search') === '1');
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open]);
  return (
    <>
      {/* Owner 2026-12-05: quieter bar, but the words are back so a person knows they can search a dish by name. The tap area is
          44dp tall and 46% wide; the visible pill inside it is 34dp, small muted 11.5px words, no fill shadow. */}
      <button type="button" onClick={() => setOpen(true)} data-testid="dish-launch" aria-haspopup="dialog" aria-label={HOME_COPY.dish.label}
        className="absolute z-[7] flex h-11 min-h-11 items-center"
        style={{ left: '5%', width: '46%', margin: 0, top }}>
        <span className="flex h-[34px] w-full items-center gap-1.5 rounded-full border border-[#7A4A1A]/20 bg-[rgba(255,248,236,0.72)] px-3 text-start backdrop-blur-[8px]">
          <Search size={16} aria-hidden className="shrink-0 text-olive/80" /><span className="flex-1 truncate text-[11.5px] font-medium text-ink-soft">{HOME_COPY.dish.label}</span>
        </span>
      </button>
      {open && (
        <div role="dialog" aria-modal="true" aria-label={HOME_COPY.dish.label} className="fixed inset-0 z-50 overflow-y-auto bg-cream/95 p-4 backdrop-blur-sm">
          <button type="button" aria-label={HOME_COPY.dish.close} onClick={() => setOpen(false)} className="touch mb-3 flex h-12 w-12 items-center justify-center rounded-full border-2 border-[#B4781F]/70 bg-surface text-olive"><X size={22} aria-hidden /></button>
          <DishSearch autoFocus onToFridge={onToFridge ? () => { setOpen(false); onToFridge(); } : undefined} />
        </div>
      )}
    </>
  );
}
