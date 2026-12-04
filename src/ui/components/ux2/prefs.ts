import { useSyncExternalStore } from 'react';

/** UX pass 2 preferences, device-local (localStorage). Step voice and small sounds are ON by default (owner via main: voice open by default, it only speaks when the device has an Arabic voice); reduced motion is OFF; sounds are ON by default (owner via main, 8:46) with a mute switch in Settings; the system prefers-reduced-motion setting
 *  are the visitor's choice, never assumed. The system prefers-reduced-motion setting still applies on its own. */
export type FontSize = 'm' | 'l' | 'xl';
export interface Ux2Prefs { voice: boolean; sfx: boolean; reduceMotion: boolean; font: FontSize }
const KEY = 'matbakhy:ux2:prefs:v1';
const DEFAULTS: Ux2Prefs = { voice: true, sfx: true, reduceMotion: false, font: 'm' };

function read(): Ux2Prefs {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return DEFAULTS;
    const j = JSON.parse(raw) as Partial<Ux2Prefs>;
    return {
      voice: j.voice !== false, sfx: j.sfx !== false, reduceMotion: j.reduceMotion === true,
      font: j.font === 'l' || j.font === 'xl' ? j.font : 'm',
    };
  } catch { return DEFAULTS; }
}
let cache: Ux2Prefs = DEFAULTS;
let loaded = false;
const subs = new Set<() => void>();
const get = (): Ux2Prefs => { if (!loaded) { cache = read(); loaded = true; } return cache; };
const FONT_PCT: Record<FontSize, string> = { m: '100%', l: '112.5%', xl: '125%' };

/** apply to the document: root font size (rem-based UI scales) and a motion attribute the CSS keys off */
export function applyPrefs(p: Ux2Prefs = get()): void {
  if (typeof document === 'undefined') return;
  document.documentElement.style.fontSize = FONT_PCT[p.font];
  document.documentElement.dataset.motion = p.reduceMotion ? 'reduce' : '';
}
export function setPrefs(patch: Partial<Ux2Prefs>): void {
  cache = { ...get(), ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(cache)); } catch { /* private mode: lasts for the session */ }
  applyPrefs(cache);
  subs.forEach((f) => f());
}
export const getPrefs = get;
export function usePrefs(): Ux2Prefs {
  return useSyncExternalStore((cb) => { subs.add(cb); return () => { subs.delete(cb); }; }, get, () => DEFAULTS);
}
