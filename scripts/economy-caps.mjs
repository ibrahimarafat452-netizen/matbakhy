#!/usr/bin/env node
/** «اقتصادي» by a per-portion ceiling on the expensive families (owner 2026-12-05, Ibrahim: «اللحوم والأسماك والمكسرات لو
 *  بكميات قليلة في الأكلة يبقى عادي، كل فرد له عدد معين»). READ ONLY - measures, never writes tags.json.
 *
 *  Ceilings per portion (owner's final numbers): meat/poultry/fish 100 g, nuts 15 g, expensive cheese 30 g, cream/قشطة 15 g.
 *  Cheap Egyptian cheeses (قريش، لبنة، بيضاء، بلدي) and سمنة/زبدة are outside the ceilings.
 *  Grams come from the same piece/unit weights the cost model uses, and every quantity is divided by the dish's servings.
 *  Usage: node scripts/economy-caps.mjs
 */
import { readFileSync, readdirSync } from 'node:fs';
import { gramsOf } from './dish-cost.mjs';
import { groupFor } from './dish-cost.mjs';

const MEAT = new Set(['لحمة بقري', 'لحمة مفرومة', 'لحمة ضاني', 'لحمة بتلو/جملي', 'كبدة', 'سجق', 'بسطرمة', 'كوارع/ممبار']);
const POULTRY = new Set(['فراخ', 'بط/حمام/رومي']);
const FISH = new Set(['سمك', 'جمبري/سي فود']);
const NUTS = new Set(['مكسرات']);
// Owner 2026-12-05 (Ibrahim, via main): the cheese ceiling covers the EXPENSIVE cheeses only - رومي، شيدر، موتزاريلا،
// بارميزان، جبنة كريمي وأي حاجة مستوردة. القريش واللبنة والجبنة البيضاء والبلدي مش داخلة في السقف خالص.
const CHEESE = new Set(['جبنه رومي', 'جبنه موزاريلا/شيدر']);
const CHEAP_CHEESE = /قريش|لبنه|لبنة|جبنه بيضا|جبنة بيضاء|بلدي|فيتا|دومتي|براميلي|حلوم/;
const CHEAP_CHEESE_GROUP = 'جبنه بيضاء/قريش';
const CREAM = /كريم|قشط|كريمه|قشطه/;
// and the fat ceiling covers cream/قشطة only: سمنة and زبدة in Egyptian sweets (كعك، كنافة، فطير، بسكويت) are out of it
const FAT_GROUPS = new Set(['قشطه/كريمه']);

/** grams per portion of each capped family, and the dish's servings (null when the file has none) */
export function perPortion(dish) {
  const r = dish.recipe ?? dish;
  const servings = Number(r.servings ?? 0) || null;
  const sum = { meat: 0, poultry: 0, fish: 0, nuts: 0, cheese: 0, fat: 0 };
  for (const i of r.ingredients ?? []) {
    const g = gramsOf(i); if (!g) continue;
    const f = groupFor(i.name)?.group;
    if (!f) continue;
    if (MEAT.has(f)) sum.meat += g; else if (POULTRY.has(f)) sum.poultry += g; else if (FISH.has(f)) sum.fish += g;
    else if (NUTS.has(f)) sum.nuts += g;
    else if (CHEESE.has(f)) sum.cheese += g;
    else if (f === CHEAP_CHEESE_GROUP && !CHEAP_CHEESE.test(i.name) && CHEAP_CHEESE.test(i.name) === false && /كريم/.test(i.name)) sum.cheese += g; // جبنة كريمي = مستوردة
    else if (FAT_GROUPS.has(f) && CREAM.test(i.name)) sum.fat += g;
  }
  const d = (x) => (servings ? x / servings : x); // no servings: the file's own amounts are read as one portion and flagged
  return { servings, meat: d(sum.meat), poultry: d(sum.poultry), fish: d(sum.fish), nuts: d(sum.nuts), cheese: d(sum.cheese), fat: d(sum.fat) };
}

export function passes(p, meatCap) {
  return p.meat <= meatCap && p.poultry <= meatCap && p.fish <= meatCap && p.nuts <= 15 && p.cheese <= 30 && p.fat <= 15;
}

const tags = JSON.parse(readFileSync(new URL('../public/library/tags.json', import.meta.url), 'utf8'));
const tagged = new Set(tags.filter((t) => t.economy).map((t) => t.id));
const dishes = [];
for (const f of readdirSync(new URL('../public/library/dish/', import.meta.url))) {
  if (!f.endsWith('.json')) continue;
  const d = JSON.parse(readFileSync(new URL(`../public/library/dish/${f}`, import.meta.url), 'utf8'));
  const r = d.recipe ?? d;
  dishes.push({ id: r.id ?? d.id, name: r.name, p: perPortion(d) });
}
const noServings = dishes.filter((d) => !d.p.servings);

if (import.meta.url === `file://${process.argv[1]}`) {
  console.log(`المكتبة ${dishes.length}، الموسوم دلوقتي ${tagged.size}، أطباق من غير عدد حصص ${noServings.length}`);
  if (noServings.length) console.log('  من غير حصص:', noServings.map((d) => d.id + ' ' + d.name).join(' | '));
  for (const cap of [100]) {
    const ok = new Set(dishes.filter((d) => passes(d.p, cap)).map((d) => d.id));
    const enter = [...ok].filter((id) => !tagged.has(id));
    const leave = [...tagged].filter((id) => !ok.has(id));
    console.log(`\n== سقف ${cap} جم للحوم/الدواجن/الأسماك: ${ok.size} طبق (داخل ${enter.length} / خارج ${leave.length})`);
    const over = dishes.filter((d) => !ok.has(d.id) && tagged.has(d.id))
      .sort((a, b) => Math.max(b.p.meat, b.p.poultry, b.p.fish, b.p.nuts * 5, b.p.cheese * 2.5, b.p.fat * 5) - Math.max(a.p.meat, a.p.poultry, a.p.fish, a.p.nuts * 5, a.p.cheese * 2.5, a.p.fat * 5));
    console.log('   أكبر 15 خارجين:');
    for (const d of over.slice(0, 15)) console.log(`     ${d.id} ${d.name}: لحوم ${d.p.meat.toFixed(0)} / دواجن ${d.p.poultry.toFixed(0)} / سمك ${d.p.fish.toFixed(0)} / مكسرات ${d.p.nuts.toFixed(0)} / جبنة ${d.p.cheese.toFixed(0)} / دهن ${d.p.fat.toFixed(0)} جم/فرد`);
  }
}
