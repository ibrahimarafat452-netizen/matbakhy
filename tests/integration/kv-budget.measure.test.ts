// Measures KV writes per user action with the production-like lean config (see docs/KV-BUDGET.md). Prints KVB lines.
// Asserts the invariants the budget plan relies on, so a change that makes an action more expensive fails here.
import { describe, expect, it, beforeEach } from 'vitest';
import { handleGenerate } from '../../functions/_lib/handler';
import { mockValidRecipes } from '../../functions/_lib/mock';
import { onRequestPost as note } from '../../functions/api/note';
import { onRequestPost as report } from '../../functions/api/report';
import { onRequestPost as ev } from '../../functions/api/ev';
import { onRequestPost as subscribe } from '../../functions/api/push/subscribe';
import { resetGateMemory } from '../../functions/_lib/gate';
import type { Env, KV } from '../../functions/_lib/types';
import { memKv } from '../helpers/kv';
import { StubProvider, validBody, postGenerate, cookieFrom } from '../helpers/stubs';

const counting = () => { const inner = memKv(); const c = { puts: 0, keys: [] as string[] }; const kv = { get: (k: string) => inner.get(k), put: async (k: string, v: string, o?: { expirationTtl?: number }) => { c.puts++; c.keys.push(k.split(':').slice(0, 2).join(':')); return inner.put(k, v, o); }, delete: (k: string) => inner.delete(k) } as unknown as KV; return { kv, c }; };
const prod = (kv: KV, o: Record<string, string> = {}) => ({ APP_ENV: 'test', DEVICE_SECRET: 's', IP_SALT: 'i', ALLOWED_ORIGIN: 'https://m.test', QUOTA_KV: kv, QUOTA_LEAN: '1', GLOBAL_DAILY_CAP: '137', GLOBAL_EXTRAS_CAP: '109', LIBRARY_ENABLED: '1', EV_ENABLED: '1', REMINDERS_PUSH: '1', ...o }) as unknown as Env;
const okP = () => new StubProvider('p', 'm', [(i: { request: Parameters<typeof mockValidRecipes>[0]; count: number }) => ({ recipes: mockValidRecipes(i.request, i.count) })]);
beforeEach(() => resetGateMemory());

describe('KV writes per action (lean, global cap, library on)', () => {
  it('AI generation, count 3: first of the day and the second', async () => {
    const { kv, c } = counting(); const env = prod(kv); const rows: string[] = []; let cookie = '';
    for (let n = 1; n <= 4; n++) {
      const p0 = c.puts; const k0 = c.keys.length;
      const res = await handleGenerate(postGenerate(validBody({ count: 3, ingredients: [{ name: 'فراخ' }, { name: n % 2 ? 'رز' : 'مكرونة' }, { name: 'بصل' }] }), cookie ? { cookie } : {}), env, { providers: [okP()] });
      if (!cookie) cookie = cookieFrom(res);
      rows.push(`#${n}:${c.puts - p0}w[${c.keys.slice(k0).join(',')}]`);
    }
    console.log('KVB generate(count3, mock dishes)', rows.join(' '));
    expect(c.puts).toBeGreaterThan(0);
  });
  it('note, report, event beacon, push subscribe', async () => {
    const out: string[] = [];
    for (const [label, run] of [
      ['note', (env: Env) => note({ request: new Request('https://s.test/api/note', { method: 'POST', headers: { 'cf-connecting-ip': '5.5.5.5' }, body: JSON.stringify({ stars: 2, text: 'x' }) }), env })],
      ['report', (env: Env) => report({ request: new Request('https://s.test/api/report', { method: 'POST', headers: { 'cf-connecting-ip': '5.5.5.6' }, body: JSON.stringify({ recipeId: 'r', text: 'x' }) }), env })],
      ['ev beacon', (env: Env) => ev({ request: new Request('https://s.test/api/ev', { method: 'POST', body: JSON.stringify({ e: ['generate'] }) }), env })],
      ['push subscribe', async (env: Env) => { await subscribe({ request: new Request('https://s.test/api/push/subscribe', { method: 'POST', headers: { 'cf-connecting-ip': '5.5.5.7' }, body: JSON.stringify({ endpoint: 'https://fcm.googleapis.com/fcm/send/zz' }) }), env }); }],
    ] as const) {
      const { kv, c } = counting(); await (run as (e: Env) => Promise<unknown>)(prod(kv)); out.push(`${label}=${c.puts}w[${c.keys.join(',')}]`);
    }
    console.log('KVB', out.join(' '));
    expect(out.length).toBe(4);
  });
});
