// main 2026-12-08 (Ibrahim's fridge close-out): the stove's stack must walk every dish the server returned - fifteen
// dishes is five pages of three, the arrow says «غيّرها» until the last page and then stops. Measured on staging f12e2db
// with a browser: 12 openings, each 5 pages, cumulative 3/6/9/12/15. This test pins the walk itself so a page cap cannot
// come back without a red test.
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { handleGenerate } from '../../functions/_lib/handler';
import { memKv } from '../helpers/kv';
import { StubProvider, validBody, postGenerate } from '../helpers/stubs';
import { PAGE, nameKey, nextPage, serveList } from '../../src/ui/lib/stovePages';
import type { Recipe } from '../../src/contract';

const read = (p: string) => readFileSync(p, 'utf8');
const INDEX = JSON.parse(read('public/library/index.json'));
const DISHES: Record<string, unknown> = Object.fromEntries(readdirSync('public/library/dish').map((f) => [f.replace(/\.json$/, ''), JSON.parse(read(`public/library/dish/${f}`))]));
const env = (): Record<string, unknown> => ({ APP_ENV: 'test', DEVICE_SECRET: 's', IP_SALT: 'i', ALLOWED_ORIGIN: 'https://loqma.pages.dev', QUOTA_KV: memKv(), LIBRARY_ENABLED: '1', LIBRARY_MULTI: '1' });

async function serve(ings: string[], mealType: string): Promise<Recipe[]> {
  const p = new StubProvider('stub', 'm', [() => { throw new Error('AI down'); }]);
  const r = await handleGenerate(postGenerate(validBody({ ingredients: ings.map((name) => ({ name })), mealType, count: 3, excludedRecipeNames: [] })), env(), { providers: [p], libraryIndex: INDEX, libraryDishes: DISHES } as never);
  const j = (await r.clone().json().catch(() => ({}))) as { recipes?: Recipe[] };
  return j.recipes ?? [];
}

/** The cook's walk: keep pressing the quiet arrow until the pool has nothing unseen left. */
function walk(list: Recipe[]): string[][] {
  const served = serveList(list);
  const pages: string[][] = [];
  let shown: string[] = [];
  for (let i = 0; i < 20; i++) {
    const page = nextPage(served, shown);
    if (!page.length) break;
    pages.push(page.map(nameKey));
    shown = [...shown, ...page.map(nameKey)];
  }
  return pages;
}

describe('the stack walks every dish the server served', () => {
  it('عشاء: جبنة بيضاء + بيض + بطاطس + عيش - fifteen dishes, five pages, no dish twice', async () => {
    const list = await serve(['جبنة بيضاء', 'بيض', 'بطاطس', 'عيش'], 'dinner');
    const pages = walk(list);
    const flat = pages.flat();
    console.log('SERVED', list.length, 'PAGES', pages.length, 'CUM', pages.reduce<string[]>((a, p) => [...a, ...p], []).length);
    expect(list.length).toBe(15);
    expect(pages.length).toBe(5);
    expect(pages.every((p) => p.length <= PAGE)).toBe(true);
    expect(new Set(flat).size).toBe(flat.length); // no dish on two pages
    expect(new Set(flat).size).toBe(15); // every served dish reached the screen
    expect(flat.length).toBe(15); // and nothing was served that the stack skipped
  });
});
