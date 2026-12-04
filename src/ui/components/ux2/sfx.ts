import { getPrefs } from './prefs';

/** Small kitchen sounds, all generated in the browser (Web Audio, no files, no network). Approved sound map (owner via main 8:46):
 *  very light ambient simmer + rare soft crackle; wooden tap on buttons; two-tone up on pick, soft down on deselect; (no sound on screen changes);
 *  rustle on «غيّرهم»; fire crackle + warm tone when cooking starts; soft bell on step done; two tones when a timer ends; short melody on finish;
 *  very soft descending tone on errors. UI cues are silent while the voice reads, the tab is hidden, or the visitor muted sounds in Settings. */
type Cue = 'reveal' | 'tap' | 'pick' | 'drop' | 'rustle' | 'start' | 'step' | 'timer' | 'finish' | 'error' | 'save' | 'open' | 'stamp' | 'place';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let ambient: { stop: () => void } | null = null;
const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const speaking = () => { try { return !!window.speechSynthesis?.speaking; } catch { return false; } };
const AC = (): typeof AudioContext | undefined => typeof window === 'undefined' ? undefined : window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;

/** true only after a real gesture: Chrome refuses (and logs a warning about) an AudioContext created or resumed before one */
let unlocked = false;

function ensure(): AudioContext | null {
  if (ctx) return ctx;
  if (!unlocked) return null;
  const A = AC(); if (!A) return null;
  try { ctx = new A(); master = ctx.createGain(); master.gain.value = 2.4; const soft = ctx.createBiquadFilter(); soft.type = 'lowpass'; soft.frequency.value = 9500; soft.Q.value = 0.5; const pres = ctx.createBiquadFilter(); pres.type = 'peaking'; pres.frequency.value = 2800; pres.Q.value = 0.8; pres.gain.value = 4; const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.003; comp.release.value = 0.2; master.connect(pres); pres.connect(soft); soft.connect(comp); comp.connect(ctx.destination); } catch { return null; }
  return ctx;
}
const enabled = () => getPrefs().sfx && !document.hidden;
function noise(at: number, dur: number, vol: number, lo: number, hi: number) {
  const c = ctx!, n = Math.max(1, Math.floor(c.sampleRate * dur)), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = c.createBufferSource(); s.buffer = b;
  const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = (lo + hi) / 2; f.Q.value = 0.8;
  const g = c.createGain(); g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  s.connect(f); f.connect(g); g.connect(master!); s.start(at);
}

/** v6 sound direction: modern and clean. Glass chimes (a sine with a bright inharmonic partial), soft wood and bubble pops, airy sparkle. C major pentatonic, so every combination sounds good together. */
const P = { C5: 523.25, D5: 587.33, E5: 659.25, G5: 783.99, A5: 880, C6: 1046.5, D6: 1174.7, E6: 1318.5, G6: 1568, C7: 2093 };
function env(g: GainNode, at: number, peak: number, dur: number, att = 0.004) { g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(peak, at + att); g.gain.exponentialRampToValueAtTime(0.0001, at + dur); }
/** a glass chime: fundamental plus a bright partial at 2.76x that dies fast, which is the clear, expensive "ting" of a modern UI */
function glass(f: number, at: number, vol: number, dur = 0.9) {
  const c = ctx!;
  ([[1, 1, dur], [2.76, 0.32, dur * 0.35], [5.4, 0.08, dur * 0.18]] as const).forEach(([m, k, d]) => {
    const o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.value = f * m; env(g, at, vol * k, d); o.connect(g); g.connect(master!); o.start(at); o.stop(at + d + 0.05);
  });
}
/** a soft bubble pop: a quick upward sweep, round and short */
function pop(at: number, vol: number, f = 420) {
  const c = ctx!, o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(f * 0.6, at); o.frequency.exponentialRampToValueAtTime(f * 1.5, at + 0.07); env(g, at, vol, 0.13, 0.003); o.connect(g); g.connect(master!); o.start(at); o.stop(at + 0.18);
}
/** a warm wood knock: a short low sine drop with a tiny click */
function wood(at: number, vol: number, f = 300) {
  const c = ctx!, o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(f * 1.4, at); o.frequency.exponentialRampToValueAtTime(f * 0.7, at + 0.08); env(g, at, vol, 0.14, 0.002); o.connect(g); g.connect(master!); o.start(at); o.stop(at + 0.2);
  noise(at, 0.025, vol * 0.35, 1800, 4200);
}
/** airy sparkle: a fast upward run of tiny glass notes */
function sparkle(at: number, vol: number, notes: number[] = [P.E6, P.G6, P.C7]) { notes.forEach((f, i) => glass(f, at + i * 0.055, vol * (1 - i * 0.18), 0.5)); }
export const NOTE = { C5: 523.25, E5: 659.25, G5: 783.99, C6: 1046.5, A4: 440, D5: 587.33 };

