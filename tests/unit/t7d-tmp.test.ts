import { readFileSync, readdirSync } from 'node:fs';
import { it } from 'vitest';
import { handleGenerate } from '../../functions/_lib/handler';
import { memKv } from '../helpers/kv';
import { StubProvider, validBody, postGenerate } from '../helpers/stubs';
import { cairoDay, roundFor } from '../../src/ui/lib/rotation';
import { serveList, nameKey } from '../../src/ui/lib/stovePages';
import type { Recipe } from '../../src/contract';
const INDEX = JSON.parse(readFileSync('public/library/index.json', 'utf8'));
const DISHES: Record<string, unknown> = Object.fromEntries(readdirSync('public/library/dish').map((f) => [f.replace(/\.json$/, ''), JSON.parse(readFileSync(`public/library/dish/${f}`, 'utf8'))]));
const env = () => ({ APP_ENV: 'test', DEVICE_SECRET: 's', IP_SALT: 'i', ALLOWED_ORIGIN: 'https://loqma.pages.dev', QUOTA_KV: memKv(), LIBRARY_ENABLED: '1', LIBRARY_MULTI: '1' });
async function served(meal: string, ings: string[]) {
  let list: Recipe[] = [];
  for (let i = 0; i < 5; i++) {
    const p = new StubProvider('stub', 'm', [() => { throw new Error('AI down'); }]);
    const r = await handleGenerate(postGenerate(validBody({ ingredients: ings.map((name) => ({ name })), mealType: meal, count: 3, excludedRecipeNames: list.map(nameKey) })), env(), { providers: [p], libraryIndex: INDEX, libraryDishes: DISHES } as never);
    const j = (await r.clone().json().catch(() => ({}))) as { recipes?: Recipe[] };
    const got = j.recipes ?? [];
    if (!got.length) break;
    list = serveList([...list, ...got]);
  }
  return list;
}
const run7 = (list: Recipe[], label: string) => {
  const base = cairoDay(Date.parse('2026-12-08T12:00:00+02:00'));
  const seen = new Set<string>();
  let repeats = 0;
  let prev: string[] = [];
  for (let d = 0; d < 7; d++) {
    const top = roundFor(list, base + d).slice(0, 3).map(nameKey);
    const key = [...top].sort().join('|');
    if (seen.has(key)) repeats++;
    seen.add(key);
    const fresh = top.filter((n) => !prev.includes(n)).length;
    console.log(`${label} DAY ${d + 1} ${JSON.stringify(top)} new=${d ? fresh : '-'}`);
    prev = top;
  }
  console.log(`${label} served=${list.length} page1-repeats=${repeats}`);
};
it('page 1 over 7 days after the fix', async () => {
  run7(await served('breakfast', ['بيض', 'فول', 'طماطم', 'بصل', 'عيش', 'جبنة بيضاء', 'قريش', 'لبن', 'خيار', 'بطاطس']), 'BF10');
  run7(await served('lunch', ['فراخ', 'رز', 'بصل', 'طماطم', 'بطاطس', 'مكرونة', 'عيش', 'جبنة بيضاء']), 'LUNCH8');
  run7(await served('breakfast', ['فول', 'بيض', 'طماطم', 'بصل', 'عيش']), 'BF5');
});
