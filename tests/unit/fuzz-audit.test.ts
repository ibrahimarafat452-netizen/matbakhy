// main 2026-12-08 (Ibrahim's deep audit): a seeded fuzz harness over the real handler, seven audits, every case reproducible
// by its seed. It writes /tmp/fuzz.json; nothing here asserts product taste, it counts and names what happens.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { handleGenerate } from '../../functions/_lib/handler';
import { CATALOG } from '../../src/lib/ingredients/taxonomy';
import { mealRankOf } from '../../functions/_lib/library';
import { resetAllGateMemory } from '../../functions/_lib/quota';
import { memKv } from '../helpers/kv';
import { StubProvider, validBody, postGenerate } from '../helpers/stubs';
import type { LibraryIndexEntry } from '../../src/contract/library';
import type { KV } from '../../functions/_lib/types';

const read = (p: string) => readFileSync(p, 'utf8');
const RAW = JSON.parse(read('public/library/index.json')) as LibraryIndexEntry[];
const TAGS0 = JSON.parse(read('public/library/tags.json')) as { id: string; pg?: number; min?: number }[];
const T0 = new Map(TAGS0.map((t) => [t.id, t]));
const INDEX = RAW.map((e) => ({ ...e, pg: T0.get(e.id)?.pg, min: T0.get(e.id)?.min }));
const DISHES: Record<string, unknown> = Object.fromEntries(readdirSync('public/library/dish').map((f) => [f.replace(/\.json$/, ''), JSON.parse(read(`public/library/dish/${f}`))]));
const idx = new Map(INDEX.map((e) => [e.id, e]));
const POOL = CATALOG.filter((i) => i.role !== 'pantry').map((i) => ({ id: i.id, name: i.nameAr }));

const rng = (seed: number) => () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
type Out = { id: string; name: string; additions: number };
const env = (kv: KV): Record<string, unknown> => ({ APP_ENV: 'test', DEVICE_SECRET: 's', IP_SALT: 'i', ALLOWED_ORIGIN: 'https://loqma.pages.dev', QUOTA_KV: kv, LIBRARY_ENABLED: '1', LIBRARY_MULTI: '1' });

let deviceSeq = 0;
async function serve(opts: { picks: { id?: string; name: string }[]; mealType?: string; at?: string; kv?: KV; preferences?: Record<string, boolean> }): Promise<{ status: number; out: Out[] }> {
  const p = new StubProvider('stub', 'm', [() => { throw new Error('AI down'); }]);
  const body = validBody({ ingredients: opts.picks, ...(opts.mealType ? { mealType: opts.mealType } : {}), ...(opts.preferences ? { preferences: opts.preferences } : {}) });
  // a fresh device per call: the burst gate is per device, and 900 calls from one device trip it (429), which is the gate
  // working, not the ordering. Each case is still reproducible from its seed.
  const cookie = `loqma_did=fuzz-${++deviceSeq}`;
  resetAllGateMemory();
  const r = await handleGenerate(postGenerate(body, { cookie }), env(opts.kv ?? memKv()), { providers: [p], libraryIndex: INDEX, libraryDishes: DISHES, now: () => Date.parse(opts.at ?? '2026-12-08T14:00:00+02:00') } as never);
  const j = (await r.clone().json().catch(() => ({}))) as { recipes?: { id: string; name: string; optionalAdditions?: string[] }[] };
  return { status: r.status, out: (j.recipes ?? []).map((x) => ({ id: x.id, name: x.name, additions: (x.optionalAdditions ?? []).length })) };
}

const rows: { audit: string; kase: string; input: string; got: string; want: string; repro: string }[] = [];
const push = (audit: string, kase: string, input: string, got: string, want: string, repro: string) => rows.push({ audit, kase, input, got, want, repro });

