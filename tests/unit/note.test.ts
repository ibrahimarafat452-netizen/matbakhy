// POST /api/note (rating notes) + GET /internal/notes (hidden owner view).
import { beforeEach, describe, expect, it } from 'vitest';
import { resetGateMemory } from '../../functions/_lib/gate';
import { onRequestPost } from '../../functions/api/note';
import { onRequestGet } from '../../functions/internal/notes';
import type { Env } from '../../functions/_lib/types';

class FakeKV {
  m = new Map<string, string>();
  async get(k: string) { return this.m.get(k) ?? null; }
  async put(k: string, v: string) { this.m.set(k, v); }
  async list({ prefix }: { prefix?: string } = {}) {
    return { keys: [...this.m.keys()].filter((k) => !prefix || k.startsWith(prefix)).map((name) => ({ name })), list_complete: true, cursor: '' };
  }
}
const mkEnv = (kv: FakeKV, extra: Partial<Env> = {}) => ({ QUOTA_KV: kv, DEVICE_SECRET: 'test-secret', ...extra }) as unknown as Env;
describe('POST /api/note', () => {
  beforeEach(() => resetGateMemory()); // the per-IP gate keeps counts in isolate memory
  it('stores a valid note with stars and counts it', async () => {
    const kv = new FakeKV();
    const res = await onRequestPost({ request: new Request('https://s.test/api/note', { method: 'POST', body: JSON.stringify({ stars: 2, text: 'الخطوات مش واضحة' }) }), env: mkEnv(kv) });
    expect(res.status).toBe(200);
    const entries = [...kv.m.entries()].filter(([k]) => k.startsWith('nt:2') && !k.startsWith('nt:c:'));
    expect(entries.length).toBe(1);
    const e = JSON.parse(entries[0]![1]!);
    expect(e.stars).toBe(2);
    expect(e.text).toBe('الخطوات مش واضحة');
  });
  it('rejects bad input', async () => {
    const kv = new FakeKV();
    for (const body of [{ stars: 0, text: 'x' }, { stars: 6, text: 'x' }, { stars: 2 }, { text: 'x' }, { stars: 2, text: '   ' }]) {
      const res = await onRequestPost({ request: new Request('https://s.test/api/note', { method: 'POST', body: JSON.stringify(body) }), env: mkEnv(kv) });
      expect(res.status).toBe(400);
    }
    expect(kv.m.size).toBe(0);
  });
  it('strips URLs from the note text', async () => {
    const kv = new FakeKV();
    await onRequestPost({ request: new Request('https://s.test/api/note', { method: 'POST', body: JSON.stringify({ stars: 1, text: 'شوف https://evil.example/x ضروري' }) }), env: mkEnv(kv) });
    const stored = [...kv.m.values()].find((v) => v.includes('ضروري'))!;
    expect(JSON.parse(stored).text).not.toContain('https://');
  });
  it('caps at 5 notes per device per day', async () => {
    const kv = new FakeKV();
    const env = mkEnv(kv);
    let cookie = '';
    for (let i = 0; i < 5; i++) {
      const res = await onRequestPost({ request: new Request('https://s.test/api/note', { method: 'POST', headers: cookie ? { cookie } : {}, body: JSON.stringify({ stars: 3, text: `ملاحظة ${i}` }) }), env });
      expect(res.status).toBe(200);
      cookie = res.headers.get('set-cookie')?.split(';')[0] ?? cookie;
      expect(cookie).toContain('loqma_did=');
    }
    const sixth = await onRequestPost({ request: new Request('https://s.test/api/note', { method: 'POST', headers: { cookie }, body: JSON.stringify({ stars: 3, text: 'السادسة' }) }), env });
    expect(sixth.status).toBe(429);
  });
});

