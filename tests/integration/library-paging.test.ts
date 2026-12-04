import { it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { handleGenerate } from '../../functions/_lib/handler';
import { memKv } from '../helpers/kv';
import { validBody, postGenerate } from '../helpers/stubs';
const index = JSON.parse(readFileSync('public/library/index.json', 'utf8'));
const dishes: Record<string, unknown> = {};
for (const f of readdirSync('public/library/dish')) dishes[f.replace('.json', '')] = JSON.parse(readFileSync('public/library/dish/' + f, 'utf8'));
it('غيّرهم walks the whole list: no repeats, ends with the shopping zone (3+ missing) for chicken+rice', async () => {
  for (const names of [['فراخ', 'رز'], ['بطاطس']]) {
    const shown: string[] = []; const rows: string[] = [];
    for (let round = 1; round <= 8; round++) {
      const env: any = { APP_ENV: 'test', DEVICE_SECRET: 's', IP_SALT: 's', ALLOWED_ORIGIN: 'https://x', QUOTA_KV: memKv(), LIBRARY_ENABLED: '1', LIBRARY_MULTI: '1' };
      const body: any = validBody({ ingredients: names.map((name) => ({ name })), mealType: 'lunch', count: 3 });
      if (shown.length) body.excludedRecipeNames = shown;
      const res = await handleGenerate(postGenerate(body), env, { providers: [], libraryIndex: index, libraryDishes: dishes } as any);
      const b: any = await res.json();
      if (res.status !== 200 || !b.recipes?.length) { rows.push(`r${round}: status ${res.status} ${b.metadata?.model ?? b.error?.code ?? ''} n=${b.recipes?.length ?? 0} dry=${b.metadata?.libraryExhausted}`); break; }
      rows.push(`r${round}: ` + b.recipes.map((r: any) => (r.optionalAdditions || []).length + ':' + r.name.slice(0, 12)).join(' | ') + ` dry=${b.metadata?.libraryExhausted}`);
      shown.push(...b.recipes.map((r: any) => r.name));
    }
    if (names.length === 2) { expect(new Set(shown).size).toBe(shown.length); expect(rows.some((r) => /\b[3-9]:/.test(r))).toBe(true); expect(rows.length).toBeGreaterThanOrEqual(6); }
  }
});
