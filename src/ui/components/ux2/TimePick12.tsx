/** 12-hour time picker with ص/م (main 2026-12-03 9:24). The stored value stays 'HH:MM' (24h) so the reminder logic and the worker are untouched. */
const HOURS = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const MINUTES = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];
const pad = (n: number) => String(n).padStart(2, '0');
export function split12(v: string): { h12: number; m: number; pm: boolean } {
  const [hs, ms] = String(v).split(':');
  const h = Math.min(23, Math.max(0, Number(hs) || 0));
  return { h12: h % 12 === 0 ? 12 : h % 12, m: Math.min(59, Math.max(0, Number(ms) || 0)), pm: h >= 12 };
}
export function join24(h12: number, m: number, pm: boolean): string {
  return `${pad((h12 % 12) + (pm ? 12 : 0))}:${pad(m)}`;
}
const sel = 'touch h-12 rounded-full border-2 border-[#B4781F]/70 bg-surface px-2 text-base';
export function TimePick12({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  const { h12, m, pm } = split12(value);
  const mins = MINUTES.includes(m) ? MINUTES : [...MINUTES, m].sort((a, b) => a - b);
  return (
    <span role="group" aria-label={label} className="inline-flex flex-wrap items-center gap-1" dir="rtl">
      <select aria-label={`${label}: الساعة`} value={h12} onChange={(e) => onChange(join24(Number(e.target.value), m, pm))} className={sel}>
        {HOURS.map((h) => <option key={h} value={h}>{h}</option>)}
      </select>
      <span aria-hidden>:</span>
      <select aria-label={`${label}: الدقيقة`} value={m} onChange={(e) => onChange(join24(h12, Number(e.target.value), pm))} className={sel}>
        {mins.map((x) => <option key={x} value={x}>{pad(x)}</option>)}
      </select>
      <select aria-label={`${label}: ص أو م`} value={pm ? 'pm' : 'am'} onChange={(e) => onChange(join24(h12, m, e.target.value === 'pm'))} className={sel}>
        <option value="am">ص</option><option value="pm">م</option>
      </select>
    </span>
  );
}
