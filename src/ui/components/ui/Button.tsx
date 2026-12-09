import { motion } from 'framer-motion';
import type { ReactNode } from 'react';
type V = 'olive' | 'golden' | 'outline' | 'outlineLight' | 'ghost' | 'danger' | 'cream';
const VARIANT: Record<V, string> = {
  olive: 'bg-olive text-cream hover:bg-olive-600 active:bg-olive-700 disabled:bg-disabled disabled:text-white',
  golden: 'bg-golden text-goldink hover:bg-golden-600 active:bg-golden-600',
  cream: 'bg-cream text-olive hover:bg-cream-200',
  outline: 'border-2 border-olive text-olive bg-transparent hover:bg-olive-50 active:bg-olive-100 disabled:border-disabled disabled:text-ink-soft',
  outlineLight: 'border-2 border-cream/60 text-cream bg-transparent hover:bg-cream/10 disabled:border-cream/20 disabled:text-cream/30',
  ghost: 'text-olive hover:bg-olive-50 active:bg-olive-100',
  danger: 'bg-danger text-white hover:opacity-90',
};
interface Props { children: ReactNode; onClick?: () => void; variant?: V; className?: string; disabled?: boolean; type?: 'button' | 'submit'; 'aria-label'?: string; size?: 'md' | 'lg' | 'sm'; id?: string }
export function Button({ children, onClick, variant = 'olive', className = '', disabled, size = 'md', type = 'button', id, ...a }: Props) {
  const sz = size === 'lg' ? 'h-14 px-8 text-lg rounded-full' : size === 'sm' ? 'h-12 px-5 text-base rounded-full' : 'h-12 px-6 text-base rounded-full';
  return (
    <motion.button id={id} type={type} onClick={onClick} disabled={disabled} whileTap={disabled ? undefined : { scale: 0.97 }} transition={{ type: 'spring', stiffness: 500, damping: 30 }}
      className={`touch inline-flex items-center justify-center gap-2 font-bold transition-colors ${sz} ${VARIANT[variant]} ${className}`} {...a}>{children}</motion.button>
  );
}
export function IconButton({ children, label, onClick, className = '', pressed, disabled = false }: { children: ReactNode; label: string; onClick?: () => void; className?: string; pressed?: boolean; disabled?: boolean }) {
  return (
    <motion.button type="button" aria-label={label} aria-pressed={pressed} aria-disabled={disabled || undefined} disabled={disabled} onClick={onClick} whileTap={disabled ? undefined : { scale: 0.92 }} className={`touch flex h-12 w-12 items-center justify-center rounded-full transition-colors ${className}`}>{children}</motion.button>
  );
}
