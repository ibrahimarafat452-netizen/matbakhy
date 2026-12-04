import { ChevronRight, Clock, Download, Heart, Info, Trash2, X } from 'lucide-react';
import { UX2, WORLD } from '../components/world/worldFlag';
import { Ux2Settings } from '../components/ux2/Ux2Settings';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { TopBar } from '../components/layout/TopBar';
import { ToggleChip } from '../components/ui/Chip';
import { ConfirmDialog } from '../components/ui/Dialog';
import { useSettings } from '../hooks/useSettings';
import { useStore, type DevScreen, type ViewState } from '../app/store';
import { CATALOG } from '../mock/ingredients';
import { S } from '../strings/ar';
import { USING_MOCK } from '../mock/flag';

function Row({ icon: I, label, to, onClick }: { icon: typeof Info; label: string; to?: string; onClick?: () => void }) {
  const inner = <><I size={20} aria-hidden className="text-olive" /><span className="flex-1 text-base font-medium">{label}</span><ChevronRight size={18} aria-hidden className="text-ink-soft" /></>;
  const cls = 'touch flex min-h-14 w-full items-center gap-3 border-b border-line px-4 text-start last:border-0';
  return to ? <Link to={to} className={cls}>{inner}</Link> : <button type="button" onClick={onClick} className={cls}>{inner}</button>;
}
export default function Settings() {
  const s = useSettings();
  const { pushToast } = useStore();
  const [clear, setClear] = useState(false);
  const [taps, setTaps] = useState(0);
  const [staples, setStaples] = useState(false);
  const [about, setAbout] = useState(false);
  const [install, setInstall] = useState(false);
  const devShown = USING_MOCK && taps >= 5;
  const screens = Object.keys(S.settings.devScreens) as DevScreen[];
  return (
    <div className="min-h-dvh pb-16">
      <TopBar title={S.settings.title} />
      <div className="space-y-8 px-6 pt-2">
        {WORLD && (
          <section className="overflow-hidden rounded-card border border-line bg-surface" aria-label="أكلاتي">
            <Row icon={Heart} label={S.nav.favorites} to="/favorites" />
            <Row icon={Clock} label={S.nav.history} to="/history" />
          </section>
        )}
        {UX2 && <Ux2Settings />}
        <section aria-labelledby="us"><h2 id="us" className="section-title">{S.settings.usual}</h2><p className="mb-3 mt-1 text-base text-ink-soft">{S.settings.usualHint}</p>
          <div className="flex flex-wrap gap-2">{CATALOG.map((c) => <ToggleChip key={c.id} selected={s.usual.includes(c.id)} onClick={() => s.toggleUsual(c.id)}>{c.nameAr}</ToggleChip>)}</div>
        </section>
        <section className="overflow-hidden rounded-card border border-line bg-surface" aria-label="المزيد">
          <Row icon={Download} label={S.settings.install} onClick={() => setInstall((x) => !x)} />
          {install && <p className="border-b border-line px-4 py-3 text-base leading-relaxed text-ink-soft">{S.settings.installText}</p>}
          <Row icon={Info} label={S.settings.about} onClick={() => setAbout((x) => !x)} />
          {about && <div className="space-y-2 border-b border-line px-4 py-3 text-base leading-relaxed text-ink-soft"><p>{USING_MOCK ? S.settings.aboutBodyDemo : S.settings.aboutBody}</p><p className="text-ink">{S.app.credit}</p></div>}
          <Row icon={Trash2} label={S.settings.clear} onClick={() => setClear(true)} />
        </section>
        {/* Owner 2026-12-02: the pantry chips section is gone; a small text link at the very bottom opens
            a remove-only editor for the default staples (the 19 pantry items of catalog v4). */}
        <button type="button" onClick={() => setStaples((x) => !x)} aria-expanded={staples} className="touch mx-auto block text-sm text-ink-soft underline underline-offset-4">{S.settings.editStaples}</button>
        {staples && (
          <section aria-labelledby="pn"><h2 id="pn" className="sr-only">{S.settings.pantry}</h2><p className="mb-3 mt-1 text-base text-ink-soft">{S.settings.pantryHint}</p>
            <ul className="flex flex-wrap gap-2">{s.pantry.map((p) => <li key={p}><button type="button" onClick={() => s.removePantry(p)} aria-label={`${S.common.delete} ${p}`} className="touch inline-flex h-12 items-center gap-2 rounded-full bg-olive-100 ps-4 pe-3 text-base font-medium text-olive">{p}<X size={16} aria-hidden /></button></li>)}</ul>
          </section>
        )}
        <button type="button" onClick={() => setTaps((t) => t + 1)} className="touch mx-auto block text-base text-ink-soft">{S.app.name} · {S.settings.version} 0.1</button>
        {devShown && (
          <section aria-labelledby="dv" className="rounded-card border-2 border-dashed border-golden-600 p-4"><h2 id="dv" className="section-title">{S.settings.dev}</h2><p className="mb-3 text-base text-ink-soft">{S.settings.devHint}</p>
            {screens.map((k) => (
              <div key={k} className="mb-3"><p className="mb-1 text-base font-bold">{S.settings.devScreens[k]}</p>
                <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={S.settings.devScreens[k]}>{(Object.keys(S.settings.devStates) as ViewState[]).map((st) => <button key={st} type="button" role="radio" aria-checked={s.dev[k] === st} onClick={() => s.setDev(k, st)} className={`touch h-12 rounded-full border-2 px-4 text-base ${s.dev[k] === st ? 'border-olive bg-olive text-cream' : 'border-line bg-surface'}`}>{S.settings.devStates[st]}</button>)}</div>
              </div>
            ))}
          </section>
        )}
      </div>
      <ConfirmDialog open={clear} title={S.settings.clearTitle} text={S.settings.clearText} confirmLabel={S.common.delete} danger onConfirm={() => { s.clearAll(); pushToast(S.settings.cleared); }} onClose={() => setClear(false)} />
    </div>
  );
}
