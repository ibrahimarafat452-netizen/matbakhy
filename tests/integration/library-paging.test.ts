/* eslint-disable @typescript-eslint/no-explicit-any -- loose env/body fixtures, test file only */
import { it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { haveSet, missingIds, sameDish } from '../../functions/_lib/library';
import { buildContext } from '../../src/lib/recipe-engine/validate';
import { handleGenerate } from '../../functions/_lib/handler';
import { memKv } from '../helpers/kv';
import { validBody, postGenerate } from '../helpers/stubs';
const index = JSON.parse(readFileSync('public/library/index.json', 'utf8'));
const dishes: Record<string, unknown> = {};
for (const f of readdirSync('public/library/dish')) dishes[f.replace('.json', '')] = JSON.parse(readFileSync('public/library/dish/' + f, 'utf8'));
const byName0 = new Map(index.map((e: any) => [e.name, e]));
/** the real missing count of a served dish, the same function the engine uses for this fridge */
function missingZone(name: string, picks: string[]): number {
  const e = byName0.get(name);
  if (!e) return 0;
  const have = haveSet(buildContext(validBody({ ingredients: picks.map((p) => ({ name: p })) }) as never));
  return missingIds(e as never, have).length;
}

it('غيّرهم walks the list: no repeats, never a 3+-missing dish on a library round (shopping tier cancelled 2026-12-04)', async () => {
  for (const names of [['فراخ', 'رز'], ['بطاطس']]) {
    const shown: string[] = []; const rows: string[] = [];
    for (let round = 1; round <= 8; round++) {
      const env: any = { APP_ENV: 'test', DEVICE_SECRET: 's', IP_SALT: 's', ALLOWED_ORIGIN: 'https://x', QUOTA_KV: memKv(), LIBRARY_ENABLED: '1', LIBRARY_MULTI: '1' };
      const body: any = validBody({ ingredients: names.map((name) => ({ name })), mealType: 'lunch', count: 3 });
      if (shown.length) body.excludedRecipeNames = shown;
      const res = await handleGenerate(postGenerate(body), env, { providers: [], libraryIndex: index, libraryDishes: dishes } as any);
      const b: any = await res.json();
      if (res.status !== 200 || !b.recipes?.length) { rows.push(`r${round}: status ${res.status} ${b.metadata?.model ?? b.error?.code ?? ''} n=${b.recipes?.length ?? 0} dry=${b.metadata?.libraryExhausted}`); break; }
      // a library round (model 'library') serves ready + missing 1-2 only; 'library-closest' is the AI-down fallback
      // (no providers in this harness), which may still offer 3+ dishes as the degradation the owner approved 12-02.
      // the zone is counted from the dish's own core ids, not from the card's label count: a bought sauce is named on the card
      // but never counted (Ibrahim 2026-12-11), so a dish missing two could read «3 labels».
      if (b.metadata?.model === 'library') rows.push(`r${round}: ` + b.recipes.map((r: any) => missingZone(r.name, names) + ':' + r.name.slice(0, 12)).join(' | ') + ` dry=${b.metadata?.libraryExhausted}`);
      shown.push(...b.recipes.map((r: any) => r.name));
      if (b.metadata?.model !== 'library') break; // past the library: fallback or dry end, the library walk is over
    }
    if (names.length === 2) {
      expect(new Set(shown).size).toBe(shown.length); // no repeats across the whole walk
      expect(rows.some((r) => /\b[3-9]:/.test(r))).toBe(false); // no library round ever shows a 3+-missing dish
      expect(rows.length).toBeGreaterThanOrEqual(2); // chicken+rice fills more than one library page
      expect(rows.some((r) => /\b[12]:/.test(r))).toBe(true); // and the missing 1-2 zone is really reached
    }
  }
});

it('paging order: from the second page on, dishes that use the picked chicken never go back a zone (ready -> missing 1-2)', async () => {
  const shown: string[] = []; const zones: number[] = []; const shownEntries: any[] = [];
  // 2026-12-11 (Ibrahim via main): turkey no longer stands in for chicken, so the sweep counts chicken dishes only.
  const chickenIds = new Set(['chicken']);
  const byName = new Map<string, any>(index.map((e: any) => [e.name, e]));
  for (let round = 1; round <= 10; round++) {
    const env: any = { APP_ENV: 'test', DEVICE_SECRET: 's', IP_SALT: 's', ALLOWED_ORIGIN: 'https://x', QUOTA_KV: memKv(), LIBRARY_ENABLED: '1', LIBRARY_MULTI: '1' };
    const body: any = validBody({ ingredients: [{ name: 'فراخ' }, { name: 'رز' }], mealType: 'lunch', count: 3 });
    if (shown.length) body.excludedRecipeNames = shown;
    const res = await handleGenerate(postGenerate(body), env, { providers: [], libraryIndex: index, libraryDishes: dishes } as any);
    if (res.status !== 200) break;
    const b: any = await res.json();
    if (!b.recipes?.length) break;
    const roundEntries = b.recipes.map((r: any) => byName.get(r.name)).filter(Boolean);
    if (round >= 2) for (const r of b.recipes) {
      const e = byName.get(r.name);
      if (!e || !e.coreIds.some((id: string) => chickenIds.has(id))) continue; // dishes that ignore the picked chicken are a later tier
      if (!(e.mealTypes ?? []).includes('lunch')) continue; // dishes of another meal come last (a later tier, only when the meal's own dishes run out)
      if (shownEntries.some((x: any) => sameDish(x, e))) continue; // a same-ingredient twin of a dish already shown (R3) is the list's tail, by design
      const m = (r.optionalAdditions || []).length;
      zones.push(m === 0 ? 0 : m <= 2 ? 1 : 2);
    }
    shown.push(...b.recipes.map((r: any) => r.name)); shownEntries.push(...roundEntries);
  }
  // each round is served in zone order; rounds must chain without a step back
  const roundsStart = zones; // flattened in served order
  const sortedCopy = [...roundsStart].sort((a, b) => a - b);
  // was >20 while the removed chicken/turkey family padded the pool; observed now: 18 chicken-lunch dishes.
  expect(roundsStart.length).toBeGreaterThan(15);
  expect(roundsStart).toEqual(sortedCopy);
});
