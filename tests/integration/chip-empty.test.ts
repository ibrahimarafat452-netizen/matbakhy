/* eslint-disable @typescript-eslint/no-explicit-any -- loose env/body fixtures, test file only */
import { it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { handleGenerate } from '../../functions/_lib/handler';
import { memKv } from '../helpers/kv';
import { validBody, postGenerate } from '../helpers/stubs';

/** QA 2026-12-05: with «اقتصادي» on, a liver-only fridge came back with كفتة داوود باشا and تشيلي باللحمة - neither liver nor
 *  economy - because the empty library fell through to the AI, which knows nothing about the chip. A chip is a filter: when
 *  nothing in the library fits it, the answer is an explicit «مفيش أكلة اقتصادية بالمكونات دي» and no dish at all. */
const index = JSON.parse(readFileSync('public/library/index.json', 'utf8'));
const dishes: Record<string, unknown> = {};
for (const f of readdirSync('public/library/dish')) dishes[f.replace('.json', '')] = JSON.parse(readFileSync('public/library/dish/' + f, 'utf8'));

const picks = [
  ['كبدة', 'كبدة'],
  ['سمك', 'سمك'],
  ['جمبري', 'جمبري'],
  ['كوارع', 'كوارع'],
];

for (const [label, name] of picks) {
  it(`${label} + «اقتصادي»: says there is no economy dish instead of serving an unrelated one`, async () => {
    const env: any = { APP_ENV: 'test', DEVICE_SECRET: 's', IP_SALT: 's', ALLOWED_ORIGIN: 'https://x', QUOTA_KV: memKv(), LIBRARY_ENABLED: '1', LIBRARY_MULTI: '1' };
    const body: any = validBody({ ingredients: [{ name }], mealType: 'lunch', count: 3, preferences: { healthy: false, quick: false, economy: true } });
    const res = await handleGenerate(postGenerate(body), env, { providers: [], libraryIndex: index, libraryDishes: dishes } as any);
    const b: any = await res.json();
    expect(b.recipes ?? []).toEqual([]);
    expect(res.status).toBe(422);
    expect(String(b.error?.hint ?? '')).toContain('اقتصادي');
  });
}
