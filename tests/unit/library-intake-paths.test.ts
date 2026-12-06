// main 2026-12-06 (user's decision): saving is ON for dishes سندس makes in the results flow, and impossible from the search
// panel. The switch is LIBRARY_INTAKE, and the dish path is excluded in code by `!dishMode` (handler.ts:504).
import { describe, expect, it } from 'vitest';
import { handleGenerate } from '../../functions/_lib/handler';
import { memKv } from '../helpers/kv';
import { validBody, postGenerate } from '../helpers/stubs';

const env = (kv: ReturnType<typeof memKv>) => ({ APP_ENV: 'test', DEVICE_SECRET: 's', IP_SALT: 'i', ALLOWED_ORIGIN: 'https://loqma.pages.dev', QUOTA_KV: kv, LIBRARY_ENABLED: '1', LIBRARY_MULTI: '1', LIBRARY_INTAKE: '1', DISH_AI_ENABLED: '1' });
const run = async (body: Parameters<typeof postGenerate>[0], kv: ReturnType<typeof memKv>) => handleGenerate(postGenerate(body), env(kv), { providers: [] } as never);

describe('what gets written into the library', () => {
  it('a search-panel request (mode dish: the name, the description box and «مش دول؟ دوس هنا») never writes', async () => {
    const kv = memKv();
    await run(validBody({ ingredients: [], count: 1, mode: 'dish', dishName: 'كبسة لحم' }), kv);
    await run(validBody({ ingredients: [], count: 1, mode: 'dish', dishName: 'كبسة لحم', dishDescription: 'كبسة بالزعفران والمكسرات' }), kv);
    expect(await kv.get('lib:index')).toBeFalsy();
  });
});
