import { TimePick12 } from './TimePick12';
import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { setPrefs, usePrefs, type FontSize } from './prefs';
import { hasArabicVoice, voicesReady } from './sound';
import { removeCustom, useCustom } from './customStore';
import { U } from './copy';
import { disableReminder, enableReminder, MEALS, previewReminder, quietPick, readReminder, saveReminder, type Meal, type Reminder } from '@/lib/reminder';
import { cuesFor, pickCue } from '@/lib/reminderCopy';
import { cairoNow } from '@/lib/reminder';
import { pushIsLive } from '@/lib/pushClient';

function Switch({ label, hint, on, onChange, warn, disabled }: { label: string; hint: string; on: boolean; onChange: (v: boolean) => void; warn?: string; disabled?: boolean }) {
  return (
    <div className="flex min-h-14 items-center gap-3 border-b border-line px-4 py-2 last:border-0">
      <div className="flex-1"><p className="text-base font-medium">{label}</p><p className="text-sm text-ink-soft">{warn ?? hint}</p></div>
      <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)}
        className={`touch relative h-9 w-16 shrink-0 rounded-full border-[3px] transition-colors ${on ? 'border-[#7a3d12] bg-[#B5662A]' : 'border-[#B4781F] bg-[#E8D3A8]'}${disabled ? ' opacity-50' : ''}`}>
        <span className={`absolute top-[1px] h-6 w-6 rounded-full border-2 shadow transition-all ${on ? 'start-[1px] border-[#7a3d12] bg-[#FFF3D6]' : 'start-[1.9rem] border-[#B4781F] bg-[#9A6A2A]'}`} />
        <span className="sr-only">{on ? U.settings.on : U.settings.off}</span>
      </button>
    </div>
  );
}