describe('GET /internal/notes', () => {
  it('is dark without the secret and with a wrong key', async () => {
    const kv = new FakeKV();
    kv.m.set('nt:2026-12-02:abcd1234', JSON.stringify({ stars: 2, text: 'سرّي', ts: '2026-12-02T08:00:00.000Z' }));
    for (const env of [mkEnv(kv), mkEnv(kv, { NOTES_VIEW_KEY: 'right' })]) {
      const res = await onRequestGet({ request: new Request('https://s.test/internal/notes?key=wrong'), env });
      expect(res.status).toBe(404);
    }
  });
  it('lists notes with the right key and escapes HTML', async () => {
    const kv = new FakeKV();
    kv.m.set('nt:2026-12-02:abcd1234', JSON.stringify({ stars: 2, text: '<script>alert(1)</script>مش عاجبني', ts: '2026-12-02T08:00:00.000Z' }));
    kv.m.set('nt:c:dev1:2026-12-02', '1');
    const res = await onRequestGet({ request: new Request('https://s.test/internal/notes?key=right'), env: mkEnv(kv, { NOTES_VIEW_KEY: 'right' }) });
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain('مش عاجبني');
    expect(html).not.toContain('<script>alert');
    expect(html).toContain('2/5');
    expect(html).not.toContain('nt:c:');
  });
  it('reads the index key and spends NO list once it exists (main 2026-12-16: one visit used to cost a list)', async () => {
    const kv = new FakeKV();
    kv.m.set('nt:2026-12-02:abcd1234', JSON.stringify({ stars: 2, text: 'طعمها حلو', ts: '2026-12-02T08:00:00.000Z' }));
    kv.m.set('nt:idx', JSON.stringify(['nt:2026-12-02:abcd1234']));
    let lists = 0; const realList = kv.list.bind(kv);
    kv.list = async (o: { prefix?: string } = {}) => { lists++; return realList(o); };
    const res = await onRequestGet({ request: new Request('https://s.test/internal/notes?key=right'), env: mkEnv(kv, { NOTES_VIEW_KEY: 'right' }) });
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('طعمها حلو');
    expect(lists).toBe(0);
  });
  it('rebuilds a missing index once, then the next visit reads one key', async () => {
    const kv = new FakeKV();
    kv.m.set('nt:2026-12-02:abcd1234', JSON.stringify({ stars: 1, text: 'ناقص ملح', ts: '2026-12-02T08:00:00.000Z' }));
    const env = mkEnv(kv, { NOTES_VIEW_KEY: 'right' });
    let lists = 0; const realList = kv.list.bind(kv);
    kv.list = async (o: { prefix?: string } = {}) => { lists++; return realList(o); };
    const r1 = await onRequestGet({ request: new Request('https://s.test/internal/notes?key=right'), env });
    expect(await r1.text()).toContain('ناقص ملح');
    expect(lists).toBe(1);
    expect(kv.m.has('nt:idx')).toBe(true);
    await onRequestGet({ request: new Request('https://s.test/internal/notes?key=right'), env });
    expect(lists).toBe(1);
  });
});

describe('per-dish rating note (2026-12-04)', () => {
  beforeEach(() => resetGateMemory());
  it('stores dishId and dishName, drops a malformed dishId, strips links from the name', async () => {
    const kv = new FakeKV();
    const post = (b: object) => onRequestPost({ request: new Request('https://s.test/api/note', { method: 'POST', body: JSON.stringify(b) }), env: mkEnv(kv) });
    expect((await post({ stars: 1, text: 'مالحة', dishId: 'ar-029', dishName: 'دجاج https://x.test بالليمون' })).status).toBe(200);
    expect((await post({ stars: 3, text: 'ناشفة', dishId: 'bad id <script>', dishName: 'x' })).status).toBe(200);
    const es = [...kv.m.entries()].filter(([k]) => k.startsWith('nt:2') && !k.startsWith('nt:c:')).map(([, v]) => JSON.parse(v));
    const a = es.find((e) => e.stars === 1)!; const b = es.find((e) => e.stars === 3)!;
    expect(a.dishId).toBe('ar-029'); expect(a.dishName).not.toContain('http');
    expect(b.dishId).toBeUndefined(); expect(b.dishName).toBeUndefined();
  });
});

describe('app suggestion (2026-12-04)', () => {
  beforeEach(() => resetGateMemory());
  it('stores a text-only suggestion, rejects an empty one, counts in the same daily cap', async () => {
    const kv = new FakeKV();
    const post = (b: object) => onRequestPost({ request: new Request('https://s.test/api/note', { method: 'POST', body: JSON.stringify(b) }), env: mkEnv(kv) });
    expect((await post({ kind: 'suggestion', text: '' })).status).toBe(400);
    expect((await post({ text: 'بدون نجوم' })).status).toBe(400);
    expect((await post({ kind: 'suggestion', text: 'ضيفوا وضع ليلي https://x.test' })).status).toBe(200);
    const es = [...kv.m.entries()].filter(([k]) => k.startsWith('nt:2') && !k.startsWith('nt:c:')).map(([, v]) => JSON.parse(v));
    expect(es.length).toBe(1);
    expect(es[0]).toMatchObject({ kind: 'suggestion' }); expect(es[0].text).not.toContain('http'); expect(es[0].stars).toBeUndefined();
  });
});
