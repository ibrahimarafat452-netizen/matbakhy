import { describe, expect, it } from 'vitest';
import { clearOldPhotos, readDaftar, recordCooked, savePhotoFreeingSpace, setPhoto, setThumb, stampDate, weekDishId } from '../../src/ui/components/daftar/daftarStore';

const mk = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } }; };
const D = 24 * 60 * 60 * 1000;
describe('daftar store', () => {
  it('counts cooks, first-time is count 1, newest first', () => {
    const s = mk(); const t = Date.UTC(2026, 11, 2, 10);
    expect(recordCooked({ id: 'a', name: 'كشري', img: '/x.webp' }, t, s).count).toBe(1);
    recordCooked({ id: 'b', name: 'مسقعة', img: '/y.webp' }, t + 1000, s);
    expect(recordCooked({ id: 'a', name: 'كشري', img: '/x.webp' }, t + 2000, s).count).toBe(2);
    expect(readDaftar(s).map((e) => e.id)).toEqual(['a', 'b']);
  });
  it('thumb toggles and persists', () => {
    const s = mk(); recordCooked({ id: 'a', name: 'n', img: 'i' }, 1, s);
    expect(setThumb('a', -1, s)[0]!.thumb).toBe(-1);
    expect(readDaftar(s)[0]!.thumb).toBe(-1);
  });
  it('dish of the week needs 2+ cooks in 7 days', () => {
    const s = mk(); const now = Date.UTC(2026, 11, 2, 10);
    recordCooked({ id: 'a', name: 'a', img: 'i' }, now - 9 * D, s); recordCooked({ id: 'a', name: 'a', img: 'i' }, now - 8 * D, s);
    recordCooked({ id: 'b', name: 'b', img: 'i' }, now - D, s);
    expect(weekDishId(readDaftar(s), now)).toBeNull();
    recordCooked({ id: 'b', name: 'b', img: 'i' }, now - 1000, s);
    expect(weekDishId(readDaftar(s), now)).toBe('b');
  });
  it('stamp date uses latin digits', () => { expect(stampDate(new Date(2026, 11, 2).getTime())).toBe('2 ديسمبر'); });
  it('survives corrupt storage', () => { const s = mk(); s.setItem('matbakhy:daftar:v1', '{nope'); expect(readDaftar(s)).toEqual([]); });
});

describe('cooked photos', () => {
  it('never deletes another dish photo to make room: it reports full instead', () => {
    let cap = 400; const m = new Map<string, string>();
    const s = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { if (v.length > cap) throw new Error('quota'); m.set(k, v); } };
    recordCooked({ id: 'a', name: 'كشري', img: '/x.webp' }, 1, s);
    recordCooked({ id: 'b', name: 'مسقعة', img: '/y.webp' }, 2, s);
    expect(setPhoto('a', 'data:image/webp;base64,AAA', s)).toBe('ok');
    cap = 1;
    expect(setPhoto('b', 'data:image/webp;base64,BBB', s)).toBe('full');
    cap = 400;
    expect(readDaftar(s).find((e) => e.id === 'a')?.photo).toBe('data:image/webp;base64,AAA');
  });
  it('frees old photos only when asked, and keeps every entry', () => {
    const s = mk();
    recordCooked({ id: 'a', name: 'كشري', img: '/x.webp' }, 1, s);
    recordCooked({ id: 'b', name: 'مسقعة', img: '/y.webp' }, 2, s);
    setPhoto('a', 'data:image/webp;base64,AAA', s);
    expect(clearOldPhotos('b', s)).toBe(1);
    const list = readDaftar(s);
    expect(list.map((e) => e.id).sort()).toEqual(['a', 'b']);
    expect(list.find((e) => e.id === 'a')?.photo).toBeUndefined();
  });
  it('frees the OLDEST photos first and retries the save, reporting how many went', () => {
    const m = new Map<string, string>(); let cap = 100000;
    const s = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { if (v.length > cap) throw new Error('quota'); m.set(k, v); } };
    recordCooked({ id: 'old', name: 'كشري', img: '/x.webp' }, 1, s);
    recordCooked({ id: 'mid', name: 'مسقعة', img: '/y.webp' }, 2, s);
    recordCooked({ id: 'new', name: 'ملوخية', img: '/z.webp' }, 3, s);
    setPhoto('old', 'data:image/webp;base64,' + 'A'.repeat(60), s);
    setPhoto('mid', 'data:image/webp;base64,' + 'B'.repeat(60), s);
    cap = (m.get('matbakhy:daftar:v1') ?? '').length + 40; // one more photo does not fit
    const r = savePhotoFreeingSpace('new', 'data:image/webp;base64,' + 'C'.repeat(60), s);
    expect(r.result).toBe('ok');
    expect(r.removed).toBe(1); // the oldest went, the newer one stayed
    const list = readDaftar(s);
    expect(list.find((e) => e.id === 'old')?.photo).toBeUndefined();
    expect(list.find((e) => e.id === 'mid')?.photo).toBeTruthy();
    expect(list.find((e) => e.id === 'new')?.photo).toBeTruthy();
    expect(list.length).toBe(3); // entries are never deleted
  });
  it('a dish that is not in the daftar gets missing', () => {
    expect(setPhoto('nope', 'data:image/webp;base64,AAA', mk())).toBe('missing');
  });
});
