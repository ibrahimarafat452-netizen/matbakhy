// Web Push end to end in real Chrome: the app's own reminder switch -> real FCM subscription -> the REAL /api/push handlers
// (flag on, generated VAPID key, in-memory KV) -> a real push from the server code to the FCM endpoint -> the service worker shows
// the notification. Also: flag off and an unsupported browser stay silent.
import { chromium, expect, test, type Page } from '@playwright/test';
import { webcrypto } from 'node:crypto';
import { memKv } from '../helpers/kv';
import { onRequestGet as getKey } from '../../functions/api/push/key';
import { onRequestPost as subscribe } from '../../functions/api/push/subscribe';
import { onRequestPost as unsubscribe } from '../../functions/api/push/unsubscribe';
import { sendEmptyPush, type VapidJwk } from '../../functions/_lib/webpush';
import type { Env } from '../../functions/_lib/types';

async function vapid(): Promise<VapidJwk> {
  const k = await webcrypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const j = await webcrypto.subtle.exportKey('jwk', k.privateKey);
  return { kty: 'EC', crv: 'P-256', x: j.x!, y: j.y!, d: j.d! } as VapidJwk;
}
async function wire(p: Page, env: Env, calls: string[]) {
  await p.route('**/api/push/**', async (r) => {
    const u = new URL(r.request().url());
    calls.push(`${r.request().method()} ${u.pathname}`);
    const req = new Request(u.toString(), { method: r.request().method(), headers: { 'content-type': 'application/json', 'cf-connecting-ip': '9.9.9.9' }, ...(r.request().method() === 'POST' ? { body: r.request().postData() ?? '{}' } : {}) });
    const h = u.pathname.endsWith('/key') ? getKey : u.pathname.endsWith('/subscribe') ? subscribe : unsubscribe;
    const res = await (h as (a: { request: Request; env: Env }) => Promise<Response>)({ request: req, env });
    await r.fulfill({ status: res.status, contentType: 'application/json', body: await res.text() });
  });
}
// Chrome refuses push registration in an incognito-style context, so every test uses a real persistent profile.
const ARGS = ['--no-sandbox', '--headless=new', '--remote-debugging-pipe', '--no-first-run', '--password-store=basic'];
async function profile(initScript?: () => void) {
  const ctx = await chromium.launchPersistentContext(`/tmp/pw-push-${Date.now()}-${Math.random().toString(36).slice(2)}`, { executablePath: '/usr/bin/google-chrome', ignoreDefaultArgs: true, args: ARGS, baseURL: 'http://127.0.0.1:4177', viewport: { width: 390, height: 780 }, locale: 'ar-EG' });
  await ctx.grantPermissions(['notifications'], { origin: 'http://127.0.0.1:4177' });
  if (initScript) await ctx.addInitScript(initScript);
  return ctx;
}
const remSwitch = (p: Page) => p.getByRole('switch', { name: /نبّهني وقت الأكل/ });
const openSettingsAndToggle = async (p: Page) => {
  await p.goto('/');
  await p.getByRole('button', { name: /^تخطّ?ي/ }).first().click({ timeout: 4000 }).catch(() => {});
  await p.getByRole('button', { name: 'الإعدادات' }).first().click();
  const sw = remSwitch(p);
  await sw.scrollIntoViewIfNeeded();
  await sw.click();
};

