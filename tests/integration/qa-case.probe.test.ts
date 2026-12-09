import { describe, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { handleGenerate } from '../../functions/_lib/handler';
import type { Env } from '../../functions/_lib/types';
import { memKv } from '../helpers/kv';
import { validBody, postGenerate } from '../helpers/stubs';

const index = JSON.parse(readFileSync('public/library/index.json', 'utf8'));
const health = JSON.parse(readFileSync('src/data/health.json', 'utf8'));
const dishes: Record<string, any> = {};
for (const f of readdirSync('public/library/dish')) { const d = JSON.parse(readFileSync('public/library/dish/' + f, 'utf8')); dishes[d.id] = d; }
const v = (id: string) => health.dishes?.[id]?.v ?? '-';

describe('QA case', () => {
  it('dinner, 6 items', async () => {
    const env = { APP_ENV: 'test', DEVICE_SECRET: 's', IP_SALT: 'i', ALLOWED_ORIGIN: 'https://m.test', QUOTA_KV: memKv(), QUOTA_LEAN: '1', LIBRARY_ENABLED: '1', LIBRARY_MULTI: '1', DISH_AI_ENABLED: '0', BURST_PER_MIN: '1000' } as unknown as Env;
    for (const meal of ['dinner', 'lunch']) {
      const res = await handleGenerate(postGenerate(validBody({ ingredients: ['بصل', 'طماطم', 'بطاطس', 'بيض', 'فراخ', 'مكرونة'].map((name) => ({ name })), mealType: meal, count: 3 })), env, { libraryIndex: index as never, libraryDishes: dishes as never });
      const j: any = await res.json();
      console.log('CASE', meal, res.status, (j.recipes ?? []).map((r: any) => `${r.name}[${r.dishType}/${v(r.id)}]`).join(' > '));
    }
  }, 60000);
});
