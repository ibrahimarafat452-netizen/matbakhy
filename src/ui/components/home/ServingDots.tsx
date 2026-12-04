import { useState } from 'react';

/** 12 dots, `value` of them filled. The dot that just changed pops (scale 1 > 1.5 > 1, spring). Colors come from tokens. */
export function ServingDots({ value, max = 12 }: { value: number; max?: number }) {
  const [prev, setPrev] = useState(value);
  const [flip, setFlip] = useState({ i: -1, t: 0 });
  if (value !== prev) { setPrev(value); setFlip((f) => ({ i: value > prev ? value - 1 : value, t: f.t + 1 })); }
  const changed = flip.i;
  return (
    <div className="flex max-w-[168px] flex-wrap justify-center gap-1.5" aria-hidden>
      {Array.from({ length: max }, (_, i) => {
        const on = i < value;
        return (
          <span key={i === changed ? `${i}-${flip.t}` : i}
            className={`h-5 w-5 rounded-full border transition-[background-color,border-color,transform] duration-200 ${on ? 'border-olive bg-olive' : 'scale-[.85] border-line bg-cream-200'} ${i === changed ? 'm-dot-pop' : ''}`}
            style={{ transitionDelay: on ? `${i * 12}ms` : '0ms' }} />
        );
      })}
    </div>
  );
}
