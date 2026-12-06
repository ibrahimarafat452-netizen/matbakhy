#!/usr/bin/env node
/** Cost per portion for a library dish, from scripts/ingredient_prices.json.
 *
 *  Owner 2026-12-05 (Ibrahim, via main): «اقتصادي» is answered by a cost model, not by a hand-written column and never by
 *  rewriting a frying line in a recipe. Three rules carry it:
 *   - a unit is not a weight: «خس 1 piece» is one head (400 g), «فرخة 1 piece» is 1.2 kg, «صدر فرخة» 200 g, a جلاش pack 400 g;
 *   - frying oil is not eaten: a «زيت غزير للقلي 1 لتر» line is billed at the oil the food soaks, 10% of the weight of the
 *     other ingredients, never the whole litre;
 *   - broth is priced as broth, not as the meat it was made from (its own group, 60 EGP/kg).
 *  Usage: node scripts/dish-cost.mjs [dishId...]   (no ids: the five reference dishes + every dish over 60 EGP/portion)
 */
import { readFileSync, readdirSync } from 'node:fs';

const P = JSON.parse(readFileSync(new URL('./ingredient_prices.json', import.meta.url), 'utf8'));
export const PRICES = P;
const UNITS = { ...P.units };
const PIECE = P.piece_weights_g ?? {};
/** oil the food actually takes: 10% of the weight of everything else in the pot (owner: 8-10%) */
export const SOAKED_OIL = 0.10;

const norm = (s) => String(s ?? '')
  .replace(/[\u064B-\u0652\u0640]/g, '')       // تشكيل وتطويل
  .replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
  .replace(/\([^)]*\)/g, ' ').replace(/[^\p{L}\p{N} ]/gu, ' ').replace(/\s+/g, ' ').trim();

/** name -> group, from every spelling and example the price table lists */
const INDEX = new Map();
for (const g of P.groups) {
  // the price file carries only three examples per group, and the library uses 1543 different ingredient names: a group's
  // keywords are what make «فول مدشوش» and «كزبرة خضرة» cost something instead of zero (owner 2026-12-05)
  for (const w of [g.group, ...(Array.isArray(g.examples) ? g.examples : []), ...(Array.isArray(g.spellings) ? g.spellings : []), ...(Array.isArray(g.keywords) ? g.keywords : [])]) {
    const n = norm(w);
    if (n && !INDEX.has(n)) INDEX.set(n, g);
  }
}
/** a listed name that starts a word of the line - a match in the MIDDLE of a word is not a match: «بصلات مفرومين» was
 *  read as جبنة رومي because «رومي» sits inside «مفرومين» (owner 2026-12-05). */
const startsWord = (n, k) => {
  for (let i = n.indexOf(k); i !== -1; i = n.indexOf(k, i + 1)) if (i === 0 || n[i - 1] === ' ') return true;
  return false;
};

export function groupFor(name) {
  const n = norm(name);
  if (INDEX.has(n)) return INDEX.get(n);
  const toks = n.split(' ');
  // water costs nothing: «مية أو شوربة خضار» was priced as broth because «شوربة» is a word of the line and the water group
  // is only reachable by its own name (main 2026-12-06). Any line that carries مية/ماء/مياه is water, whatever else it says.
  if (toks.some((t) => t === 'ميه' || t === 'ماء' || t === 'مياه')) {
    const water = P.groups.find((g) => g.group === 'ماء');
    return water ?? { group: 'ماء', egp_per_kg: 0 };
  }
  // broth is priced as broth, not as the meat it was made from: «مرقة فراخ» is not chicken and «مكعب مرق لحمة» is not beef.
  // The table has its own مرق/شوربة group, but the longest-substring match handed these lines to لحمة/فراخ (owner 2026-12-05)
  if (toks.some((t) => t === 'مرق' || t === 'مرقه' || t === 'شوربه') || (toks.includes('مرق') && toks.some((t) => t === 'مكعب' || t === 'مكعبات'))) {
    const broth = P.groups.find((g) => g.group === 'مرق/شوربة');
    if (broth) return broth;
  }
  // a whole word of the line that IS a listed name («خل للدقة» -> خل, «رز منقوع ومصفى» -> رز): two-letter words count only here,
  // as a word of their own, so «خلطة» can never be read as «خل»
  const words = new Set(toks);
  // «كبار» is a size, not an ingredient: the olive group lists it, so «بيض كبار» was read as olives (main 2026-12-06).
  // Size words never decide a match on their own; a phrase that carries one still matches normally.
  const SIZE = new Set(['كبار', 'كبير', 'كبيره', 'صغير', 'صغيره', 'وسط', 'كبيره الحجم']);
  let word = null;
  for (const [k, g] of INDEX) if (!k.includes(' ') && words.has(k) && !SIZE.has(k) && (!word || k.length > word.k.length)) word = { k, g };
  // otherwise the longest listed spelling that starts a word of the line («لحمة مفرومة ناعم» -> «لحمة مفرومة»)
  let best = word;
  for (const [k, g] of INDEX) if (k.length >= 3 && !SIZE.has(k) && (!best || k.length > best.k.length) && startsWord(n, k)) best = { k, g };
  return best?.g;
}

