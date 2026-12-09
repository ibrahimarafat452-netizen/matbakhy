import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { handleGenerate } from '../../functions/_lib/handler';
import type { Env } from '../../functions/_lib/types';
import { memKv } from '../helpers/kv';
import { validBody, postGenerate } from '../helpers/stubs';

/** main 2026-12-08 (Ibrahim): a library serve wrote the top5 rotation on every request (1 write each, measured on the
 *  real counter). The seed is fixed per fridge and day, so the second serve of the same fridge writes nothing. */
const index = JSON.parse(readFileSync('public/library/index.json', 'utf8'));
const dishes: Record<string, unknown> = {};
for (const f of readdirSync('public/library/dish')) { const d = JSON.parse(readFileSync('public/library/dish/' + f, 'utf8')); dishes[d.id] = d; }

describe('the top5 rotation is written once per fridge and day', () => {
  it('five serves of the same fridge: one write, not five', async () => {
    const inner = memKv();
    const keys: string[] = [];
    const kv = { get: (k: string) => inner.get(k), put: async (k: string, v: string, o?: unknown) => { keys.push(k); return (inner.put as unknown as (a: string, b: string, c?: unknown) => Promise<void>)(k, v, o); }, delete: (k: string) => inner.delete(k) };
    const env = { APP_ENV: 'test', DEVICE_SECRET: 's', IP_SALT: 'i', ALLOWED_ORIGIN: 'https://m.test', QUOTA_KV: kv, QUOTA_LEAN: '1', LIBRARY_ENABLED: '1', LIBRARY_MULTI: '1', DISH_AI_ENABLED: '0', BURST_PER_MIN: '100' } as unknown as Env;
    let cookie = '';
    for (let n = 0; n < 5; n++) {
      const res = await handleGenerate(postGenerate(validBody({ ingredients: [{ name: 'بطاطس' }, { name: 'بيض' }], mealType: 'lunch', count: 3 }), cookie ? { cookie } : {}), env, { libraryIndex: index, libraryDishes: dishes as never });
      expect(res.status).toBe(200);
      const sc = res.headers.get('set-cookie'); if (sc && !cookie) cookie = sc.split(';')[0]!;
    }
    const top5 = keys.filter((k) => k.startsWith('top5:'));
    expect(top5).toHaveLength(1);
  });
});
