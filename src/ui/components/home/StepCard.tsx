import type { ReactNode } from 'react';
import { MascotCue } from '../mascot/MascotCue';
import type { MascotMomentName } from '../mascot/config';

/** A numbered choice step on Home (STEPS-SPEC): own card, saffron number badge, green title, one guide line, and the mascot's hint (once, on first view)
    in the gap above the card at the end side, so it never covers content. The title keeps the id the page and tests use. */
export function StepCard({ n, id, title, guide, extra, cue, className = '', children }: { n: number; id: string; title: ReactNode; guide: string; extra?: ReactNode; cue: MascotMomentName; className?: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className={`relative rounded-[20px] border border-line/40 bg-surface p-5 shadow-[0_2px_10px_rgba(60,40,10,0.06)] ${className}`}>
      <MascotCue moment={cue} inView inline className="absolute -top-[52px] end-4 z-10" />
      <header className="mb-4">
        <div className="flex items-center gap-3">
          <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-golden text-lg font-black text-goldink">{n}</span>
          <h2 id={id} className="min-w-0 flex-1 text-xl font-black leading-tight text-olive">{title}</h2>
          {extra}
        </div>
        <p className="mt-2 text-[13px] font-medium leading-snug text-ink-soft">{guide}</p>
      </header>
      {children}
    </section>
  );
}
