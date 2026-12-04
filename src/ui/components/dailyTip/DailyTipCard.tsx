import { Lightbulb } from 'lucide-react';
import tips from './tips.json';
import { Sondos } from '../mascot/Sondos';

export interface Tip { id: string; text: string; source: { name: string; url: string } | null; label: string }
const TIPS = tips as Tip[];
export const dayOfYear = (d: Date) => Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(d.getFullYear(), 0, 0)) / 86400000);
/** Same tip all day, rotating by day of year. Local only, no server. */
export const tipForDate = (d: Date): Tip => TIPS[dayOfYear(d) % TIPS.length]!;

/** Daily tip on Home under today's dish: cream card, saffron bulb, the mouse says the line. Owner 6:03 AM: no source display anywhere in the UI, so the label renders only for source-less tips (the general-practice label); source data stays in tips.json. */
export function DailyTipCard() {
  const tip = tipForDate(new Date());
  return (
    <section aria-labelledby="daily-tip-h" data-testid="daily-tip" className="mt-14 flex items-center gap-3 rounded-[20px] bg-cream-300/60 py-4 ps-5 pe-3">
      <div className="min-w-0 flex-1">
        <h2 id="daily-tip-h" className="flex items-center gap-2 text-[15px] font-bold text-olive"><span className="flex h-8 w-8 items-center justify-center rounded-full bg-olive text-golden"><Lightbulb size={18} aria-hidden /></span>نصيحة اليوم</h2>
        <p className="mt-2 text-[17px] font-medium leading-[1.6] text-ink">{tip.text}</p>
        {!tip.source && <p className="mt-1.5 text-[13px] text-ink-soft">{tip.label}</p>}
      </div>
      <Sondos pose="thinking" width={123} className="shrink-0" />
    </section>
  );
}