/** grams for one ingredient line, with the piece weights and the units the library actually uses */
/** A line with no quantity («رشة زعتر», «فنجان صغير شعرية», «ملح حسب الرغبة») is priced at a declared default weight, never at
 *  zero: a pinch 1 g, a small cup 60 g, otherwise the group's default (spices 2 g, herbs 30 g) or 50 g. */
export function defaultGrams(ing, group) {
  const n = norm(ing.name);
  if (/رشه|رشة/.test(n)) return 1;
  if (/فنجان/.test(n)) return 60;
  if (/كوب/.test(n)) return 200;
  if (/ملعقه/.test(n)) return 15;
  if (/عبوه|علبه|كانز/.test(n)) return 400;
  const g = group?.group ? (P.default_g ?? {})[group.group] : undefined;
  return typeof g === 'number' ? g : 50;
}

export function gramsOf(ing) {
  const q = Number(ing.quantity ?? 0);
  if (!Number.isFinite(q) || q <= 0) return defaultGrams(ing, groupFor(ing.name));
  const unit = String(ing.unit ?? '');
  if (unit === 'piece' || unit === '') {
    const n = norm(ing.name);
    let best = null;
    for (const [k, w] of Object.entries(PIECE)) if (n.includes(norm(k)) && (!best || norm(k).length > norm(best).length)) best = k;
    return q * (best ? PIECE[best] : (UNITS.piece ?? 100));
  }
  return q * (UNITS[unit] ?? 0);
}

/** One dish file (the shape public/library/dish/<id>.json holds) -> cost in EGP for the whole pot and per portion. */
export function dishCost(dish, groups = P.groups) {
  const r = dish.recipe ?? dish;
  const lines = (r.ingredients ?? []).map((ing) => ({ ing, g: gramsOf(ing), group: groupFor(ing.name) }));
  const others = lines.filter((l) => l.group?.group !== 'زيت').reduce((s, l) => s + l.g, 0);
  let total = 0;
  const detail = [];
  for (const l of lines) {
    const price = (l.group?.egp_per_kg ?? 0) / 1000;
    // frying oil: only what the food soaks (10% of everything else), never the litre in the recipe
    const billable = l.group?.group === 'زيت' ? Math.min(l.g, others * SOAKED_OIL) : l.g;
    const cost = billable * price;
    total += cost;
    detail.push({ name: l.ing.name, qty: l.ing.quantity, unit: l.ing.unit, grams: Math.round(l.g), billed: Math.round(billable), group: l.group?.group ?? '—', egp: Math.round(cost * 100) / 100 });
  }
  const servings = Number(r.servings ?? 2) || 2;
  // never silent: every line with no price group is reported, so a missing keyword shows up instead of reading as free
  const unpriced = lines.filter((l) => !l.group).map((l) => l.ing.name);
  return { name: r.name, id: r.id ?? dish.id, servings, total: Math.round(total * 100) / 100, perPortion: Math.round((total / servings) * 100) / 100, detail, unpriced };
}

const load = (id) => JSON.parse(readFileSync(new URL(`../public/library/dish/${id}.json`, import.meta.url), 'utf8'));

if (import.meta.url === `file://${process.argv[1]}`) {
  const ids = process.argv.slice(2);
  if (ids.length) {
    for (const id of ids) { const c = dishCost(load(id)); console.log(`${c.id} ${c.name}: ${c.perPortion} ج/فرد (${c.total} ج / ${c.servings} أفراد)`); }
  } else {
    const REF = ['eg-064', 'eg-003', 'eg-002', 'eg-102', 'eg-018'];
    console.log('== الأطباق المرجعية');
    for (const id of REF) { const c = dishCost(load(id)); console.log(`${c.id} ${c.name}: ${c.perPortion} ج/فرد`); }
    console.log('== كل طبق فوق 60 ج/فرد');
    for (const f of readdirSync(new URL('../public/library/dish/', import.meta.url))) {
      if (!f.endsWith('.json')) continue;
      const c = dishCost(JSON.parse(readFileSync(new URL(`../public/library/dish/${f}`, import.meta.url), 'utf8')));
      if (c.perPortion > 60) console.log(`${c.id} ${c.name}: ${c.perPortion} ج/فرد`);
    }
  }
}