export function play(cue: Cue): void {
  if (!enabled() || speaking()) return;
  const c = ensure(); if (!c) return;
  if (c.state === 'suspended') void c.resume();
  const t = c.currentTime;
  try {
    switch (cue) {
      case 'tap': wood(t, 0.16); glass(P.G6, t + 0.01, 0.03, 0.25); break;
      case 'pick': pop(t, 0.16, 460); glass(P.E6, t + 0.05, 0.06, 0.6); break;
      case 'drop': pop(t, 0.12, 340); glass(P.G5, t + 0.04, 0.045, 0.45); break;
      case 'rustle': noise(t, 0.09, 0.05, 4500, 9000); pop(t + 0.07, 0.07, 520); break;
      case 'start': glass(P.C5, t, 0.1, 1.1); glass(P.G5, t + 0.07, 0.09, 1.1); glass(P.C6, t + 0.14, 0.09, 1.3); sparkle(t + 0.22, 0.05); break;
      case 'step': glass(P.E6, t, 0.09, 0.7); glass(P.G6, t + 0.08, 0.06, 0.6); break;
      case 'reveal': { // a rising glass run, a bloom chord, then a bright sparkle shower on top
        [P.C5, P.D5, P.E5, P.G5, P.A5, P.C6].forEach((f, i) => glass(f, t + i * 0.085, 0.07 + i * 0.012, 0.8));
        const k = t + 0.62; [P.C5, P.G5, P.E6, P.C6].forEach((f, i) => glass(f, k + i * 0.02, 0.12, 2.0)); pop(k, 0.16, 300);
        sparkle(k + 0.1, 0.07, [P.G6, P.C7, P.E6, P.G6, P.C7]); break; }
      case 'timer': for (let i = 0; i < 3; i++) { glass(P.A5, t + i * 0.5, 0.12, 0.7); glass(P.E6, t + i * 0.5 + 0.12, 0.1, 0.7); } break;
      case 'finish': [P.C5, P.E5, P.G5, P.C6].forEach((f, i) => glass(f, t + i * 0.11, 0.1, 1.2)); glass(P.E6, t + 0.5, 0.11, 1.8); glass(P.G6, t + 0.5, 0.08, 1.8); sparkle(t + 0.55, 0.06); break;
      case 'error': glass(P.D5, t, 0.08, 0.5); glass(P.A5 * 0.5, t + 0.12, 0.08, 0.7); break;
      case 'save': pop(t, 0.12, 520); glass(P.C6, t + 0.05, 0.07, 0.6); glass(P.G6, t + 0.12, 0.06, 0.8); break;
      case 'open': sparkle(t, 0.05, [P.G5, P.C6, P.E6]); break;
      case 'stamp': wood(t, 0.24, 190); glass(P.C5, t + 0.04, 0.09, 1.0); glass(P.G5, t + 0.04, 0.05, 0.9); break;
      case 'place': glass(P.G5, t, 0.06, 0.5); glass(P.C6, t + 0.07, 0.06, 0.6); break;
    }
  } catch { /* audio blocked: stay silent */ }
}

