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

// main 2026-12-05: an unknown address must land on the app's own 404 (the mascot card), not on a bare static
// page, while Cloudflare Pages keeps answering a genuinely missing path with 404. Pages serves dist/404.html for
// exactly that, so the file is the same shell with the not-found screen already rendered into it: the browser gets
// the real screen at 404, and React hydrates the same component. No SPA fallback, so no unknown path is ever
// answered with 200 and a year-long immutable cache.
const nf = render('/not-found');
const nfHit = POISON.find((x) => nf.includes(x));
if (nfHit) { console.error(`prerender failed: 404 output contains "${nfHit}"\n---\n${nf.slice(0, 800)}`); process.exit(1); }
const nfPage = page
  .replace(marker, `<div id="root">${nf}</div>`)
  .replace(/<title>[^<]*<\/title>/, '<title>الصفحة مش موجودة · مطبخ سندس</title>')
  .replace('</head>', '  <meta name="robots" content="noindex" />\n  </head>');
writeFileSync('dist/404.html', nfPage);
console.log(`prerendered ${nf.length} chars into dist/404.html`);
