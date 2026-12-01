import type { ButtonHTMLAttributes } from 'react';
import { Check } from 'lucide-react';
// Selected state is shown by fill AND a check mark (never colour alone).
export function Chip({
  selected = false,
  children,
  className = '',
  ...p
}: ButtonHTMLAttributes<HTMLButtonElement> & { selected?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      {...p}
      className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border px-4 py-1.5 text-[0.9375rem] font-semibold transition-colors duration-150 ${selected ? 'border-primary bg-primary text-on-primary' : 'border-border-strong bg-surface text-text hover:bg-herb-tint'} ${className}`}
    >
      {selected && <Check aria-hidden size={16} />}
      {children}
    </button>
  );
}
