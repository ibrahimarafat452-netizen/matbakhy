import { motion } from 'framer-motion';
import { Clock, Heart, House } from 'lucide-react';
import { NavLink, useLocation } from 'react-router-dom';
import { S } from '../../strings/ar';

const ITEMS = [{ to: '/', label: S.nav.home, Icon: House }, { to: '/favorites', label: S.nav.favorites, Icon: Heart }, { to: '/history', label: S.nav.history, Icon: Clock }];
// /fridge, /fageny and /stove are the game world: no app chrome at all in the scene (owner directive 2026-12-02).
export const HIDE_NAV = [/^\/ingredients/, /^\/recipe\//, /^\/cook\//, /^\/loading/, /^\/fridge/, /^\/fageny/, /^\/stove/, /^\/daftar/];
export function BottomNav() {
  const { pathname } = useLocation();
  if (HIDE_NAV.some((r) => r.test(pathname))) return null;
  const active = ITEMS.findIndex((i) => (i.to === '/' ? pathname === '/' || pathname.startsWith('/results') : pathname.startsWith(i.to)));
  return (
    <nav aria-label="التنقل" className="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-[430px] px-4 pb-[max(16px,env(safe-area-inset-bottom))]">
      <ul className="flex h-16 items-center rounded-full border border-line bg-surface p-1.5 shadow-[0_6px_24px_rgba(41,40,32,0.12)]">
        {ITEMS.map((it, i) => (
          <li key={it.to} className="relative flex-1">
            <NavLink to={it.to} aria-label={it.label} aria-current={active === i ? 'page' : undefined} className="relative z-10 flex h-[52px] flex-col items-center justify-center gap-0.5 whitespace-nowrap rounded-full text-xs font-medium">
              {active === i && <motion.span layoutId="nav-indicator" className="absolute inset-0 -z-10 rounded-full bg-olive" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
              <it.Icon size={19} aria-hidden className={active === i ? 'text-cream' : 'text-ink-soft'} fill={active === i && it.to === '/favorites' ? 'currentColor' : 'none'} />
              <span className={active === i ? 'text-cream' : 'text-ink-soft'}>{it.label}</span>
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
