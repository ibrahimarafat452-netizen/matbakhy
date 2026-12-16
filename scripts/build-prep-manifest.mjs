// Every file the app needs offline, in one list, for the first-run preparation screen (main 2026-12-16).
import { readdirSync, writeFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
const walk = (dir, out = []) => { for (const e of readdirSync(dir, { withFileTypes: true })) { const p = join(dir, e.name); if (e.isDirectory()) walk(p, out); else out.push(p); } return out; };
const art = walk('dist/art').map((p) => '/' + relative('dist', p));
const lib = ['/library/index.json', '/library/tags.json', '/library/essential.json', '/library/dishes.bundle.json'].filter((p) => { try { statSync('dist' + p); return true; } catch { return false; } });
const files = [...art, ...lib];
writeFileSync('dist/prep-manifest.json', JSON.stringify(files));
let bytes = 0; for (const f of files) { try { bytes += statSync('dist' + f).size; } catch {} }
console.log('prep manifest:', files.length, 'files,', (bytes / 1048576).toFixed(1) + 'MB');
