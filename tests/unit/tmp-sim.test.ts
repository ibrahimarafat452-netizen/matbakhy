import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { describe, it } from 'vitest';
import { handleGenerate } from '../../functions/_lib/handler';
import { memKv } from '../helpers/kv';
import { StubProvider, validBody, postGenerate } from '../helpers/stubs';
import type { LibraryIndexEntry } from '../../src/contract/library';

const read = (p: string) => readFileSync(p, 'utf8');
const RAW = JSON.parse(read('public/library/index.json')) as LibraryIndexEntry[];
const TAGS0 = JSON.parse(read('public/library/tags.json')) as { id: string; pg?: number; min?: number }[];
const T0 = new Map(TAGS0.map((t) => [t.id, t]));
const INDEX = RAW.map((e) => ({ ...e, pg: T0.get(e.id)?.pg, min: T0.get(e.id)?.min }));
const DISHES: Record<string, unknown> = Object.fromEntries(readdirSync('public/library/dish').map((f) => [f.replace(/\.json$/, ''), JSON.parse(read(`public/library/dish/${f}`))]));

const A = {
  lunch: ['فراخ', 'طماطم', 'بصل', 'فلفل', 'بتنجان', 'جزر', 'كوسة', 'رز', 'عيش', 'مكرونة', 'لبن'],
  breakfast: ['بيض', 'طماطم', 'بصل', 'جبنة بيضاء', 'عيش', 'فول', 'زيتون', 'شاي'],
  dinner: ['بطاطس', 'بيض', 'جبنة', 'خيار', 'طماطم', 'عيش', 'لبن'],
};
const B: Record<string, string[][]> = {
  lunch: [['فراخ', 'بصل', 'طماطم', 'رز'], ['لحمة', 'بطاطس', 'جزر', 'بصل'], ['كبدة', 'فلفل', 'بصل', 'عيش'], ['سمك', 'ليمون', 'ثوم', 'رز'], ['بيض', 'جبنة', 'طماطم', 'عيش'], ['عدس', 'بصل', 'جزر', 'عيش'], ['مكرونة', 'لحمة مفرومة', 'طماطم', 'بصل']],
  breakfast: [['بيض', 'عيش', 'جبنة بيضاء'], ['فول', 'عيش', 'زيتون', 'طماطم'], ['بيض', 'طماطم', 'بصل'], ['جبنة بيضاء', 'خيار', 'عيش'], ['فول', 'بيض', 'زيت', 'شاي'], ['عيش', 'لبن', 'جبنة'], ['بيض', 'بصل', 'فلفل']],
  dinner: [['بطاطس', 'بيض', 'عيش'], ['جبنة', 'خيار', 'طماطم'], ['بطاطس', 'بصل', 'طماطم'], ['بيض', 'جبنة', 'عيش'], ['كوسة', 'بصل', 'طماطم'], ['بطاطس', 'جبنة', 'خيار'], ['فول', 'عيش', 'زيتون']],
};
const DAYS = ['2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14'];
const TIMES: Record<string, string> = { breakfast: '08:30:00', lunch: '14:00:00', dinner: '19:00:00' };

async function serve(ings: string[], mealType: string, at: string, kv: ReturnType<typeof memKv>) {
  const p = new StubProvider('stub', 'm', [() => { throw new Error('AI down'); }]);
  const r = await handleGenerate(postGenerate(validBody({ ingredients: ings.map((name) => ({ name })), mealType })), { APP_ENV: 'test', DEVICE_SECRET: 's', IP_SALT: 'i', ALLOWED_ORIGIN: 'https://loqma.pages.dev', QUOTA_KV: kv, LIBRARY_ENABLED: '1', LIBRARY_MULTI: '1' }, { providers: [p], libraryIndex: INDEX, libraryDishes: DISHES, now: () => Date.parse(at) } as never);
  const j = (await r.clone().json().catch(() => ({}))) as { recipes?: { id: string; name: string; optionalAdditions?: string[] }[] };
  return j.recipes ?? [];
}

describe('sim', () => {
  it('seven days, two personas, three meals', async () => {
    const rows: string[] = [];
    for (const persona of ['A', 'B'] as const) {
      const kv = memKv();
      for (const meal of ['breakfast', 'lunch', 'dinner'] as const) {
        let prev: string[] = [];
        const seen: Record<string, number> = {};
        for (let d = 0; d < 7; d++) {
          const ings = persona === 'A' ? A[meal] : B[meal]![d]!;
          const out = await serve(ings, meal, `${DAYS[d]}T${TIMES[meal]}+02:00`, kv);
          const five = out.slice(0, 5);
          const names = five.map((r) => r.name);
          for (const n of names) seen[n] = (seen[n] ?? 0) + 1;
          const ready = five.filter((r) => (r.optionalAdditions ?? []).length === 0).length;
          const repeat = names.filter((n) => prev.includes(n)).length;
          rows.push([persona, meal, `d${d + 1}`, `${names.length}`, `${ready}/${5 - ready}`, `${repeat}`, names.join(' · ')].join(' | '));
          prev = names;
        }
        const every = Object.entries(seen).filter(([, n]) => n === 7).map(([n]) => n);
        rows.push([persona, meal, 'ALL7', '', '', '', every.length ? every.join(' · ') : '(none)'].join(' | '));
      }
    }
    writeFileSync('/tmp/sim.txt', rows.join('\n'));
    console.log('SIMDONE', rows.length);
  }, 300000);
});
