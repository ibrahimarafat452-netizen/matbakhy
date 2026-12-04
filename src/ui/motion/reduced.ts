// One switch for motion. CSS reads the media query directly (styles/motion.css); JS motion (burst, fly, WAAPI)
// asks motionOk(). The attribute on <html> lets tests and the dev panel force either state.
const mq = typeof window !== 'undefined' && 'matchMedia' in window ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
export const motionOk = (): boolean => !(mq?.matches) && document.documentElement.dataset.motion !== 'reduce';
export function initMotion(): void {
  const set = () => { document.documentElement.dataset.motion = mq?.matches ? 'reduce' : 'full'; };
  set();
  mq?.addEventListener?.('change', set);
  // pause the looping background layers while the tab is hidden
  document.addEventListener('visibilitychange', () => { document.documentElement.dataset.visible = document.hidden ? 'no' : 'yes'; });
}
