// Generates the PWA icons from public/illustrations/generic.svg (no wordmark: the app name is not final).
// Plain icons: full-bleed illustration on the brand background. Maskable: same with safe-zone padding.
// Run: node scripts/build-icons.mjs  (uses the Playwright chromium already in devDependencies)
import { chromium } from '@playwright/test';
import { readFileSync } from 'node:fs';

const svg = readFileSync(new URL('../public/illustrations/generic.svg', import.meta.url), 'utf8');
const BG = '#f8f5ec';

const page_ = async (size, padPct) => {
  const pad = Math.round((size * padPct) / 100);
  return `<!doctype html><html><body style="margin:0;width:${size}px;height:${size}px;background:${BG};display:grid;place-items:center">
  <div style="width:${size - 2 * pad}px;height:${size - 2 * pad}px">${svg.replace('<svg ', '<svg width="100%" height="100%" ')}</div>
  </body></html>`;
};

const browser = await chromium.launch({ channel: 'chrome', args: ['--no-sandbox'] });
const page = await browser.newPage();
for (const [name, size, pad] of [
  ['icon-192', 192, 0],
  ['icon-512', 512, 0],
  ['icon-maskable-192', 192, 20],
  ['icon-maskable-512', 512, 20],
]) {
  await page.setContent(await page_(size, pad));
  const el = await page.$('body');
  await el.screenshot({ path: `public/icons/${name}.png`, omitBackground: false });
  console.log('wrote', name, size);
}
await browser.close();
process.exit(0);
