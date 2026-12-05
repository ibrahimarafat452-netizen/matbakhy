#!/usr/bin/env node
/** What the economy tag would be at a cost threshold, against the 254 that are tagged today. READ ONLY: it never writes
 *  public/library/tags.json. The threshold is Ibrahim's call (owner 2026-12-05: «سيب تاج اقتصادي زي ما هو لحد ما أرجعلك
 *  بقاعدة السعر الجديدة»), so this prints the change table and waits.
 *  Usage: node scripts/economy-diff.mjs --threshold 30 [--limit 40]
 */
import { readFileSync, readdirSync } from 'node:fs';
import { dishCost } from './dish-cost.mjs';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > -1 ? Number(process.argv[i + 1]) : d; };
const THRESHOLD = arg('threshold', NaN);
const LIMIT = arg('limit', 40);
if (!Number.isFinite(THRESHOLD)) { console.error('usage: node scripts/economy-diff.mjs --threshold <EGP per portion>'); process.exit(2); }

const tags = JSON.parse(readFileSync(new URL('../public/library/tags.json', import.meta.url), 'utf8'));
const tagged = new Set(tags.filter((t) => t.economy).map((t) => t.id));
const cost = new Map();
for (const f of readdirSync(new URL('../public/library/dish/', import.meta.url))) {
  if (!f.endsWith('.json')) continue;
  const c = dishCost(JSON.parse(readFileSync(new URL(`../public/library/dish/${f}`, import.meta.url), 'utf8')));
  if (c.id) cost.set(c.id, c);
}
const next = new Set([...cost].filter(([, c]) => c.perPortion <= THRESHOLD).map(([id]) => id));
const enter = [...next].filter((id) => !tagged.has(id));
const leave = [...tagged].filter((id) => !next.has(id));
const money = (id) => cost.get(id)?.perPortion ?? '—';
console.log(`العتبة ${THRESHOLD} ج/فرد`);
console.log(`هيتوسم: ${next.size} (دلوقتي ${tagged.size}) — داخل ${enter.length} / خارج ${leave.length}`);
console.log(`\nيدخل (${enter.length}) — أول ${LIMIT}:`);
for (const id of enter.sort((a, b) => money(a) - money(b)).slice(0, LIMIT)) console.log(`  ${id} ${cost.get(id).name}: ${money(id)}`);
console.log(`\nيخرج (${leave.length}) — أول ${LIMIT}:`);
for (const id of leave.sort((a, b) => money(b) - money(a)).slice(0, LIMIT)) console.log(`  ${id} ${cost.get(id)?.name ?? ''}: ${money(id)}`);
