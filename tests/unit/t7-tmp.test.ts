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
it('7 days on the small fridge', async () => {
  const ings = ['فول', 'بيض', 'طماطم', 'بصل', 'عيش'];
  let list: Recipe[] = [];
  for (let i = 0; i < 5; i++) {
    const p = new StubProvider('stub', 'm', [() => { throw new Error('AI down'); }]);
    const r = await handleGenerate(postGenerate(validBody({ ingredients: ings.map((name) => ({ name })), mealType: 'breakfast', count: 3, excludedRecipeNames: list.map(nameKey) })), env(), { providers: [p], libraryIndex: INDEX, libraryDishes: DISHES } as never);
    const j = (await r.clone().json().catch(() => ({}))) as { recipes?: Recipe[] };
    const got = j.recipes ?? [];
    if (!got.length) break;
    list = serveList([...list, ...got]);
  }
  const base = cairoDay(Date.parse('2026-12-08T12:00:00+02:00'));
  console.log('served', list.length, JSON.stringify(list.map(nameKey)));
  let prev: string[] = [];
  for (let d = 0; d < 7; d++) {
    const round = roundFor(list, base + d);
    const top = round.slice(0, 3).map(nameKey);
    const fresh = round.map(nameKey).filter((n) => !prev.includes(n)).length;
    console.log(`DAY ${d + 1} top3=${JSON.stringify(top)} newVsPrevDay=${d ? fresh : '-'} round=${round.length}`);
    prev = round.map(nameKey);
  }
});
