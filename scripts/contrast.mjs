// WCAG 2.x contrast check for the real UI palette (src/ui/tailwind.config.js). Fails (exit 1) below AA.
import { readFileSync } from 'node:fs';
const rd = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const cfg = rd('../src/ui/tailwind.config.js');
const css = rd('../src/ui/styles/tokens.css');
const ux2 = rd('../src/ui/components/ux2/ux2.css');
// tailwind token name -> CSS variable (src/ui/tailwind.config.js reads every palette color from src/ui/styles/tokens.css)
const VAR = { olive: 'brand', 'olive-700': 'brand-dark', 'olive-600': 'brand-light', 'olive-500': 'brand-500', 'olive-100': 'brand-100', 'olive-50': 'brand-50',
  herb: 'herb', 'herb-500': 'herb-500', 'herb-600': 'herb-600', 'herb-700': 'herb-700', 'herb-100': 'herb-100',
  tomato: 'tomato', 'tomato-500': 'tomato-500', 'tomato-600': 'tomato-600', 'tomato-700': 'tomato-700', 'tomato-100': 'tomato-100',
  golden: 'gold', 'golden-600': 'gold-600', 'golden-100': 'gold-100', cream: 'cream', 'cream-200': 'cream-200', 'cream-300': 'cream-300',
  line: 'line', surface: 'surface', ink: 'ink', 'ink-soft': 'soft' };
const hex = (rgb) => '#' + rgb.trim().split(/\s+/).map((n) => Number(n).toString(16).padStart(2, '0')).join('');
const vars = (text) => { const o = {}; for (const m of text.matchAll(/--([\w-]+):\s*(\d+ \d+ \d+)\s*;/g)) o[m[1]] = m[2]; return o; };
const base = vars(css.slice(css.indexOf(':root'), css.indexOf('}', css.indexOf(':root'))));
// the UX2 warm palette overrides brand/herb variables (ux2.css :root:has(.ux2paper))
const wm = ux2.match(/:root:has\(\.ux2paper\),:root:has\(\.ux2warm\)\{([^}]*)\}/);
const palettes = { default: base, ux2: { ...base, ...(wm ? vars(wm[1]) : {}) } };
const fixed = {};
for (const m of cfg.matchAll(/^\s*(success|danger|disabled):\s*'(#[0-9a-fA-F]{6})'/gm)) fixed[m[1]] = m[2];
const palette = (v) => { const t = { white: '#FFFFFF', ...fixed }; for (const [k, name] of Object.entries(VAR)) if (v[name]) t[k] = hex(v[name]); return t; };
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
for (const [pname, v] of Object.entries(palettes)) {
  const tok = palette(v);
  console.log(`-- palette: ${pname}`);
  for (const [f, b, min] of pairs) {
    if (!tok[f] || !tok[b]) { console.log(`MISSING token ${f} or ${b}`); bad++; continue; }
    const r = ratio(tok[f], tok[b]); const ok = r >= min; if (!ok) bad++;
    console.log(`${ok ? 'PASS' : 'FAIL'} ${r.toFixed(2).padStart(5)} (min ${min}) ${f} ${tok[f]} on ${b} ${tok[b]}`);
  }
}
console.log(bad ? `${bad} failing` : 'all pairs pass');
process.exit(bad ? 1 : 0);
