import { NavLink, Link, Outlet } from 'react-router-dom';
import { Home, Carrot, Heart, Clock, Settings } from 'lucide-react';
import { t } from '@/lib/strings';
import { applyUpdate, useUpdateAvailable } from '@/lib/pwa';
const tabs = [
  { to: '/', label: t.nav.home, Icon: Home, end: true },
  { to: '/ingredients', label: t.nav.ingredients, Icon: Carrot, end: false },
  { to: '/favorites', label: t.nav.favorites, Icon: Heart, end: false },
  { to: '/history', label: t.nav.history, Icon: Clock, end: false },
];
const linkCls = ({ isActive }: { isActive: boolean }) =>
  `flex min-h-11 flex-1 flex-col items-center justify-center gap-0.5 px-1 text-xs font-semibold md:flex-none md:flex-row md:gap-2 md:rounded-md md:px-3 md:text-sm ${isActive ? 'text-primary underline decoration-2 underline-offset-4 md:bg-herb-tint' : 'text-text-soft hover:text-primary'}`;
export function Layout() {
  const updateAvailable = useUpdateAvailable();
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-5xl flex-col">
      <header className="flex items-center justify-between gap-3 px-4 py-3">
        <Link to="/" className="text-2xl font-bold text-primary">
          {t.appName}
        </Link>
        <nav aria-label={t.appName} className="hidden items-center gap-1 md:flex">
          {tabs.map(({ to, label, end }) => (
            <NavLink key={to} to={to} end={end} className={linkCls}>
              {label}
            </NavLink>
          ))}
        </nav>
        <Link
          to="/settings"
          aria-label={t.settings}
          className="grid size-11 place-items-center rounded-full text-primary hover:bg-herb-tint"
        >
          <Settings aria-hidden size={22} />
        </Link>
      </header>
      <main className="flex-1 px-4 pb-28 md:pb-10">
        <Outlet />
      </main>
      {updateAvailable ? (
        <div
          role="status"
          className="fixed inset-x-4 bottom-20 z-40 flex items-center justify-between gap-3 rounded-2xl bg-primary px-4 py-3 text-surface shadow-lg md:inset-x-auto md:right-4 md:bottom-4"
        >
          <span className="text-sm font-semibold">{t.pwa.update}</span>
          <button
            type="button"
            onClick={() => applyUpdate()}
            className="shrink-0 rounded-full bg-surface px-3 py-1.5 text-sm font-bold text-primary"
          >
            {t.pwa.updateBtn}
          </button>
        </div>
      ) : null}
      <nav
        aria-label={t.appName}
        className="fixed inset-x-0 bottom-0 z-30 flex border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        {tabs.map(({ to, label, Icon, end }) => (
          <NavLink key={to} to={to} end={end} className={linkCls}>
            <Icon aria-hidden size={22} />
            {label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
