import { useReducer, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, useToast } from '@/components/ui';
import {
  clearAllData,
  clearHistory,
  favoritesStore,
  historyStore,
  pantryItems,
  pantryStore,
  togglePantry,
  usualStore,
} from '@/services/storage';
import { t } from '@/lib/strings';
import { promptInstall, useInstallState } from '@/lib/pwa';

function Section({ title, hint, children, testId }: { title: string; hint?: string; children: React.ReactNode; testId?: string }) {
  return (
    <section aria-label={title} data-testid={testId} className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4">
      <div>
        <h2 className="text-lg font-bold text-text">{title}</h2>
        {hint && <p className="text-sm text-text-soft">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

/** Two-step destructive button: first click asks, second confirms. */
function ConfirmButton({ label, confirm, onConfirm, testId }: { label: string; confirm: string; onConfirm: () => void; testId?: string }) {
  const [armed, setArmed] = useState(false);
  if (armed) {
    return (
      <span className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-error">{confirm}</span>
        <Button variant="danger" data-testid={testId ? `${testId}-confirm` : undefined} onClick={() => { setArmed(false); onConfirm(); }}>
          {t.common.done}
        </Button>
        <Button variant="ghost" onClick={() => setArmed(false)}>
          {t.common.cancel}
        </Button>
      </span>
    );
  }
  return (
    <Button variant="danger" data-testid={testId} onClick={() => setArmed(true)}>
      {label}
    </Button>
  );
}

export default function Settings() {
  const [v, bump] = useReducer((n: number) => n + 1, 0);
  const toast = useToast();
  const installState = useInstallState();
  void v;
  const pantryOn = pantryStore.load();
  const usual = usualStore.load();
  const favCount = Object.keys(favoritesStore.load()).length;
  const historyCount = historyStore.load().length;

  return (
    <div className="flex flex-col gap-4 py-6">
      <h1 className="text-2xl font-bold">{t.settingsPage.title}</h1>

      <Section title={t.settingsPage.pantry} hint={t.settingsPage.pantryHint} testId="pantry-section">
        <div className="flex flex-wrap gap-2">
          {pantryItems().map((i) => {
            const on = pantryOn.includes(i.id);
            return (
              <button
                key={i.id}
                type="button"
                aria-pressed={on}
                aria-label={on ? t.settingsPage.pantryOn(i.nameAr) : t.settingsPage.pantryOff(i.nameAr)}
                data-testid={`pantry-${i.id}`}
                onClick={() => {
                  togglePantry(i.id);
                  bump();
                }}
                className={`min-h-11 rounded-full border px-4 font-semibold transition-colors ${
                  on ? 'border-primary bg-herb-tint text-herb-ink' : 'border-border bg-surface text-text-soft line-through'
                }`}
              >
                {i.nameAr}
              </button>
            );
          })}
        </div>
      </Section>

      <Section title={t.settingsPage.usual} hint={t.settingsPage.usualHint} testId="usual-section">
        {usual.length ? (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap gap-2">
              {usual.map((u) => (
                <span key={u.id} className="rounded-full bg-herb-tint px-3 py-1 text-sm font-semibold text-herb-ink">
                  {u.nameAr}
                </span>
              ))}
            </div>
            <div>
              <Button
                variant="secondary"
                data-testid="usual-clear"
                onClick={() => {
                  usualStore.save([]);
                  toast(t.settingsPage.usualClearedToast, 'success');
                  bump();
                }}
              >
                {t.settingsPage.usualClear}
              </Button>
            </div>
          </div>
        ) : (
          <p className="text-sm text-text-soft">{t.settingsPage.usualEmpty}</p>
        )}
      </Section>

      <Section title={t.settingsPage.data} testId="data-section">
        <p className="text-sm text-text-soft">
          {t.settingsPage.favCount(favCount)} • {t.settingsPage.historyCount(historyCount)}
        </p>
        <ConfirmButton
          label={t.settingsPage.clearHistory}
          confirm={t.historyPage.clearConfirm}
          testId="settings-clear-history"
          onConfirm={() => {
            clearHistory();
            toast(t.settingsPage.historyClearedToast, 'success');
            bump();
          }}
        />
        <div className="border-t border-border pt-3">
          <p className="mb-2 text-sm text-text-soft">{t.settingsPage.clearAllHint}</p>
          <ConfirmButton
            label={t.settingsPage.clearAll}
            confirm={t.settingsPage.clearAllConfirm}
            testId="settings-clear-all"
            onConfirm={() => {
              clearAllData();
              toast(t.settingsPage.clearedAllToast, 'success');
              bump();
            }}
          />
        </div>
      </Section>

      <Section title={t.settingsPage.install} hint={t.settingsPage.installHint} testId="install-section">
        {installState === 'native' ? (
          <Button variant="secondary" data-testid="install-btn" onClick={() => void promptInstall()}>
            {t.settingsPage.installBtn}
          </Button>
        ) : (
          <p className="text-sm text-text-soft" data-testid="install-note">
            {installState === 'ios'
              ? t.settingsPage.installIos
              : installState === 'installed'
                ? t.settingsPage.installInstalled
                : t.settingsPage.installUnavailable}
          </p>
        )}
      </Section>

      <Section title={t.settingsPage.privacy} hint={t.settingsPage.privacyHint}>
        <Link to="/privacy" className="font-semibold text-primary underline underline-offset-4" data-testid="privacy-link">
          {t.settingsPage.privacy}
        </Link>
      </Section>

      <Section title={t.settingsPage.about}>
        <p className="text-sm text-text-soft">
          {t.appName} — {t.tagline}
        </p>
        <p className="text-sm text-text-soft">{t.credit}</p>
      </Section>
    </div>
  );
}
