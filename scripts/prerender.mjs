// Injects the prerendered app shell into dist/index.html (hydration target).
// Runs between `vite build` and `node scripts/build-sw.mjs` so the precache hashes final HTML.
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

execFileSync('npx', ['vite', 'build', '--ssr', 'src/app/ssr.tsx', '--outDir', 'dist-ssr', '--logLevel', 'error'], { stdio: 'inherit' });
const { render } = await import('../dist-ssr/ssr.js');
const html = render('/');
// A render that fell back to client rendering (or dumped an error) would be baked into the HTML and
// shipped, leaking build paths and shipping a broken shell. Fail the build instead.
const POISON = ['data-stck', 'Switched to client rendering', 'Minified React error'];
const hit = POISON.find((s) => html.includes(s));
if (hit) { console.error(`prerender failed: output contains "${hit}"\n---\n${html.slice(0, 800)}`); process.exit(1); }
const path = 'dist/index.html';
const page = readFileSync(path, 'utf8');
const marker = '<div id="root"></div>';
if (!page.includes(marker)) throw new Error('root marker not found in dist/index.html');
writeFileSync(path, page.replace(marker, `<div id="root">${html}</div>`));
console.log(`prerendered ${html.length} chars into dist/index.html`);
