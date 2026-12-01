import { t } from '@/lib/strings';

/** Truthful privacy text: what stays on the device, what is sent and to whom. No accounts exist. */
export default function Privacy() {
  return (
    <div className="flex flex-col gap-5 py-6">
      <h1 className="text-2xl font-bold">{t.privacyPage.title}</h1>
      {t.privacyPage.sections.map((s) => (
        <section key={s.h} aria-label={s.h} className="flex flex-col gap-1">
          <h2 className="text-lg font-bold text-text">{s.h}</h2>
          <p className="leading-7 text-text-soft">{s.p}</p>
        </section>
      ))}
    </div>
  );
}
