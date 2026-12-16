// One file the phone can store once: every library dish record keyed by id. Built from public/library/dish/*.json at
// build time so the app never needs 637 separate requests (main 2026-12-16, Ibrahim via main: the library belongs in
// the app, not behind one request per dish).
import { readdirSync, readFileSync, writeFileSync, mkdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const SRC = 'public/library/dish';
const OUT = 'dist/library/dishes.bundle.json';
const files = readdirSync(SRC).filter((f) => f.endsWith('.json'));
const dishes = {};
for (const f of files) {
  const id = f.replace(/\.json$/, '');
  dishes[id] = JSON.parse(readFileSync(join(SRC, f), 'utf8'));
}
mkdirSync('dist/library', { recursive: true });
writeFileSync(OUT, JSON.stringify(dishes));
const size = statSync(OUT).size;
console.log(`library bundle: ${files.length} dishes, ${(size / 1048576).toFixed(2)} MB -> ${OUT}`);
