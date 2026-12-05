import { useEffect, useState } from 'react';
import { TopBar } from '../components/layout/TopBar';
import { Photo } from '../components/ui/Photo';
import { S } from '../strings/ar';

interface Credit { file: string; title: string; author: string; license: string; source: string }
export default function Credits() {
  const [list, setList] = useState<Credit[] | null>(null);
  const [broken, setBroken] = useState(false);
  useEffect(() => {
    fetch('/credits.json')
      .then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
      .then((d: unknown) => {
        // Fail loudly: a malformed credits.json must show an error, not an empty page.
        if (!Array.isArray(d) || d.length === 0 || !d.every((c) => c && typeof c.file === 'string' && typeof c.author === 'string' && typeof c.license === 'string' && typeof c.source === 'string')) throw new Error('bad credits.json');
        setList(d);
      })
      .catch(() => setBroken(true));
  }, []);
  return (
    <div className="min-h-dvh pb-[150px]">
      <TopBar title={S.settings.credits} />
      <p className="px-6 pb-4 text-base leading-relaxed text-ink-soft">{S.settings.creditsText}</p>
      {broken && <p role="alert" className="mx-6 mb-4 rounded-card border border-line bg-surface p-4 text-base text-ink">{S.settings.creditsError}</p>}
      <ul className="space-y-3 px-6">
        {(list ?? []).map((c) => (
          <li key={c.file} className="flex items-center gap-4 rounded-card border border-line bg-surface p-3">
            <Photo src={`/${c.file}`} className="h-16 w-16 shrink-0 rounded-2xl" />
            {/* QA 2026-12-05: name, licence and link were on two alignments inside one card (Latin lines start, the
                Arabic link flush right). One block, flush left, for every card. */}
            <div className="min-w-0 flex-1 text-[15px] leading-snug" style={{ textAlign: 'left' }}>
              <p className="break-all font-bold" dir="ltr">{c.author || 'مش معروف'}</p>
              <p className="text-ink-soft" dir="ltr">{c.license.replace(/\s*\(.*\)\s*$/, '')}</p>
              {/cropped|resized/i.test(c.license) && <p className="text-ink-soft">{S.settings.creditModified}</p>}
              <a href={c.source} target="_blank" rel="noreferrer noopener" className="inline-flex min-h-12 items-center font-medium text-olive underline">{S.settings.creditSource}</a>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
