import { Settings } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { UX2, WORLD, WORLD_PATHS } from '../world/worldFlag';
import { S } from '../../strings/ar';
import './ux2.css';

/** Always-visible settings gear on every kitchen-world screen (owner review: settings were not discoverable). A real 44px target (measured 44x44 at 390 and 360),
 *  top corner opposite the back/chips bar. Settings keeps the back path (history), so returning lands on the same screen. */
export function GearFab() {
  const nav = useNavigate();
  const { pathname } = useLocation();
  if (!UX2 || !WORLD || !WORLD_PATHS.test(pathname)) return null;
  return (
    <button type="button" className="gear-fab" aria-label={S.nav.settings} onClick={() => nav('/settings')}>
      <Settings size={22} aria-hidden />
    </button>
  );
}