test('real subscription, real push from the server code, notification shown by the service worker', async () => {
  const ctx = await profile();
  const p = await ctx.newPage();
  const jwk = await vapid();
  const kv = memKv();
  const env = { APP_ENV: 'test', REMINDERS_PUSH: '1', IP_SALT: 's', VAPID_PRIVATE_JWK: JSON.stringify(jwk), QUOTA_KV: kv } as unknown as Env;
  const calls: string[] = []; const errors: string[] = [];
  p.on('pageerror', (e) => errors.push(String(e)));
  await wire(p, env, calls);
  await openSettingsAndToggle(p);
  await expect.poll(async () => (await p.evaluate(async () => !!(await (await navigator.serviceWorker.ready).pushManager.getSubscription()))), { timeout: 20_000 }).toBe(true);
  await expect.poll(() => calls.filter((c) => c === 'POST /api/push/subscribe').length, { timeout: 15_000 }).toBeGreaterThanOrEqual(1);
  const sub = await p.evaluate(async () => { const s = await (await navigator.serviceWorker.ready).pushManager.getSubscription(); return s ? s.endpoint : null; });
  expect(sub).toMatch(/^https:\/\/fcm\.googleapis\.com\/fcm\/send\//);
  // the server stored exactly one subscription (endpoint + meal mask + time, nothing else)
  const { subId } = await import('../../functions/api/push/subscribe');
  const { subKey, bucketOf } = await import('../../functions/_lib/pushSchedule');
  const id = await subId(sub!);
  const stored = JSON.parse((await kv.get(subKey(bucketOf(id), id))) ?? 'null');
  expect(Object.keys(stored).sort()).toEqual(['e', 'm', 't']);
  // a real push to the real FCM endpoint, signed with the server's VAPID key
  const r = await sendEmptyPush(sub!, jwk, 'mailto:admin@matbakhy.pages.dev', { ttlSec: 600, topic: 'test' + Date.now().toString(36) });
  console.log('FCM push result:', r);
  expect(r).toBe('ok');
  await expect.poll(async () => p.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map((n) => ({ title: n.title, body: n.body, lang: n.lang, dir: n.dir }))), { timeout: 40_000, intervals: [1000] }).not.toEqual([]);
  const shown = await p.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map((n) => ({ title: n.title, body: n.body, lang: n.lang, dir: n.dir })));
  console.log('NOTIFICATION SHOWN:', JSON.stringify(shown));
  expect(shown[0]!.lang).toBe('ar');
  // switching the reminder off removes the subscription on both sides
  await remSwitch(p).click();
  await expect.poll(async () => p.evaluate(async () => !!(await (await navigator.serviceWorker.ready).pushManager.getSubscription())), { timeout: 15_000 }).toBe(false);
  expect(await kv.get(subKey(bucketOf(id), id))).toBeNull();
  expect(errors).toEqual([]);
  await ctx.close();
});

test('flag off on the server: switching the reminder on is quiet, no subscription, no error line', async () => {
  const ctx = await profile();
  const p = await ctx.newPage();
  const kv = memKv(); const calls: string[] = []; const errors: string[] = [];
  p.on('pageerror', (e) => errors.push(String(e)));
  await wire(p, { APP_ENV: 'test', REMINDERS_PUSH: '0', IP_SALT: 's', QUOTA_KV: kv } as unknown as Env, calls);
  await openSettingsAndToggle(p);
  await p.waitForTimeout(3000);
  expect(await p.evaluate(async () => !!(await (await navigator.serviceWorker.ready).pushManager.getSubscription()))).toBe(false);
  expect(calls).not.toContain('POST /api/push/subscribe');
  expect(await remSwitch(p).getAttribute('aria-checked')).toBe('true'); // the local reminder still works
  expect(errors).toEqual([]);
  await ctx.close();
});

test('a browser with no PushManager (iPhone Safari outside the installed app): quiet, no push calls, no page errors', async () => {
  const ctx = await profile(() => { try { delete (window as unknown as Record<string, unknown>).PushManager; } catch { /* ignore */ } });
  const p = await ctx.newPage();
  const calls: string[] = []; const errors: string[] = []; const cerrs: string[] = [];
  p.on('pageerror', (e) => errors.push(String(e)));
  p.on('console', (m) => { if (m.type() === 'error') cerrs.push(m.text()); });
  await wire(p, { APP_ENV: 'test', REMINDERS_PUSH: '1', IP_SALT: 's', VAPID_PRIVATE_JWK: JSON.stringify(await vapid()), QUOTA_KV: memKv() } as unknown as Env, calls);
  expect(await p.goto('/').then(() => p.evaluate(() => 'PushManager' in window))).toBe(false);
  await openSettingsAndToggle(p);
  await p.waitForTimeout(2500);
  expect(calls.filter((c) => c.includes('subscribe'))).toEqual([]);
  expect(errors).toEqual([]);
  expect(cerrs.filter((c) => !/favicon|Failed to load resource/.test(c))).toEqual([]);
  await expect(remSwitch(p)).toBeVisible(); // the app is intact
  await ctx.close();
});
