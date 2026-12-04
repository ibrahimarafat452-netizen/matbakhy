// Merge the writer agents' dish-tip files into the reviewed library.
// Gates: known id, dish has no tip yet, 30..170 chars, halal deny list (pork/alcohol/latin), no generic filler,
// no duplicate and no near-duplicate tip anywhere in the library.
// Run: node scripts/merge-dish-tips.mjs [--write] <file.json> [file2.json ...]
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';

const DIR = 'public/library/dish';
const INDEX = JSON.parse(readFileSync('public/library/index.json', 'utf8'));
const byId = new Map(INDEX.map((e) => [e.id, e]));

// same deny terms as functions/_lib/enrich.ts
const bounded = (src) => new RegExp(`(?:^|[^\\p{L}])(?:${src})(?:[^\\p{L}]|$)`, 'u');
const HARAM_PORK = bounded('خنزير|خنزيره|خنزيرة|جامبون|جهامبون|تشوريزو|جوريزو|لحم\\s*مقدد|لحم\\s*خنزير|مقده|مقددة|ببروني|بيبروني|بانسيتا|بروشوتو|لارد|شحم\\s*خنزير|سلامي|بيكون|جيلاتين|جلاتين|جيلاتينه');
const HARAM_ALCOHOL = bounded('نبيذ|نبيز|خمر|خمور|بيره|بيرة|ويسكي|ويسكى|فودكا|كحول|كحوليات|كحوليه|كحولية|مسكر|مسكرات|مسكره|رم|روم|ميرين|ساكي|براندي|كونياك|شمبانيا|ليكيور|سيدر|تيكيلا|جين');
const HARAM_LATIN = /\b(pork|pigs?|bacon|ham|hams|jamon|jambon|lard|lardons?|pancetta|prosciutto|guanciale|salami|pepperoni|chorizo|gelatin|gelatine|jello|wine|beer|ales?|lager|pilsner|stout|cider|alcohol|vodka|whiskey|whisky|rum|brandy|cognac|champagne|sherry|marsala|vermouth|liqueur|sake|mirin|nabeez|tequila|schnapps|mead|ouzo|grappa|prosecco|sangria|soju|baijiu)\b/i;
// a tip that would fit every dish is exactly what the owner complained about
const GENERIC = [/لازم\s*تستوي\s*تمام/, /اتأكد\s*من\s*الملح/, /قلّب\s*كويس/, /حط\s*الملح\s*والفلفل/, /استمتع/, /بالهنا\s*والشفا/];

const norm = (s) => s.replace(/[\u064B-\u065F\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[ؤئ]/g, 'ي').replace(/[.,،؛:!؟"'«»]/g, ' ').replace(/\s+/g, ' ').trim();
const tokens = (s) => new Set(norm(s).split(' ').filter((w) => w.length > 1));
const jaccard = (a, b) => { const A = tokens(a), B = tokens(b); let i = 0; for (const x of A) if (B.has(x)) i++; return i / (A.size + B.size - i); };

const write = process.argv.includes('--write');
const files = process.argv.slice(2).filter((a) => a.endsWith('.json'));

// existing tips are part of the uniqueness space
const dishes = new Map();
for (const f of readdirSync(DIR).filter((x) => x.endsWith('.json'))) {
  const d = JSON.parse(readFileSync(`${DIR}/${f}`, 'utf8'));
  dishes.set(d.id, d);
}
const existing = [];
for (const d of dishes.values()) for (const t of d.recipe?.tips ?? []) existing.push({ id: d.id, tip: t });

const accepted = []; const rejected = []; const seenIds = new Set();
for (const file of files) {
  const payload = JSON.parse(readFileSync(file, 'utf8'));
  const list = Array.isArray(payload) ? payload : payload.tips;
  for (const row of list ?? []) {
    const id = String(row?.id ?? ''); const tip = String(row?.tip ?? '').trim();
    const fail = (why) => rejected.push({ file: file.split('/').pop(), id, why, tip: tip.slice(0, 60) });
    if (!byId.has(id)) { fail('unknown id'); continue; }
    if (seenIds.has(id)) { fail('duplicate id in the batch'); continue; }
    const d = dishes.get(id);
    if ((d.recipe?.tips ?? []).length) { fail('dish already has a tip'); continue; }
    if (tip.length < 30 || tip.length > 170) { fail(`length ${tip.length}`); continue; }
    if (HARAM_PORK.test(tip) || HARAM_ALCOHOL.test(tip) || HARAM_LATIN.test(tip)) { fail('haram term'); continue; }
    if (GENERIC.some((re) => re.test(tip))) { fail('generic filler'); continue; }
    const dup = [...existing, ...accepted].find((x) => norm(x.tip) === norm(tip));
    if (dup) { fail(`duplicate of ${dup.id}`); continue; }
    const near = [...existing, ...accepted].find((x) => jaccard(x.tip, tip) > 0.7);
    if (near) { fail(`near-duplicate of ${near.id} (${jaccard(near.tip, tip).toFixed(2)})`); continue; }
    seenIds.add(id);
    accepted.push({ id, tip });
  }
}

if (write) {
  for (const { id, tip } of accepted) {
    const d = dishes.get(id);
    d.recipe.tips = [tip];
    writeFileSync(`${DIR}/${id}.json`, `${JSON.stringify(d, null, 2)}\n`);
  }
}

const withTip = [...dishes.values()].filter((d) => (d.recipe?.tips ?? []).length).length;
console.log(JSON.stringify({ files: files.map((f) => f.split('/').pop()), accepted: accepted.length, rejected: rejected.length, dishesWithTip: withTip, dishesTotal: dishes.size, stillMissing: dishes.size - withTip }, null, 1));
if (rejected.length) console.log('rejected:', JSON.stringify(rejected, null, 1));
console.log(write ? 'WRITTEN' : 'DRY RUN (pass --write to apply)');
