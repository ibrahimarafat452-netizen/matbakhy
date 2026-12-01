import { Minus, Plus } from 'lucide-react';
import { t } from '@/lib/strings';
export function Stepper({
  value,
  min,
  max,
  onChange,
  label,
}: {
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
  label: string;
}) {
  const btn =
    'grid size-11 place-items-center rounded-full border border-border-strong bg-surface text-primary hover:bg-herb-tint disabled:cursor-not-allowed disabled:bg-disabled disabled:text-disabled-ink';
  return (
    <div role="group" aria-label={label} className="inline-flex items-center gap-3">
      <button
        type="button"
        className={btn}
        aria-label={t.stepper.dec}
        disabled={value <= min}
        onClick={() => onChange(value - 1)}
      >
        <Minus aria-hidden size={18} />
      </button>
      <output aria-live="polite" className="min-w-8 text-center text-xl font-bold tabular-nums">
        {value}
      </output>
      <button
        type="button"
        className={btn}
        aria-label={t.stepper.inc}
        disabled={value >= max}
        onClick={() => onChange(value + 1)}
      >
        <Plus aria-hidden size={18} />
      </button>
    </div>
  );
}
