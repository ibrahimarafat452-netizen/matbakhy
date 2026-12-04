// Measures KV puts and gets per generation through the real handler (mock KV, scripted providers; no network, no keys).
// Prints KVW lines; asserts only that the numbers are finite so it stays a stable evidence generator.
import { describe, expect, it } from 'vitest';
import { handleGenerate } from '../../functions/_lib/handler';
import { mockValidRecipes } from '../../functions/_lib/mock';
import type { Env, KV } from '../../functions/_lib/types';
import { readFileSync } from 'node:fs';
import { memKv } from '../helpers/kv';
import { StubProvider, validBody, postGenerate, cookieFrom } from '../helpers/stubs';

const counting = () => { const inner = memKv(); const c = { puts: 0, gets: 0 }; const kv = { get: async (k: string) => { c.gets++; return inner.get(k); }, put: async (k: string, v: string, o?: { expirationTtl?: number }) => { c.puts++; return inner.put(k, v, o); }, delete: async (k: string) => inner.delete(k) } as unknown as KV; return { kv, c }; };
const ok = () => new StubProvider('p', 'm', [(i: { request: Parameters<typeof mockValidRecipes>[0]; count: number }) => ({ recipes: mockValidRecipes(i.request, i.count) })]);
const scenario = async (label: string, extra: Record<string, string>) => {
  const { kv, c } = counting();
  const env = { APP_ENV: 'test', DEVICE_SECRET: 's', IP_SALT: 'i', ALLOWED_ORIGIN: 'https://loqma.pages.dev', QUOTA_KV: kv, ...extra } as unknown as Env;
  const rows: string[] = []; let cookie = '';
  for (let n = 1; n <= 5; n++) {
    const p0 = c.puts, g0 = c.gets;
    const res = await handleGenerate(postGenerate(validBody({ count: 1 }), cookie ? { cookie } : {}), env, { providers: [ok()] });
    if (!cookie) cookie = cookieFrom(res);
    rows.push(`#${n}:${c.puts - p0}w/${c.gets - g0}r`);
  }
  console.log('KVW', label, rows.join(' '), 'total puts', c.puts);
  return c.puts;
};
// Library path in the production shape (LIBRARY_ENABLED=1, QUOTA_LEAN=1, global cap on): a served dish must cost
// ZERO KV writes, because 30 early users on a 1,000-write/day free tier cannot afford a write per page view.
const libraryScenario = async () => {
  const { kv, c } = counting();
  const env = { APP_ENV: 'test', DEVICE_SECRET: 's', IP_SALT: 'i', ALLOWED_ORIGIN: 'https://loqma.pages.dev', QUOTA_KV: kv, LIBRARY_ENABLED: '1', QUOTA_LEAN: '1', GLOBAL_DAILY_CAP: '137', GLOBAL_EXTRAS_CAP: '109' } as unknown as Env;
  // real reviewed data: «فراخ بالأرز المعمر» (cores chicken, rice, onion) for a pick of فراخ + رز
  const index = JSON.parse(readFileSync('public/library/index.json', 'utf8')).filter((e: { id: string }) => e.id === 'mt-005');
  const dishes = { 'mt-005': JSON.parse(readFileSync('public/library/dish/mt-005.json', 'utf8')) };
  const rows: string[] = []; let cookie = '';
  for (let n = 1; n <= 5; n++) {
    const p0 = c.puts;
    const res = await handleGenerate(postGenerate(validBody({ ingredients: [{ name: 'فراخ' }, { name: 'رز' }, { name: 'بصل' }], count: 1 }), cookie ? { cookie } : {}), env, { providers: [ok()], libraryIndex: index as never, libraryDishes: dishes });
    if (!cookie && res.headers.get('set-cookie')) cookie = cookieFrom(res);
    rows.push(`#${n}:${c.puts - p0}w status=${res.status}`);
  }
  console.log('KVW library', rows.join(' '), 'total puts', c.puts);
  return c.puts;
};

describe('KV ops per generation', () => {
  it('a library serve costs zero KV writes in the production shape', async () => {
    const puts = await libraryScenario();
    expect(puts).toBe(0);
  });
  it('default mode and lean mode, with and without global cap', async () => {
    const a = await scenario('default', {});
    const b = await scenario('default+globalcap300', { GLOBAL_DAILY_CAP: '300', GLOBAL_EXTRAS_CAP: '180' });
    const d = await scenario('lean', { QUOTA_LEAN: '1' });
    expect([a, b, d].every(Number.isFinite)).toBe(true);
  });
});
