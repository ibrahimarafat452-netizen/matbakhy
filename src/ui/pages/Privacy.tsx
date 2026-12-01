import { Smartphone } from 'lucide-react';
import { TopBar } from '../components/layout/TopBar';
import { S } from '../strings/ar';
export default function Privacy() {
  return (
    <div className="min-h-dvh pb-[150px]">
      <TopBar title={S.settings.privacy} />
      <div className="px-6 pt-4">
        <div className="mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-olive-100 text-olive"><Smartphone size={32} aria-hidden /></div>
        <h2 className="display text-[32px]">{S.settings.privacyTitle}</h2>
        <ul className="mt-6 space-y-4">{S.settings.privacyBody.map((t) => <li key={t} className="flex gap-3 text-lg leading-relaxed"><span className="mt-3 h-2 w-2 shrink-0 rounded-full bg-golden" aria-hidden />{t}</li>)}</ul>
      </div>
    </div>
  );
}
