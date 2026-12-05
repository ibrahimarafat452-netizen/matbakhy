// Seed list -> static library index (public/library/index.json). Bundled by scripts/library-build.sh.
// Usage after bundling: node /tmp/library-build.mjs <seed.json>
// Maps each dish's core ingredient names to taxonomy ids (custom:<normalized> outside the catalog) and
// FAILS LOUDLY on unmapped core names: a guess here would corrupt matching, so the seed must be fixed instead.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { getById } from '../src/lib/ingredients/taxonomy';
import { resolveName } from '../src/lib/recipe-engine/validate';
import { normalizeText } from '../src/lib/ingredients/normalize';
import { libraryDishSchema, libraryIndexSchema, type LibraryIndexEntry } from '../src/contract/library';

// Seed names resolve through the lead's mapping table v2 against catalog v6. Accepted statuses only:
// match / match_v5 / match_v6 -> catalog_id, match_per_dish -> per-dish ids with a default. content_fix rows
// stay unresolved (the lead is sending those dish fixes). No guessing: an unmapped core name holds the dish.
interface MappingRow {
  seed_name: string; status: 'match' | 'match_v5' | 'match_v6' | 'match_per_dish' | 'content_fix' | string;
  catalog_id?: string; per_dish?: Record<string, string>; default?: string;
}
const mapping = JSON.parse(readFileSync(process.env.LIBRARY_MAPPING ?? '/downloads/matbakhy-ingredient-mapping-v2-0f3a723a.json', 'utf8')) as { mapping: MappingRow[] };
const resolve = new Map<string, string>();
const resolvePerDish = new Map<string, { per: Record<string, string>; dflt?: string }>();
for (const row of mapping.mapping) {
  if (row.status === 'match' || row.status === 'match_v5' || row.status === 'match_v6') {
    if (row.catalog_id) resolve.set(row.seed_name, row.catalog_id);
  } else if (row.status === 'match_per_dish' && row.per_dish) {
    resolvePerDish.set(row.seed_name, { per: row.per_dish, dflt: row.default });
  }
}
// Mapping v2.1 covers every seed core name officially, including the 6 that were developer overrides
// (تونة/صلصة طماطم/فلفل حار/بصل أحمر/جبنة رومي/ملوخية ورق) and the seed/consolidated unification
// (دقيق أسمر->flour, خبز رقاق->bread). No developer overrides remain: a missing row holds the dish fail-loud.

// Owner decision 1 (2026-12-02, resolved «نوافق» per main 7:52): a seed CORE may resolve to a typing-role
// catalog item (نعناع ar-011, كريمة wd-003/021/023/028 and the v6 typing roster). Default ON; if the reviewer
// rejects typing-linked cores by name, LIBRARY_ALLOW_TYPING_CORES=0 holds those dishes again without a code change.
const ALLOW_TYPING_CORES = process.env.LIBRARY_ALLOW_TYPING_CORES !== '0';
const resolveCore = (name: string, dishId: string): { id?: string; typing?: boolean } => {
  const pd = resolvePerDish.get(name);
  const id = pd ? (pd.per[dishId] ?? pd.dflt) : resolve.get(name);
  if (!id) return {};
  const role = getById(id)?.role;
  if (role === 'typing') return { id, typing: true };
  return { id };
};

// Typing v2 (lead, 2026-12-02): full line-by-line re-typing of all 247 dishes against catalog v6.3 + mapping v2.
// Rule: main|typing -> selected; pantry-only -> pantry; unrecognized content -> selected (never assumed).
// Every content line MUST appear in the file; a missing line holds the dish fail-loud (stale content or stale file).
interface TypingLine { line: string; type: 'selected' | 'pantry'; matched?: string[]; unmatched?: string[]; used?: boolean }
const typingV2: { dishes: { dish_id: string; lines: TypingLine[] }[] } | null = process.env.LIBRARY_TYPING
  ? JSON.parse(readFileSync(process.env.LIBRARY_TYPING, 'utf8'))
  : null;
const typingByDish = new Map<string, Map<string, TypingLine>>();
if (typingV2) for (const d of typingV2.dishes) typingByDish.set(d.dish_id, new Map(d.lines.map((l) => [l.line, l])));
const staleTyping: string[] = [];

interface SeedDish { id: string; name: string; cuisine?: string; core: string[]; secondary?: string[]; tags?: string[] }

const seedPath = process.argv[2];
const outPath = process.argv[3] ?? 'public/library/index.json';
if (!seedPath) { console.error('usage: node library-build.mjs <seed.json> [out]'); process.exit(2); }

