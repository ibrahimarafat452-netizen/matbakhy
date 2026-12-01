// WCAG 2.x contrast check for every text/background token pair. Fails (exit 1) below AA.
import { readFileSync } from 'node:fs';
const css = readFileSync(new URL('../src/styles/tokens.css', import.meta.url), 'utf8');
const tok = Object.fromEntries([...css.matchAll(/--color-([\w-]+):\s*(#[0-9a-fA-F]{6})/g)].map((m) => [m[1], m[2]]));
const lum = (h) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
// [foreground token, background token, min ratio, note]
const pairs = [
  ['text', 'bg', 4.5], ['text', 'surface', 4.5], ['text-soft', 'bg', 4.5], ['text-soft', 'surface', 4.5],
  ['on-primary', 'primary', 4.5], ['on-primary', 'primary-hover', 4.5], ['on-primary', 'primary-pressed', 4.5],
  ['primary', 'bg', 4.5], ['primary', 'surface', 4.5], ['herb-ink', 'herb-tint', 4.5], ['herb-ink', 'bg', 4.5],
  ['tomato-ink', 'bg', 4.5], ['tomato-ink', 'surface', 4.5], ['tomato-ink', 'tomato-tint', 4.5],
  ['on-tomato', 'tomato', 4.5], ['golden-ink', 'golden-tint', 4.5], ['error', 'bg', 4.5], ['error', 'error-tint', 4.5],
  ['success', 'bg', 4.5], ['success', 'success-tint', 4.5], ['disabled-ink', 'disabled', 3.0],
  ['border-strong', 'bg', 3.0], ['focus', 'bg', 3.0], ['focus', 'surface', 3.0], ['primary', 'bg', 3.0],
];
let bad = 0;
for (const [f, b, min] of pairs) {
  if (!tok[f] || !tok[b]) { console.log(`MISSING token ${f} or ${b}`); bad++; continue; }
  const r = ratio(tok[f], tok[b]); const ok = r >= min; if (!ok) bad++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${r.toFixed(2).padStart(5)} (min ${min}) ${f} ${tok[f]} on ${b} ${tok[b]}`);
}
console.log(bad ? `${bad} failing` : 'all pairs pass');
process.exit(bad ? 1 : 0);