describe('fuzz audit', () => {
  it('1+2: 300 random fridges x 3 meals: short pages, empty pages, repeats, level inversions', async () => {
    const counts = { cases: 0, short: 0, empty: 0, repeats: 0, inversionPages: 0, inversions: 0, seededNear: 0 };
    const MEALS = ['breakfast', 'lunch', 'dinner'];
    for (let s = 1; s <= 300; s++) {
      const rand = rng(s);
      const n = 1 + Math.floor(rand() * 12);
      const picks: { id: string; name: string }[] = [];
      const used = new Set<string>();
      while (picks.length < n) { const c = POOL[Math.floor(rand() * POOL.length)]!; if (!used.has(c.id)) { used.add(c.id); picks.push(c); } }
      for (const meal of MEALS) {
        const { status, out } = await serve({ picks, mealType: meal, at: '2026-12-08T14:00:00+02:00' });
        counts.cases++;
        const tag = `seed ${s} · ${meal} · ${n} picks`;
        if (status !== 200) push('1', 'non-200', tag, String(status), '200', `seed ${s}`);
        if (out.length === 0) { counts.empty++; push('1', 'empty page', tag, '0 cards', '>= 5 cards', `seed ${s} ${meal}`); }
        else if (out.length < 5) { counts.short++; push('1', 'under 5 cards', tag, `${out.length} cards`, '>= 5 cards', `seed ${s} ${meal}`); }
        const names = out.map((x) => x.name);
        if (new Set(names).size !== names.length) { counts.repeats++; push('1', 'same dish twice on one page', tag, `${names.length - new Set(names).size} repeats`, '0 repeats', `seed ${s} ${meal}`); }
        const ready = out.filter((x) => x.additions === 0).length;
        // main 2026-12-08 (this count was wrong): an inversion is a card that ranks WORSE than the one above it - more
        // missing items, or a dish of a further meal - i.e. a DESCENT on the served key (meal rank, then missing count).
        // The first version counted a[i] > a[i-1], the rising edge of a CORRECT level order, so every page that simply had
        // two levels read as one or two inversions (900 pages: 726 "inversions" that were all correct order).
        const keys = out.map((x) => { const e = idx.get(x.id); return [e ? mealRankOf(e, meal as never) : 0, x.additions] as [number, number]; });
        const desc = (ks: [number, number][]) => ks.map((k, i) => (i > 0 && (k[0] < ks[i - 1]![0] || (k[0] === ks[i - 1]![0] && k[1] < ks[i - 1]![1])) ? i : -1)).filter((i) => i >= 0);
        const inv = desc(keys);
        if (inv.length) {
          counts.inversionPages++;
          // the approved design puts ONE near miss on the fifth card; that card is the only descent in the page, and the
          // list without it is in level order. Anything else is a real inversion.
          const withoutSeed = desc(keys.filter((_, i) => i !== 4));
          const explained = inv.every((i) => i === 5) && !withoutSeed.length;
          if (explained) counts.seededNear++;
          else { counts.inversions++; push('2', 'a card ranked below the one above it', tag, `${inv.length} descents at [${inv.join(',')}], ready=${ready}, keys=[${keys.map((k) => k.join('/')).join(',')}]`, 'level order, at most the one seeded near miss on the fifth card', `seed ${s} ${meal}`); }
        }
      }
    }
    push('1', 'TOTALS', '300 fridges x 3 meals', JSON.stringify(counts), 'short=0 empty=0 repeats=0', 'seed 1..300');
    console.log('AUDIT1', JSON.stringify(counts));
  }, 300000);

  it('3: same inputs, same day, ten times: byte-identical answer', async () => {
    const picks = [{ id: 'chicken', name: 'فراخ' }, { id: 'rice', name: 'رز' }, { id: 'onion', name: 'بصل' }];
    const first = (await serve({ picks, mealType: 'dinner' })).out.map((x) => x.id).join(',');
    let diff = 0;
    for (let k = 0; k < 9; k++) if ((await serve({ picks, mealType: 'dinner' })).out.map((x) => x.id).join(',') !== first) diff++;
    push('3', 'ten identical calls', 'فراخ+رز+بصل · dinner', `${diff} of 9 differed`, '0 differ', 'repeat any');
    console.log('AUDIT3 diff', diff);
  }, 120000);

  it('4: healthy/quick/economical x 3 meals', async () => {
    const picks = [{ id: 'chicken', name: 'فراخ' }, { id: 'rice', name: 'رز' }, { id: 'onion', name: 'بصل' }, { id: 'tomato', name: 'طماطم' }];
    for (const f of ['healthy', 'quick', 'economical']) for (const meal of ['breakfast', 'lunch', 'dinner']) {
      const { out } = await serve({ picks, mealType: meal, preferences: { [f]: true } });
      const ready = out.filter((x) => x.additions === 0).length;
      const inv = out.filter((x, i) => i > 0 && x.additions > out[i - 1]!.additions).length;
      const bad = out.length < 5 || inv > 1;
      if (bad) push('4', `filter ${f}`, `${meal} · فراخ+رز+بصل+طماطم`, `${out.length} cards, ready ${ready}, inversions ${inv}`, '>= 5 cards, at most the seeded inversion', `${f} ${meal}`);
    }
    console.log('AUDIT4 done');
  }, 120000);

  it('5: the sixty-minute rule at 7am, 2pm, 8pm, 9pm, 11pm', async () => {
    const picks = [{ id: 'chicken', name: 'فراخ' }, { id: 'rice', name: 'رز' }, { id: 'onion', name: 'بصل' }, { id: 'potato', name: 'بطاطس' }, { id: 'tomato', name: 'طماطم' }];
    for (const [h, at] of [['7am', '07:00:00'], ['2pm', '14:00:00'], ['8pm', '20:00:00'], ['9pm', '21:00:00'], ['11pm', '23:00:00']] as const) {
      for (const meal of ['dinner', 'lunch']) {
        const { out } = await serve({ picks, mealType: meal, at: `2026-12-08T${at}+02:00` });
        const slow = out.filter((x) => (idx.get(x.id)?.min ?? 0) > 60).length;
        const want = meal === 'dinner' && (h === '8pm' || h === '9pm' || h === '11pm') ? 0 : -1;
        if (want === 0 && slow > 0) push('5', `slow dish at ${h}`, `${meal} · 5 picks`, `${slow} dishes over 60m`, '0', `${meal} ${h}`);
        else push('5', `info ${h}`, `${meal}`, `${out.length} cards, ${slow} over 60m`, meal === 'dinner' && h !== '7am' && h !== '2pm' ? '0' : 'any', `${meal} ${h}`);
      }
    }
    console.log('AUDIT5 done');
  }, 120000);

  it('6: empty KV key, corrupt value, first ever use', async () => {
    const picks = [{ id: 'chicken', name: 'فراخ' }, { id: 'rice', name: 'رز' }, { id: 'onion', name: 'بصل' }];
    const corrupt: KV = { get: async () => 'not json{', put: async () => {}, delete: async () => {} };
    const empty: KV = { get: async () => null, put: async () => {}, delete: async () => {} };
    for (const [name, kv] of [['corrupt value', corrupt], ['empty key', empty]] as const) {
      const { status, out } = await serve({ picks, mealType: 'dinner', kv });
      if (status !== 200 || out.length < 5) push('6', name, 'فراخ+رز+بصل', `status ${status}, ${out.length} cards`, '200 and >= 5 cards', name);
      else push('6', name, 'فراخ+رز+بصل', `status 200, ${out.length} cards`, '200 and >= 5 cards', name);
    }
    console.log('AUDIT6 done');
  }, 120000);

  it('7: exclusion - cooked three days running, rated, both', async () => {
    const picks = [{ id: 'chicken', name: 'فراخ' }, { id: 'rice', name: 'رز' }, { id: 'onion', name: 'بصل' }];
    const base = (await serve({ picks, mealType: 'dinner' })).out;
    const target = base[0]!.name;
    // the handler takes the exclusion from excludedRecipeNames (the app's cooked/rated list); three days running is the app's
    // own bookkeeping, so the audit checks the API honours the name it is given, and that a near-identical name is not matched.
    for (const [label, names] of [['cooked today', [target]], ['three days running', [target, target, target]], ['a different dish', ['طبق مش موجود خالص']]] as const) {
      const p = new StubProvider('stub', 'm', [() => { throw new Error('AI down'); }]);
      const r = await handleGenerate(postGenerate(validBody({ ingredients: picks, mealType: 'dinner', excludedRecipeNames: names })), env(memKv()), { providers: [p], libraryIndex: INDEX, libraryDishes: DISHES, now: () => Date.parse('2026-12-08T14:00:00+02:00') } as never);
      const j = (await r.clone().json().catch(() => ({}))) as { recipes?: { name: string }[] };
      const got = (j.recipes ?? []).map((x) => x.name);
      const want = label === 'a different dish' ? `«${target}» still leads` : `«${target}» is gone`;
      const ok = label === 'a different dish' ? got[0] === target : !got.includes(target);
      if (!ok) push('7', label, `dinner · فراخ+رز+بصل · exclude «${target}»`, got.slice(0, 3).join(' · '), want, label);
      else push('7', label, `dinner · فراخ+رز+بصل`, `${got.length} cards, target ${got.includes(target) ? 'present' : 'absent'}`, want, label);
    }
    console.log('AUDIT7 done');
  }, 120000);

  it('writes the file', () => {
    writeFileSync('/tmp/fuzz.json', JSON.stringify(rows, null, 1));
    console.log('FUZZROWS', rows.length);
    expect(rows.length).toBeGreaterThan(0);
  });
});
