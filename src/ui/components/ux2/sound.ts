import { getPrefs } from './prefs';
import { play } from './sfx';

/** Step voice and small sounds. Free and on-device only: the browser's speech synthesis and a few WebAudio blips generated in code
 *  (no audio files, no network). Everything is gated by the visitor's own switches in Settings. */
const synth = (): SpeechSynthesis | null => (typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null);

/** true when this device has at least one Arabic voice installed (voices can load late: call again after the first read) */
export function hasArabicVoice(): boolean {
  const s = synth();
  return !!s && s.getVoices().some((v) => v.lang.toLowerCase().startsWith('ar'));
}
export function voicesReady(cb: () => void): () => void {
  const s = synth();
  if (!s) return () => undefined;
  s.addEventListener('voiceschanged', cb);
  return () => s.removeEventListener('voiceschanged', cb);
}
export function stopSpeech(): void { try { synth()?.cancel(); } catch { /* ignore */ } }
/** reads one step aloud when the visitor turned the voice on AND the device has an Arabic voice; returns whether it started */
export function speak(text: string): boolean {
  const s = synth();
  if (!s || !getPrefs().voice || !text.trim()) return false;
  const v = s.getVoices().find((x) => x.lang.toLowerCase() === 'ar-eg') ?? s.getVoices().find((x) => x.lang.toLowerCase().startsWith('ar'));
  if (!v) return false;
  try {
    s.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.voice = v; u.lang = v.lang; u.rate = 0.95;
    s.speak(u);
    return true;
  } catch { return false; }
}

/** step bell, or the finish melody (UX2 sound map) */
export function blip(kind: 'step' | 'done'): void { play(kind === 'done' ? 'finish' : 'step'); }
