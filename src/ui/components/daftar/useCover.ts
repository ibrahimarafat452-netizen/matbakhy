import { useEffect, useRef, useState } from 'react';

/** Cover-mapping of a W x H art onto the stage element's own box (the app column caps at 430px, so never the window). */
export function useCover(iw: number, ih: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [g, setG] = useState({ s: 1, ox: 0, oy: 0 });
  useEffect(() => {
    const measure = () => {
      const el = ref.current; if (!el) return;
      const vw = el.clientWidth || window.innerWidth, vh = el.clientHeight || window.innerHeight;
      const s = Math.max(vw / iw, vh / ih);
      setG({ s, ox: (iw * s - vw) / 2, oy: (ih * s - vh) / 2 });
    };
    measure();
    // the stage can be laid out after the first effect (page transition): re-measure when its own box changes
    const ro = typeof ResizeObserver !== 'undefined' && ref.current ? new ResizeObserver(measure) : null;
    if (ro && ref.current) ro.observe(ref.current);
    const raf = requestAnimationFrame(measure);
    window.addEventListener('resize', measure);
    return () => { ro?.disconnect(); cancelAnimationFrame(raf); window.removeEventListener('resize', measure); };
  }, [iw, ih]);
  return { ref, g };
}