const seed = JSON.parse(readFileSync(seedPath, 'utf8')) as { dishes: SeedDish[] };
if (!Array.isArray(seed.dishes) || seed.dishes.length === 0) { console.error('bad seed: no dishes'); process.exit(2); }

// Catalog v4 (owner 2026-12-02): a core name whose mapped id left the catalog holds the DISH back (fail-loud,
// reported to the lead) instead of killing the whole build - the rest of the library still ships. Never guess a mapping.
const unmapped: string[] = [];
const unmappedDishIds = new Set<string>();
const typingCoreHeld: string[] = [];
const typingCoreDishIds = new Set<string>();
const entries: LibraryIndexEntry[] = [];
for (const d of seed.dishes) {
  let typingBlocked = false;
  const coreIds = d.core.map((name) => {
    const r = resolveCore(name, d.id);
    if (!r.id) { unmapped.push(`${d.id} ${d.name}: ${name}`); return 'UNKNOWN'; }
    if (r.typing && !ALLOW_TYPING_CORES) { typingBlocked = true; typingCoreHeld.push(`${d.id} ${d.name}: ${name} -> ${r.id} (typing)`); }
    return r.id;
  });
  if (coreIds.includes('UNKNOWN')) { unmappedDishIds.add(d.id); continue; }
  if (typingBlocked) { typingCoreDishIds.add(d.id); continue; }
  entries.push({ id: d.id, name: d.name, ...(d.cuisine ? { cuisine: d.cuisine } : {}), coreIds, reviewed: false });
}
if (typingCoreHeld.length) {
  console.log(`HELD BACK - core resolves to a typing-role item, awaiting owner decision 1 (${typingCoreHeld.length} lines):`);
  for (const u of typingCoreHeld) console.log('  ' + u);
}
if (unmapped.length) {
  console.log(`HELD BACK - core names with no catalog v6 mapping (${unmapped.length}) - lead must re-map; dish excluded this build:`);
  for (const u of unmapped) console.log('  ' + u);
}

