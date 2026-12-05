#!/usr/bin/env node
/** «اقتصادي» by the real cost of one portion (Ibrahim, via main 2026-12-05).
 *
 *  A dish is cheap when no single ingredient costs 10 EGP or more for one person, nuts are never allowed at any amount,
 *  and the four proteins (chicken, red meat, fish, shrimp - and salmon and بسطرمة with them) stay inside 50 g a portion.
 *  Olive oil, ghee and honey are NOT excluded by name: their price per person is what decides, so a spoon of ghee in a
 *  tray of batates keeps the dish cheap and a cup of it does not.
 *
 *  Usage: node scripts/economy-rule.mjs [--write]   (no flag: print the counts only)
 */
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { dishCost } from './dish-cost.mjs';

export const LINE_EGP = 10;      // any single ingredient at or above this per portion and the dish is not cheap
export const PROTEIN_CAP_G = 50; // grams per portion for the four proteins
const PROTEINS = new Set(['لحمه بقري', 'لحمه ضاني', 'لحمه مفرومه', 'لحمه بتلو/جملي', 'كبده', 'فراخ', 'دجاج', 'سمك', 'جمبري/سي فود', 'سلمون', 'بسطرمه']);
const NUTS = new Set(['مكسرات']);
const norm = (s) => String(s ?? '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');

/** the reason a dish is not cheap, or null when it is */
export function whyNotCheap(dish) {
  const r = dishCost(dish);
  const serv = r.servings || 1;
  for (const l of r.detail ?? []) {
    const g = norm(l.group);
    const grams = l.grams ?? 0;
    if (NUTS.has(g) && grams > 0) return `مكسرات ${Math.round(grams)}جم`;
    if (PROTEINS.has(g) && grams > PROTEIN_CAP_G) return `${l.group} ${Math.round(grams)}جم`;
    if ((l.egp ?? 0) / serv >= LINE_EGP) return `${l.group} ${((l.egp ?? 0) / serv).toFixed(1)}ج للفرد`;
  }
  return null;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const dir = 'public/library/dish';
  const dishes = readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')));
  const why = new Map(dishes.map((d) => [d.id, whyNotCheap(d)]));
  const tagsPath = 'public/library/tags.json';
  const tags = JSON.parse(readFileSync(tagsPath, 'utf8'));
  let was = 0; let now = 0; let added = 0; let removed = 0;
  const out = tags.map((t) => {
    if (t.economy) was += 1;
    const cheap = !why.get(t.id);
    if (cheap) now += 1;
    if (cheap && !t.economy) added += 1;
    if (!cheap && t.economy) removed += 1;
    return { ...t, economy: cheap };
  });
  console.log(`economy ${was} -> ${now} | added ${added} | removed ${removed}`);
  if (process.argv.includes('--write')) { writeFileSync(tagsPath, JSON.stringify(out)); console.log('written'); }
}