/** Settings sections added by UX pass 2: sound, motion, text size, and the ingredients the visitor added by hand. */
export function Ux2Settings() {
  const p = usePrefs();
  const custom = useCustom();
  const [ar, setAr] = useState(() => hasArabicVoice());
  useEffect(() => voicesReady(() => setAr(hasArabicVoice())), []);
  const [rem, setRem] = useState(readReminder);
  const [live, setLive] = useState(false);
  useEffect(() => { let a = true; void pushIsLive().then((v) => { if (a) setLive(v); }); return () => { a = false; }; }, []);
  /** Three curiosity variants per meal. No dish is named, so the line is true for any fridge. */
  const withHooks = (base: Reminder): Reminder => ({
    ...base,
    hooks: { breakfast: cuesFor('breakfast'), lunch: cuesFor('lunch'), dinner: cuesFor('dinner') },
  });
  const [note, setNote] = useState<string | null>(null);
  const store = (next: typeof rem) => { setRem(next); saveReminder(next); };
  const toggleReminder = async (on: boolean) => {
    setNote(null);
    if (!on) { store({ ...rem, enabled: false }); await disableReminder({ ...rem, enabled: false }); return; }
    const next = withHooks({ ...rem, enabled: true });
    const res = await enableReminder(next);
    if (res === 'notsaved') { store({ ...rem, enabled: false }); setNote(U.reminder.notsaved); return; }
    if (res !== 'ok') { setNote(res === 'denied' ? U.reminder.denied : U.reminder.unsupported); return; }
    store(next);
  };
  const pickTime = async (m: Meal, t: string) => {
    // A pick inside quiet hours would be stored and never sent: refuse it here and say why, so the picker never lies.
    if (quietPick(t)) { setNote(U.reminder.quiet); return; }
    setNote(null);
    const next = withHooks({ ...rem, times: { ...rem.times, [m]: t } });
    store(next);
    if (next.enabled) {
      const res = await enableReminder(next);
      // the picker must not keep looking set when the server refused the time
      if (res === 'notsaved') { store(rem); setNote(U.reminder.notsaved); }
    }
  };
  /** «جرّب الإشعار»: the meal whose time is next, so the preview shows a line he would really get. */
  const nextMeal = (): Meal => {
    const now = cairoNow().minutes;
    const mins = (m: Meal) => { const [h, mi] = (rem.times[m] ?? '00:00').split(':').map(Number); return (h ?? 0) * 60 + (mi ?? 0); };
    return MEALS.find((m) => mins(m) >= now) ?? MEALS[MEALS.length - 1]!;
  };
  const tryCue = async () => {
    setNote(null);
    const ready = rem.hooks ? rem : withHooks(rem);
    const meal = nextMeal();
    const cue = pickCue(ready.hooks?.[meal] ?? [], cairoNow().day) ?? { title: ready.title ?? '', body: ready.body ?? '' };
    const res = await previewReminder(cue);
    if (res !== 'ok') setNote(res === 'denied' ? U.reminder.denied : U.reminder.unsupported);
  };
  const meals: Meal[] = ['breakfast', 'lunch', 'dinner'];
  const fonts: { id: FontSize; label: string }[] = [{ id: 'm', label: U.settings.fontM }, { id: 'l', label: U.settings.fontL }, { id: 'xl', label: U.settings.fontXL }];
  return (
    <>
      <section aria-labelledby="u-snd"><h2 id="u-snd" className="section-title mb-2">{U.settings.sound}</h2>
        <div className="overflow-hidden rounded-card border border-line bg-surface">
          <Switch label={U.settings.voice} hint={U.settings.voiceHint} on={ar && p.voice} disabled={!ar} onChange={(v) => setPrefs({ voice: v })} warn={!ar ? U.settings.noArabicVoice : undefined} />
          <Switch label={U.settings.sfx} hint={U.settings.sfxHint} on={p.sfx} onChange={(v) => setPrefs({ sfx: v })} />
        </div>
      </section>
      <section aria-labelledby="u-mot"><h2 id="u-mot" className="section-title mb-2">{U.settings.motion}</h2>
        <div className="overflow-hidden rounded-card border border-line bg-surface">
          <Switch label={U.settings.reduce} hint={U.settings.reduceHint} on={p.reduceMotion} onChange={(v) => setPrefs({ reduceMotion: v })} />
        </div>
      </section>
      {live && <section aria-labelledby="u-rem"><h2 id="u-rem" className="section-title mb-2">{U.reminder.title}</h2>
        <div className="overflow-hidden rounded-card border border-line bg-surface">
          <Switch label={U.reminder.toggle} hint={U.reminder.hint} on={rem.enabled} onChange={(v) => void toggleReminder(v)} />
        </div>
        {rem.enabled && (
          <div className="mt-2 rounded-card border border-line bg-surface p-4">
            <div className="flex flex-col gap-1">
              {meals.map((m) => (
                <div key={m} className="flex min-h-12 flex-wrap items-center justify-between gap-x-3 gap-y-1">
                  <span className="text-base font-medium">{U.reminder.meals[m]}</span>
                  <TimePick12 value={rem.times[m]} label={`${U.reminder.timeLabel} — ${U.reminder.meals[m]}`} onChange={(t) => void pickTime(m, t)} />
                </div>
              ))}
            </div>
            {note && <p role="status" className="mt-2 px-1 text-sm font-bold leading-relaxed text-ink-soft">{note}</p>}
            <button type="button" onClick={() => void tryCue()}
              className="touch mt-3 flex min-h-12 w-full items-center justify-center rounded-full border-2 border-[#B4781F]/70 bg-surface px-4 text-base font-medium">{U.reminder.try}</button>
            <p className="mt-1 text-center text-sm text-ink-soft">{U.reminder.tryHint}</p>
          </div>
        )}
        {note && !rem.enabled ? <p role="status" className="mt-2 px-1 text-sm font-bold leading-relaxed text-ink-soft">{note}</p> : <p className="mt-2 px-1 text-sm leading-relaxed text-ink-soft">{U.reminder.ios}</p>}
        {rem.enabled && <p className="mt-1 px-1 text-sm leading-relaxed text-ink-soft">{U.reminder.rounding}</p>}
      </section>}
      <section aria-labelledby="u-fnt"><h2 id="u-fnt" className="section-title mb-2">{U.settings.font}</h2>
        <div className="flex gap-2" role="radiogroup" aria-label={U.settings.font}>
          {fonts.map((f) => (
            <button key={f.id} type="button" role="radio" aria-checked={p.font === f.id} onClick={() => setPrefs({ font: f.id })}
              className={`touch h-12 flex-1 rounded-full border-2 px-4 text-base font-medium ${p.font === f.id ? 'border-olive bg-olive text-cream' : 'border-[#B4781F]/70 bg-surface'}`}>{f.label}</button>
          ))}
        </div>
      </section>
      <section aria-labelledby="u-mine"><h2 id="u-mine" className="section-title mb-1">{U.settings.mine}</h2>
        <p className="mb-3 text-base text-ink-soft">{U.settings.mineHint}</p>
        <h3 className="mb-2 text-base font-bold">{U.settings.custom}</h3>
        {custom.length === 0 ? <p className="text-base text-ink-soft">{U.settings.customEmpty}</p> : (
          <ul className="flex flex-wrap gap-2">{custom.map((c) => <li key={c.id}><button type="button" onClick={() => removeCustom(c.id)} aria-label={`${U.settings.remove} ${c.nameAr}`} className="touch inline-flex h-12 items-center gap-2 rounded-full bg-olive-100 ps-4 pe-3 text-base font-medium text-olive">{c.nameAr}<X size={16} aria-hidden /></button></li>)}</ul>
        )}
      </section>
    </>
  );
}