/** the ambient simmer: quiet filtered noise (about -40 dB) plus a rare soft crackle. Nothing plays under reduced motion. */
function startAmbient(): void {
  if (ambient || reducedMotion() || !getPrefs().sfx) return;
  const c = ensure(); if (!c) return;
  // warm pad: a slow, wide chord (A2 E3 A3 C#4) of detuned sines through a low-pass, breathing very slowly
  const pad = c.createGain(); pad.gain.value = 0.0001; pad.gain.exponentialRampToValueAtTime(0.03, c.currentTime + 6);
  const plp = c.createBiquadFilter(); plp.type = 'lowpass'; plp.frequency.value = 700; plp.connect(pad); pad.connect(master!);
  const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 0.07; lg.gain.value = 0.008; lfo.connect(lg); lg.connect(pad.gain); lfo.start();
  const oscs = [65.41, 98, 130.81, 164.81].flatMap((f) => [-4, 4].map((dt) => { const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f; o.detune.value = dt; const og = c.createGain(); og.gain.value = 0.25; o.connect(og); og.connect(plp); o.start(); return o; }));
  // an occasional soft chime, far away (pentatonic), every 12 to 25 seconds
  let chimeT: ReturnType<typeof setTimeout> | null = null;
  const PENT = [P.C5, P.D5, P.E5, P.G5, P.A5];
  const chime = () => { if (!ambient) return; if (enabled() && !speaking()) { const f = PENT[Math.floor(Math.random() * PENT.length)] ?? 440; glass(f, ctx!.currentTime, 0.015, 1.6); } chimeT = setTimeout(chime, 12000 + Math.random() * 13000); };
  chimeT = setTimeout(chime, 9000);
  ambient = { stop: () => { try { lfo.stop(); oscs.forEach((o) => o.stop()); } catch { /* already stopped */ } pad.disconnect(); if (chimeT) clearTimeout(chimeT); ambient = null; } };
}
function syncAmbient(): void {
  if (!getPrefs().sfx || reducedMotion()) { ambient?.stop(); return; }
  if (!ambient) startAmbient();
  if (ctx) { if (document.hidden || speaking()) void ctx.suspend(); else void ctx.resume(); }
}

/** wiring (UX2 only): sounds start after the first user gesture; clicks are mapped to cues by what was pressed */
export function initSfx(): () => void {
  // the first gesture is what opens the audio door: nothing is created or resumed before it (a hidden tab or a phone
  // that never gets a tap must not spam the console with autoplay warnings)
  const unlock = () => { if (unlocked) return; unlocked = true; ensure(); syncAmbient(); };
  const onClick = (e: Event) => {
    unlock();
    const t = e.target as Element | null; if (!t?.closest) return;
    const b = t.closest('button, a, [role="button"]'); if (!b) return;
    if (b.closest('.plank')) return play('pick');
    if (b.matches('[aria-pressed]')) return play(b.getAttribute('aria-pressed') === 'true' ? 'drop' : 'tap'); // adding an ingredient: the soft marimba tick
    if (b.matches('.swapbtn')) return play('rustle');
    if (b.matches('.go')) return play('start');
    if (b.matches('.imm-next, .imm-prev')) return; // the cooking card plays its own step / finish cue
    play('tap');
  };
  const onVis = () => { if (unlocked) syncAmbient(); };
  const onKey = () => unlock();
  document.addEventListener('pointerdown', unlock, true);
  document.addEventListener('keydown', onKey, true);
  document.addEventListener('click', onClick, true);
  document.addEventListener('visibilitychange', onVis);
  const timer = setInterval(() => { if (unlocked) syncAmbient(); }, 2000); // follows the Settings switch, the voice and reduced motion
  return () => { document.removeEventListener('pointerdown', unlock, true); document.removeEventListener('keydown', onKey, true); document.removeEventListener('click', onClick, true); document.removeEventListener('visibilitychange', onVis); clearInterval(timer); ambient?.stop(); unlocked = false; };
}
