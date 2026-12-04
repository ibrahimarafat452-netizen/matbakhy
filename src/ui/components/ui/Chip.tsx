import { Check } from 'lucide-react';
import { motion } from 'framer-motion';
import { useState, type ReactNode } from 'react';
export function ToggleChip({ selected, onClick, icon, children }: { selected: boolean; onClick: () => void; icon?: ReactNode; children: ReactNode }) {
  const [was, setWas] = useState(selected);
  const [n, setN] = useState(0);
  if (selected !== was) { setWas(selected); if (selected) setN((x) => x + 1); }
  return (
    <motion.button key={selected ? n : 'off'} type="button" role="switch" aria-checked={selected} onClick={onClick} whileTap={{ scale: 0.97 }}
      className={`touch inline-flex h-12 items-center gap-2 rounded-full border-2 px-5 text-base font-medium transition-colors ${selected && n ? 'm-chip-pop ' : ''}${selected ? 'border-olive bg-olive text-cream' : 'border-line bg-surface text-ink'}`}>
      {selected ? <Check size={18} aria-hidden /> : icon}
      {children}
    </motion.button>
  );
}
export function Pill({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-medium ${className}`}>{children}</span>;
}

import { USING_MOCK } from '../../mock/flag';
import { S as _S } from '../../strings/ar';
export function DemoBadge({ className = '' }: { className?: string }) { return USING_MOCK ? <Pill className={className}>{_S.app.demo}</Pill> : null; }
