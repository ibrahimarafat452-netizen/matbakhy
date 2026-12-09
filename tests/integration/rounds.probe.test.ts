import { describe, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { handleGenerate } from '../../functions/_lib/handler';
import type { Env } from '../../functions/_lib/types';
import { memKv } from '../helpers/kv';
import { validBody, postGenerate } from '../helpers/stubs';

const index = JSON.parse(readFileSync('public/library/index.json', 'utf8'));
const dishes: Record<string, any> = {};
for (const f of readdirSync('public/library/dish')) { const d = JSON.parse(readFileSync('public/library/dish/' + f, 'utf8')); dishes[d.id] = d; }

describe('probe: five rounds on one fridge', () => {
  it('prints the names each round', async () => {
    const env = { APP_ENV: 'test', DEVICE_SECRET: 's', IP_SALT: 'i', ALLOWED_ORIGIN: 'https://m.test', QUOTA_KV: memKv(), QUOTA_LEAN: '1', LIBRARY_ENABLED: '1', LIBRARY_MULTI: '1', DISH_AI_ENABLED: '0', BURST_PER_MIN: '1000' } as unknown as Env;
    const shown: string[] = [];
    for (let r = 1; r <= 5; r++) {
      const res = await handleGenerate(postGenerate(validBody({ ingredients: [{ name: 'فراخ' }, { name: 'بطاطس' }, { name: 'بصل' }], mealType: 'lunch', count: 3, excludedRecipeNames: shown.slice(-200), recentRecipeNames: [] })), env, { libraryIndex: index as never, libraryDishes: dishes as never });
      const j: any = await res.json();
      const names = (j.recipes ?? []).map((x: any) => x.name);
      console.log('ROUND', r, res.status, JSON.stringify(names), 'exhausted', j.metadata?.libraryExhausted);
      shown.push(...names);
    }
    console.log('TOTAL SHOWN', shown.length, 'UNIQUE', new Set(shown).size);
  }, 120000);
});
