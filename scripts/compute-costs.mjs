/** Portion cost for every library dish, from scripts/dish-cost.mjs, written where the tag generator can read it.
 *
 *  library-tags.py decides اقتصادية and it is Python; the cost engine is JavaScript. Rather than a second cost
 *  implementation in Python (the drift that produced the whole two-table mess), the cost is computed once here and
 *  read from scripts/dish-costs.json. A dish missing from the file fails closed in the generator, never reads as free.
 *
 *  defaultShare: the part of a portion's cost that comes from a line with no real quantity - priced at a declared
 *  default weight. A dish above max_default_share in scripts/economy-rule.json does not get the tag.
 *
 *  Usage: node scripts/compute-costs.mjs
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dishCost } from './dish-cost.mjs';

const KNOWN_UNITS = new Set(['piece', 'g', 'kg', 'ml', 'l', 'cup', 'tbsp', 'tsp']);
const out = {};
for (const f of readdirSync(new URL('../public/library/dish/', import.meta.url))) {
  if (!f.endsWith('.json')) continue;
  const d = JSON.parse(readFileSync(new URL('../public/library/dish/' + f, import.meta.url), 'utf8'));
  const c = dishCost(d);
  let defCost = 0;
  for (const line of c.detail) {
    const q = Number(line.qty ?? 0);
    const unit = String(line.unit ?? '');
    if (!(q > 0) || (unit && !KNOWN_UNITS.has(unit))) defCost += line.egp;
  }
  out[c.id] = {
    per: c.perPortion,
    total: c.total,
    defaultShare: c.total ? Math.round((defCost / c.total) * 1000) / 1000 : 1,
    unpriced: c.unpriced.length,
  };
}
writeFileSync(new URL('./dish-costs.json', import.meta.url), JSON.stringify(out, null, 0) + '\n');
console.log('priced %d dishes -> scripts/dish-costs.json', Object.keys(out).length);
