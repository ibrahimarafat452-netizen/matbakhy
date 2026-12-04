import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { UX2, WORLD } from '../world/worldFlag';
import './ux2.css';

interface InstallEvent extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }

const standalone = () =>
  typeof window !== 'undefined' && (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true);
const isIos = () => typeof navigator !== 'undefined' && /iphone|ipad|ipod/i.test(navigator.userAgent) && !/crios|fxios/i.test(navigator.userAgent);

/** «ثبّت التطبيق»: our own install pill at the top of the home screen. Android/desktop: captures beforeinstallprompt and calls prompt() on tap.
 *  iOS Safari never fires that event, so the tap shows a one-line how-to instead. Gone once installed (standalone or appinstalled). */
export function InstallPill() {
  const { pathname } = useLocation();
  const [ev, setEv] = useState<InstallEvent | null>(null);
  const [done, setDone] = useState(standalone());
  const [hint, setHint] = useState(false);
  useEffect(() => {
    const onPrompt = (e: Event) => { e.preventDefault(); setEv(e as InstallEvent); };
    const onInstalled = () => { setDone(true); setEv(null); };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => { window.removeEventListener('beforeinstallprompt', onPrompt); window.removeEventListener('appinstalled', onInstalled); };
  }, []);
  if (!UX2 || !WORLD || pathname !== '/' || done) return null;
  const ios = isIos();
  if (!ev && !ios) return null;
  const tap = async () => {
    if (ev) {
      try { await ev.prompt(); const c = await ev.userChoice; if (c.outcome === 'accepted') setDone(true); } catch { /* prompt can only be used once */ }
      setEv(null);
    } else setHint((h) => !h);
  };
  return (
    <div className="install-wrap">
      <button type="button" className="install-pill" onClick={tap}><Download size={20} aria-hidden /><span>ثبّت التطبيق</span></button>
      {hint && ios && <p className="install-hint" role="status">دوس على زر المشاركة تحت، وبعدها «إضافة إلى الشاشة الرئيسية».</p>}
    </div>
  );
}
