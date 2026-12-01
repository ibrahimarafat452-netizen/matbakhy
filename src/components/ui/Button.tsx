import type { ButtonHTMLAttributes } from 'react';
type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
const styles: Record<Variant, string> = {
  primary: 'bg-primary text-on-primary hover:bg-primary-hover active:bg-primary-pressed',
  secondary: 'bg-surface text-primary border border-border-strong hover:bg-herb-tint',
  ghost: 'bg-transparent text-primary hover:bg-herb-tint',
  danger: 'bg-error-tint text-error border border-error hover:brightness-95',
};
export function Button({
  variant = 'primary',
  className = '',
  ...p
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      type="button"
      {...p}
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-5 py-2 font-semibold transition-colors duration-150 disabled:cursor-not-allowed disabled:bg-disabled disabled:text-disabled-ink disabled:border-transparent ${styles[variant]} ${className}`}
    />
  );
}
