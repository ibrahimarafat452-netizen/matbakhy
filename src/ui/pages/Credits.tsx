import { useEffect, useState } from 'react';
import { TopBar } from '../components/layout/TopBar';
import { Photo } from '../components/ui/Photo';
import { S } from '../strings/ar';

interface Credit { file: string; title: string; author: string; license: string; source: string }
export default function Credits() {
  const [list, setList] = useState<Credit[] | null>(null);
  useEffect(() => { fetch('/credits.json').then((r) => r.json()).then(setList).catch(() => setList([])); }, []);
  return (
    <div className="min-h-dvh pb-[150px]">
      <TopBar title={S.settings.credits} />
      <p className="px-6 pb-4 text-base leading-relaxed text-ink-soft">{S.settings.creditsText}</p>
      <ul className="space-y-3 px-6">
        {(list ?? []).map((c) => (
          <li key={c.file} className="flex items-center gap-4 rounded-card border border-line bg-surface p-3">
            <Photo src={`/${c.file}`} className="h-16 w-16 shrink-0 rounded-2xl" />
            <div className="min-w-0 flex-1 text-[15px] leading-snug">
              <p className="break-all font-bold" dir="ltr" style={{ textAlign: 'start' }}>{c.author || '—'}</p>
              <p className="text-ink-soft" dir="ltr" style={{ textAlign: 'start' }}>{c.license.replace(/\s*\(.*\)\s*$/, '')}</p>
              {/cropped|resized/i.test(c.license) && <p className="text-ink-soft">{S.settings.creditModified}</p>}
              <a href={c.source} target="_blank" rel="noreferrer noopener" className="inline-flex min-h-12 items-center font-medium text-olive underline">{S.settings.creditSource}</a>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
