#!/usr/bin/env node
/** «اقتصادي» by ingredient tiers, no prices (owner rule 2026-12-05, via main). DRAFT: not wired to tags.json.
 *
 *  Tiers (scripts/ingredient-tiers.json): P expensive protein, F fish, X expensive but not essential, E excluded (butter, ghee), O open.
 *  A dish is NOT economy when it holds any X line (nuts, cream, roomy cheese ...), or when its P protein is over 100 g a person
 *  (fish over 120 g). E and O never matter. A line's weight comes from dish-cost.mjs gramsOf (same piece/unit weights as the cost model).
 *
 *  Usage: node scripts/economy-tiers.mjs [--write]   (no flag: counts only; --write rewrites the economy flag in tags.json)
 */
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { gramsOf } from './dish-cost.mjs';

export const PROTEIN_CAP_G = 100;
export const FISH_CAP_G = 120;
const TIERS = JSON.parse(readFileSync(new URL('./ingredient-tiers.json', import.meta.url), 'utf8')).tiers;
/** optional in the recipe: the flag, or the cook wrote «اختياري» in the line (lt-011 «قشطة ... (اختياري)» carries optional:false in its file) */
export const isOptional = (ing) => !!ing.optional || /اختياري|اختيارى/.test(String(ing.name ?? ''));
export const tierOf = (name) => TIERS[name] ?? 'O';

/** the reason a dish is not economy, or null when it is. `tiers` is injectable for the test. */
export function whyNotEconomy(dish, tiers = TIERS) {
  const r = dish.recipe ?? dish;
  const serv = Number(r.servings ?? 2) || 2;
  let protein = 0; let fish = 0;
  for (const ing of r.ingredients ?? []) {
    const t = tiers[ing.name] ?? 'O';
    if (t === 'X' && !isOptional(ing)) return `${ing.name} (غالي مش أساسي)`;
    if (t === 'P') protein += gramsOf(ing) / serv;
    if (t === 'F') fish += gramsOf(ing) / serv;
  }
  if (protein > PROTEIN_CAP_G) return `بروتين غالي ${Math.round(protein)}جم للفرد`;
  if (fish > FISH_CAP_G) return `سمك ${Math.round(fish)}جم للفرد`;
  return null;
}

/** fridge filter helper: with «اقتصادي» on, a dish needing an expensive (X) ingredient the user does not have drops out. Optional lines never count. */
export function needsMissingExpensive(dish, have, tiers = TIERS) {
  const r = dish.recipe ?? dish;
  return (r.ingredients ?? []).some((ing) => (tiers[ing.name] ?? 'O') === 'X' && !isOptional(ing) && !have(ing.name));
}

/** grams of expensive protein (P + fish) per person and the dish's total minutes: the fridge order's tiebreakers, written to tags.json with --write */
export function proteinPerPerson(dish) {
  const r = dish.recipe ?? dish;
  const serv = Number(r.servings ?? 2) || 2;
  let g = 0;
  for (const ing of r.ingredients ?? []) { const t = TIERS[ing.name] ?? 'O'; if (t === 'P' || t === 'F') g += gramsOf(ing) / serv; }
  return Math.round(g);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const dir = 'public/library/dish';
  const dishes = readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')));
  const why = new Map(dishes.map((d) => [d.id, whyNotEconomy(d)]));
  const tagsPath = 'public/library/tags.json';
  const tags = JSON.parse(readFileSync(tagsPath, 'utf8'));
  let was = 0; let now = 0; let added = 0; let removed = 0;
  const byId = new Map(dishes.map((d) => [d.id, d]));
  const out = tags.map((t) => {
    if (t.economy) was += 1;
    const ok = !why.get(t.id);
    if (ok) now += 1;
    if (ok && !t.economy) added += 1;
    if (!ok && t.economy) removed += 1;
    const d = byId.get(t.id); const mins = d?.recipe?.totalTimeMinutes;
    return { ...t, economy: ok, pg: proteinPerPerson(d), ...(typeof mins === 'number' ? { min: mins } : {}) };
  });
  console.log(`economy ${was} -> ${now} | added ${added} | removed ${removed}`);
  if (process.argv.includes('--write')) { writeFileSync(tagsPath, JSON.stringify(out)); console.log('written'); }
}
