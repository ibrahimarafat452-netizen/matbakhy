#!/usr/bin/env node
/** «اقتصادي» by INGREDIENT TYPE, not by price (owner 2026-12-05, Ibrahim: «مش نمشي بالتسعير، كده هتحتاج تغيّر التسعير كل
 *  فترة»). READ ONLY: measures, never writes tags.json.
 *
 *  The owner's definition: no meat, no fish, no nuts, no cheese, no cream; few ingredients; no oven and no deep frying.
 *  Three of those are judgement calls, so this prints the whole grid instead of picking one:
 *    - poultry: «لحوم» = red meat only, or chicken/duck/pigeon too
 *    - «few ingredients»: how many core ingredients count as few
 *    - oven: any mention of the oven, or only when the oven is the cooking method
 *  Usage: node scripts/economy-by-type.mjs [--poultry] [--max-core 8]
 */
import { readFileSync, readdirSync } from 'node:fs';
import { groupFor } from './dish-cost.mjs';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > -1 ? process.argv[i + 1] : d; };
const RED_MEAT = new Set(['لحمة بقري', 'لحمة مفرومة', 'لحمة ضاني', 'لحمة بتلو/جملي', 'كبدة', 'سجق', 'بسطرمة', 'كوارع/ممبار']);
const POULTRY = new Set(['فراخ', 'بط/حمام/رومي']);
const FISH = new Set(['سمك', 'جمبري/سي فود']);
const NUTS = new Set(['مكسرات']);
const CHEESE = new Set(['جبنه رومي', 'جبنه موزاريلا/شيدر', 'جبنه بيضاء/قريش']);
const CREAM = new Set(['قشطه/كريمه']);
const OVEN = /فرن|صينيه في الفرن|شوايه|جرل/;
const DEEPFRY = /قلي غزير|زيت غزير|للتحمير|تحمير|مقلي|نقلي|غزير/;

const tags = JSON.parse(readFileSync(new URL('../public/library/tags.json', import.meta.url), 'utf8'));
const tagged = new Set(tags.filter((t) => t.economy).map((t) => t.id));

export function classify(dish, opts) {
  const r = dish.recipe ?? dish;
  const lines = (r.ingredients ?? []).map((i) => ({ name: i.name, core: i.core === true, group: groupFor(i.name)?.group ?? null }));
  const steps = (r.steps ?? []).map((s) => s.instruction ?? '').join(' ');
  const groups = new Set(lines.map((l) => l.group));
  const banned = new Set([...RED_MEAT, ...FISH, ...NUTS, ...CHEESE, ...CREAM, ...(opts.poultry ? POULTRY : [])]);
  const hitBanned = [...groups].filter((g) => banned.has(g));
  const core = lines.filter((l) => l.core && l.group !== 'توابل' && l.group !== 'ماء').length;
  // «مكوناته قليلة» is measured on every line the cook has to buy, not on `core` (no dish in the library has more than 7
  // core items, so a core cap barely moves the count)
  const lines_n = lines.filter((l) => l.group !== 'توابل' && l.group !== 'ماء' && l.group !== 'غير غذائي').length;
  return { banned: hitBanned, core, lines: lines_n, oven: OVEN.test(steps), deepfry: DEEPFRY.test(steps), groups: [...groups] };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const dishes = [];
  for (const f of readdirSync(new URL('../public/library/dish/', import.meta.url))) {
    if (!f.endsWith('.json')) continue;
    const d = JSON.parse(readFileSync(new URL(`../public/library/dish/${f}`, import.meta.url), 'utf8'));
    dishes.push(d);
  }
  console.log(`المكتبة ${dishes.length} طبق، الموسوم اقتصادي دلوقتي ${tagged.size}`);
  for (const poultry of [false, true]) {
    for (const maxCore of [6, 8, 10, 12]) {
      for (const allowOven of [false, true]) {
        const pass = dishes.filter((d) => {
          const c = classify(d, { poultry });
          return !c.banned.length && c.lines <= maxCore && !c.deepfry && (allowOven || !c.oven);
        });
        const ids = new Set(pass.map((d) => d.recipe?.id ?? d.id));
        const enter = [...ids].filter((id) => !tagged.has(id)).length;
        const leave = [...tagged].filter((id) => !ids.has(id)).length;
        console.log(`فراخ=${poultry ? 'لحوم' : 'مش لحوم'} سطور≤${maxCore} فرن=${allowOven ? 'مسموح' : 'ممنوع'} => ${ids.size} طبق (داخل ${enter} / خارج ${leave})`);
      }
    }
  }
}
