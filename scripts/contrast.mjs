// WCAG 2.x contrast check for the real UI palette (src/ui/tailwind.config.js). Fails (exit 1) below AA.
import { readFileSync } from 'node:fs';
const cfg = readFileSync(new URL('../src/ui/tailwind.config.js', import.meta.url), 'utf8');
const tok = {};
for (const m of cfg.matchAll(/^\s*([\w-]+):\s*\{([^{}]*)\},?$/gm)) for (const k of m[2].matchAll(/(DEFAULT|soft|\d+):\s*'(#[0-9a-fA-F]{6})'/g)) tok[k[1] === 'DEFAULT' ? m[1] : `${m[1]}-${k[1]}`] = k[2];
for (const m of cfg.matchAll(/^\s*([\w-]+):\s*'(#[0-9a-fA-F]{6})'/gm)) tok[m[1]] = m[2];
tok.white = '#FFFFFF';
const lum = (h) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
// [foreground token, background token, min ratio]
const pairs = [
  ['ink', 'cream', 4.5], ['ink', 'surface', 4.5], ['ink-soft', 'cream', 4.5], ['ink-soft', 'surface', 4.5],
  ['white', 'olive', 4.5], ['white', 'olive-600', 4.5], ['olive', 'cream', 4.5], ['olive', 'surface', 4.5], ['olive', 'olive-100', 4.5],
  ['herb-700', 'cream', 4.5], ['herb-700', 'herb-100', 4.5], ['tomato-700', 'cream', 4.5], ['tomato-700', 'tomato-100', 4.5],
  ['white', 'tomato-700', 4.5], ['ink', 'golden-100', 4.5], ['ink', 'golden', 4.5],
  ['danger', 'cream', 4.5], ['danger', 'surface', 4.5], ['success', 'cream', 4.5], ['success', 'surface', 4.5],
];

let bad = 0;
for (const [f, b, min] of pairs) {
  if (!tok[f] || !tok[b]) { console.log(`MISSING token ${f} or ${b}`); bad++; continue; }
  const r = ratio(tok[f], tok[b]); const ok = r >= min; if (!ok) bad++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${r.toFixed(2).padStart(5)} (min ${min}) ${f} ${tok[f]} on ${b} ${tok[b]}`);
}
console.log(bad ? `${bad} failing` : 'all pairs pass');
process.exit(bad ? 1 : 0);
