import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { handleGenerate } from '../../functions/_lib/handler';
import type { Env } from '../../functions/_lib/types';
import { memKv } from '../helpers/kv';
import { validBody, postGenerate } from '../helpers/stubs';
import { pushRecent, refreshRecentSnapshot, readRecentSnapshot, fridgeKey } from '../../src/ui/hooks/recentDishes';

const index = JSON.parse(readFileSync('public/library/index.json', 'utf8'));
const dishes: Record<string, any> = {};
for (const f of readdirSync('public/library/dish')) { const d = JSON.parse(readFileSync('public/library/dish/' + f, 'utf8')); dishes[d.id] = d; }

const picks = [{ id: 'chicken', nameAr: 'فراخ' }, { id: 'potato', nameAr: 'بطاطس' }, { id: 'onion', nameAr: 'بصل' }];

describe('probe: two entries from the same fridge', () => {
  it('second «يلا نشوف» differs, a reload does not', async () => {
    const env = { APP_ENV: 'test', DEVICE_SECRET: 's', IP_SALT: 'i', ALLOWED_ORIGIN: 'https://m.test', QUOTA_KV: memKv(), QUOTA_LEAN: '1', LIBRARY_ENABLED: '1', LIBRARY_MULTI: '1', DISH_AI_ENABLED: '0', BURST_PER_MIN: '1000' } as unknown as Env;
    const key = fridgeKey(picks, 'lunch');
    const ask = async (recent: string[]) => {
      const res = await handleGenerate(postGenerate(validBody({ ingredients: picks.map((p) => ({ name: p.nameAr })), mealType: 'lunch', count: 3, excludedRecipeNames: [], recentRecipeNames: recent })), env, { libraryIndex: index as never, libraryDishes: dishes as never });
      const j: any = await res.json();
      return (j.recipes ?? []).map((x: any) => x.name as string);
    };
    const first = await ask(readRecentSnapshot(key));           // entry 1
    const reload = await ask(readRecentSnapshot(key));          // reload of the same page: identical request
    pushRecent(first);                                          // what the app does after a generation
    refreshRecentSnapshot(key, true);                           // what «يلا نشوف» now does on a second entry
    const second = await ask(readRecentSnapshot(key));          // entry 2
    console.log('FIRST', JSON.stringify(first));
    console.log('RELOAD', JSON.stringify(reload));
    console.log('SECOND', JSON.stringify(second));
    console.log('RELOAD SAME', JSON.stringify(reload) === JSON.stringify(first), 'SECOND DIFFERENT', JSON.stringify(second) !== JSON.stringify(first), 'OVERLAP', second.filter((n: string) => first.includes(n)).length);
    expect(JSON.stringify(reload)).toBe(JSON.stringify(first));
    expect(JSON.stringify(second)).not.toBe(JSON.stringify(first));
  }, 120000);
});