// --- full dish content (writing-pipeline batch files, env LIBRARY_DISHES=path[,path...]) --------------------
// Converts each batch dish into a stored LibraryDish at public/library/dish/<id>.json and marks its index entry
// hasContent. Same fail-loud rule as the mapping step: a dish that does not validate stops the whole build.
interface BatchDish {
  id: string; name: string; cuisine?: string; servings: number; time_minutes: number; difficulty: string;
  core: string[]; secondary?: string[]; tags?: string[]; ingredients: string[]; steps: string[]; sources?: string[];
  meat_optional?: boolean; review_status?: string; batch?: string;
}
// Reviewer verdicts (owner 5:55 AM: unreviewed dishes are NOT served): only ids in the pass list ship
// reviewed=true. The list is repo data (data/library-pass.json), updated when verdicts arrive. The file's own
// review_status strings lag the verdicts and are never trusted.
const DIFFICULTY: Record<string, 'easy' | 'medium' | 'hard'> = { 'سهل': 'easy', 'وسط': 'medium', 'متقدم': 'hard', 'صعب': 'hard' };
const dishFiles = (process.env.LIBRARY_DISHES ?? '').split(',').map((s) => s.trim()).filter(Boolean);
// Reviewer verdicts (owner 5:55 AM: unreviewed dishes are NOT served): only ids in the pass list ship
// reviewed=true. The list is repo data (data/library-pass.json), updated when verdicts arrive. The batch file's
// own review_status strings lag the verdicts and are never trusted.
const passFile = process.env.LIBRARY_PASS ?? 'data/library-pass.json';
const passSet = new Set<string>(dishFiles.length ? (JSON.parse(readFileSync(passFile, 'utf8')) as { pass: string[] }).pass : []);
if (dishFiles.length && passSet.size === 0) { console.error(`LIBRARY_PASS ${passFile}: empty pass list - refusing to ship everything unreviewed by accident`); process.exit(2); }
const dishDir = process.env.LIBRARY_DISH_DIR ?? 'public/library/dish';
const withContent = new Set<string>();
const dishErrors: string[] = [];
// Dishes whose text needs a content-side fix (over-60 segment): skipped and listed, not fatal - the lead's next
// file fixes the text; everything else still ships. Other error classes stay build-fatal.
const blocked: string[] = [];
const entryIds = new Set(entries.map((e) => e.id));
for (const file of dishFiles) {
  const rawBatch = JSON.parse(readFileSync(file, 'utf8')) as BatchDish[] | { dishes: BatchDish[] };
  const batch = Array.isArray(rawBatch) ? rawBatch : rawBatch.dishes; // batch files: bare array (v1) or wrapped (consolidated)
  for (const b of batch) {
    if (!entryIds.has(b.id)) { if (!unmappedDishIds.has(b.id)) dishErrors.push(`${b.id} ${b.name}: not in the seed index`); continue; }
    const difficulty = DIFFICULTY[b.difficulty];
    if (!difficulty) { dishErrors.push(`${b.id} ${b.name}: unknown difficulty "${b.difficulty}"`); continue; }
    // Ingredient lines carry quantity + name as one Arabic string; compound lines split on the Arabic comma so each
    // stored ingredient fits the contract (name <= 60 chars). A leading group label ("للصلصة:") becomes the note.
    // quantity/unit stay null (the string carries the amount) - no invented parses.
    const ingredients = [];
    const coreNorm = b.core.map(normalizeText);
    const segFix = new Map<string, TypingLine>(); // segment name -> lead's v2 typing adjudication
    let typingMissing = false;
    const dishTyping = typingByDish.get(b.id);
    let overlong = false;
    for (const line of b.ingredients) {
      const fix = dishTyping?.get(line);
      if (typingV2) {
        if (!fix) { blocked.push(`${b.id} ${b.name}: line missing from typing v2: ${line}`); typingMissing = true; break; }
        fix.used = true;
      }
      // The group label and the comma split must ignore ':' and '،' INSIDE parentheses ("(تقديري: 3 أكواب)", "(بقدونس، كزبرة)"):
      // splitting there produced broken lines like «3 أكواب)» in eg-032, eg-045, eg-112, eg-117.
      const m = /^([^:،()\n]{2,30}):\s*(.+)$/.exec(line);
      const group = m?.[1];
      const splitTop = (t: string): string[] => { const out: string[] = []; let depth = 0, cur = ''; for (const ch of t) { if (ch === '(') depth++; else if (ch === ')') depth = Math.max(0, depth - 1); if (ch === '،' && depth === 0) { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out; };
      for (const part of splitTop(m ? m[2] : line).map((p) => p.trim()).filter(Boolean)) {
        // A long segment with a parenthesized alternative ("س (أو بديل)") splits mechanically into both halves.
        const alt = part.length > 60 ? /^(.*?)\s*\(أو\s+(.*)\)$/.exec(part) : null;
        const segs = alt ? [alt[1], `أو ${alt[2]}`] : [part];
        for (const seg of segs) {
        if (seg.length > 60) { blocked.push(`${b.id} ${b.name}: segment over 60 chars: ${seg}`); overlong = true; break; }
        const hit = coreNorm.some((c) => c.length > 1 && normalizeText(seg).includes(c));
        if (fix) segFix.set(seg, fix);
        ingredients.push({
          name: seg, quantity: null, unit: null,
          ingredientType: (fix ? fix.type : hit ? 'selected' : 'pantry') as 'selected' | 'pantry', core: hit, optional: false,
          ...(group ? { note: group } : {}),
        });
        }
        if (overlong) break;
      }
      if (overlong || typingMissing) break;
    }
    if (typingMissing) continue; // held fail-loud: typing v2 must cover every line
    if (overlong) continue; // dish held back until the content side fixes the line; never ship partial ingredients
    // Catalog v4 role check (same resolveName semantics as the serve-time validator): a line typed pantry must
    // resolve to a pantry-role item or no catalog item at all, and a line typed selected must not resolve to a
    // pantry item - otherwise the dish mislabels staples (قشطة is manual-write-only in v4, FORBIDDEN_MAIN class).
    // Held back fail-loud for the content side; we never re-type content ourselves.
    let roleBad = false;
    for (const line of ingredients) {
      const fix = segFix.get(line.name);
      // Typing v2 adjudicated this line: validate the file's own rule (pantry-only -> pantry, else selected)
      // against its matched catalog ids instead of re-resolving - the lead's matched ids are the resolution.
      if (fix) {
        const roles = (fix.matched ?? []).map((id) => getById(id)?.role);
        if (roles.some((r) => r === undefined)) { blocked.push(`${b.id} ${b.name}: typing v2 matched unknown catalog id ${(fix.matched ?? []).join('/') } for «${line.name}»`); roleBad = true; break; }
        const expected = roles.length > 0 && roles.every((r) => r === 'pantry') ? 'pantry' : 'selected';
        if (fix.type !== expected) { blocked.push(`${b.id} ${b.name}: typing v2 row inconsistent: «${line.name}» typed ${fix.type} but matched roles ${roles.join('/')}`); roleBad = true; break; }
        continue;
      }
      const { key, role } = resolveName(line.name);
      if (key.startsWith('custom:')) continue;
      if (role === 'pantry' && line.ingredientType !== 'pantry') { blocked.push(`${b.id} ${b.name}: pantry item «${line.name}» typed ${line.ingredientType}`); roleBad = true; break; }
      if (role !== 'pantry' && line.ingredientType === 'pantry') { blocked.push(`${b.id} ${b.name}: «${line.name}» is ${role} in catalog v6.3 but typed pantry`); roleBad = true; break; }
    }
    if (roleBad) continue;
    const steps = b.steps.map((instruction, i) => ({ order: i + 1, instruction }));
    // The batch has one total time and no description: total carries it, prep/cook stay 0 (batch v1 gap, flagged to
    // the lead). The description is built from the dish's own lines and its first step's method, never the
    // «الاسم، طبق كذا» template (owner 12:45 AM 2026-12-05; the gate is tests/unit/description-shape.test.ts).
    const dish = {
      id: b.id, name: b.name,
      recipe: {
        name: b.name, description: describeFromLines(b.name, ingredients.map((i) => i.name), b.steps[0] ?? ''),
        mealType: 'any', dishType: 'generic',
        servings: b.servings, prepTimeMinutes: 0, cookTimeMinutes: 0, totalTimeMinutes: b.time_minutes,
        difficulty, ingredients, steps,
        tips: [], optionalAdditions: [], matchedIngredients: [],
        // meat-optional dishes render «اللحمة اختيارية». Owner 6:00 AM: sources are never displayed
        // (no single-source card); they stay internal metadata on the dish record below.
        ...(b.meat_optional === true ? { meatOptional: true } : {}),
      },
      reviewed: passSet.has(b.id), source: 'pipeline', addedAt: new Date().toISOString(),
      ...(b.sources?.length ? { sources: b.sources.slice(0, 10) } : {}),
    };
    const ok = libraryDishSchema.safeParse(dish);
    if (!ok.success) { dishErrors.push(`${b.id} ${b.name}: ${ok.error.issues.slice(0, 3).map((i) => `${i.path.join('.')}: ${i.message}`).join(' | ')}`); continue; }
    mkdirSync(dishDir, { recursive: true });
    writeFileSync(`${dishDir}/${b.id}.json`, JSON.stringify(ok.data));
    withContent.add(b.id);
  }
}
if (typingV2) for (const [did, lines] of typingByDish) for (const [line, l] of lines) if (!l.used) staleTyping.push(`${did}: ${line}`);
if (staleTyping.length) {
  console.log(`STALE TYPING V2 - no matching (dish, line) in this batch (${staleTyping.length}) - report to the lead:`);
  for (const s of staleTyping) console.log('  ' + s);
}
if (dishErrors.length) {
  console.error(`DISH CONTENT ERRORS (${dishErrors.length}) - fix the batch file, do not ship partial content:`);
  for (const e of dishErrors) console.error('  ' + e);
  process.exit(1);
}
for (const e of entries) if (withContent.has(e.id)) { e.hasContent = true; e.reviewed = passSet.has(e.id); }

const parsed = libraryIndexSchema.safeParse(entries);
if (!parsed.success) { console.error('index failed contract validation', parsed.error.issues.slice(0, 5)); process.exit(1); }
mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, JSON.stringify(parsed.data));
console.log(`OK ${outPath}: ${parsed.data.length} dishes, all shipped core names mapped to catalog v6.3; reviewed/serveable per ${passFile}.`);
if (blocked.length) {
  console.log(`HELD BACK (${blocked.length}) - content-side fix needed, dish not shipped this build:`);
  for (const b of blocked) console.log('  ' + b);
}
if (dishFiles.length) console.log(`OK ${dishDir}: ${withContent.size} full dish files written (${dishFiles.join(', ')}); reviewed/serveable: ${[...withContent].filter((id) => passSet.has(id)).length}, staged-unserved: ${[...withContent].filter((id) => !passSet.has(id)).join(', ') || 'none'}.`);/** One real sentence from the dish's own lines and first step: «كفتة بالكزبرة والبهارات، بتتدخل الفرن.» Nothing invented. */
function describeFromLines(name: string, lines: string[], firstStep: string): string {
  const clean = (n: string) => n.replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
  const lead = lines.slice(0, 3).map(clean).filter(Boolean);
  const method = /فرن/.test(firstStep) ? 'بتتدخل الفرن' : /قلي|تقلي|تحمر/.test(firstStep) ? 'بتتقلي' : /سلق|اسلق/.test(firstStep) ? 'بتتسلق' : /شوي|اشوي/.test(firstStep) ? 'بتتشوي' : /عجن|اعجن/.test(firstStep) ? 'بتتعجن وبتتسوى' : 'بتتسوى على النار';
  const core = lead.length ? lead.join(' و') : name;
  return `${name}: ${core}، ${method}.`;
}


