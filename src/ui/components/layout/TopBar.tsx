import { ChevronRight, Settings } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { IconButton } from '../ui/Button';
import { S } from '../../strings/ar';
import type { ReactNode } from 'react';

export function Wordmark({ className = '' }: { className?: string }) { return <span className={`font-bold tracking-tight ${className}`}>{S.app.name}</span>; }
export function TopBar({ title, onBack, trailing, light, transparent, wordmark }: { title?: string; onBack?: () => void; trailing?: ReactNode; light?: boolean; transparent?: boolean; wordmark?: boolean }) {
  const nav = useNavigate();
  const col = light ? 'text-cream' : 'text-ink';
  return (
    <header className={`relative z-30 flex h-16 items-center gap-2 px-4 ${transparent ? '' : 'bg-cream'} ${col}`}>
      {wordmark ? <Wordmark className="ps-2 text-2xl" /> : (
        <IconButton label={S.nav.back} onClick={onBack ?? (() => nav(-1))} className={light ? 'hover:bg-cream/10' : 'hover:bg-olive-50'}><ChevronRight size={24} aria-hidden /></IconButton>
      )}
      {title && <h1 className="flex-1 truncate text-xl font-bold">{title}</h1>}
      {!title && <span className="flex-1" />}
      {trailing}
    </header>
  );
}
export function GearButton({ light }: { light?: boolean }) {
  const nav = useNavigate();
  return <IconButton label={S.nav.settings} onClick={() => nav('/settings')} className={light ? 'text-cream hover:bg-cream/10' : 'text-ink hover:bg-olive-50'}><Settings size={22} aria-hidden /></IconButton>;
}
