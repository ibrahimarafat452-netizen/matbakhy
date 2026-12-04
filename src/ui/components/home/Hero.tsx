import { ArrowLeft } from 'lucide-react';
import { motion, useScroll, useTransform } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { GearButton, Wordmark } from '../layout/TopBar';
import { Button } from '../ui/Button';
import { DemoBadge } from '../ui/Chip';
import { Photo } from '../ui/Photo';
import type { CSSProperties } from 'react';
import { DISH_PHOTOS } from '../../mock/images';
import { S } from '../../strings/ar';

const MASK = 'linear-gradient(180deg, rgba(0,0,0,1) 30%, rgba(0,0,0,.35) 75%, rgba(0,0,0,0) 100%)';
const LEAVES = [{ top: '16%', d: 18, dl: 0 }, { top: '34%', d: 22, dl: 5 }, { top: '9%', d: 24, dl: 11 }, { top: '48%', d: 16, dl: 8 }];
const STEAM = 'M14 88 C2 70 26 60 14 42 C4 28 20 20 14 4';

/** Home hero, same look as before. Motion layer only: headline rises word by word, the plate springs in and turns,
    steam rises, the pattern drifts slowly with a light parallax, the CTA pulses a ring, the side dishes bob.
    Everything is transform/opacity on its own layer and every box is reserved from the first paint (no layout shift). */
export function Hero() {
  const nav = useNavigate();
  const { scrollY } = useScroll();
  const y = useTransform(scrollY, [0, 400], [0, 48]);
  const y2 = useTransform(scrollY, [0, 400], [0, 22]);
  const words = S.home.headline.split(' ');
  return (
    <section className="relative pb-6 text-cream" style={{ minHeight: 'max(480px, 58svh)' }}>
      <div className="absolute inset-0 overflow-hidden" aria-hidden style={{ background: 'linear-gradient(180deg, #136840 0%, rgb(var(--brand)) 55%, #0A4427 100%)' }}>
        <div className="absolute inset-0" style={{ WebkitMaskImage: MASK, maskImage: MASK }}><img src="/art/bg/kitchen-pattern.svg" alt="" className="absolute inset-0 h-full w-full object-cover" draggable={false} /></div>
        {LEAVES.map((l, i) => (
          <svg key={i} className="m-leaf m-live absolute start-0" style={{ top: l.top, '--d': `${l.d}s`, '--dl': `${l.dl}s`, opacity: 0 } as CSSProperties} width="26" height="26" viewBox="0 0 26 26"><path d="M3 23 C3 10 11 3 23 3 C23 15 15 23 3 23Z M3 23 L16 10" fill="rgb(var(--herb) / .55)" stroke="rgb(var(--cream) / .5)" strokeWidth="1.2" strokeLinecap="round" /></svg>
        ))}
      </div>
      <div className="relative flex h-16 items-center justify-between px-4"><div className="flex items-center gap-3"><Wordmark className="ps-2 text-2xl" /><DemoBadge className="border border-cream/40 text-cream" /></div><GearButton light /></div>
      <div className="relative px-6 pt-4">
        <p className="m-fade-up mb-1 text-[17px] font-bold text-cream/85" style={{ animationDelay: '.05s' }}>{S.home.greet(new Date().getHours())}</p>
        <h1 className="display text-[44px] text-cream [text-wrap:balance]" aria-label={S.home.headline}>
          {words.map((w, i) => <span key={i} aria-hidden className="m-word" style={{ animationDelay: `${0.1 + i * 0.12}s` }}>{w}{i < words.length - 1 ? '\u00A0' : ''}</span>)}
        </h1>
        <p className="m-fade-up mt-3 max-w-[300px] text-base leading-relaxed text-cream/80" style={{ animationDelay: '.55s' }}>{S.home.sub}</p>
        <div className="m-fade-up mt-6" style={{ animationDelay: '.7s' }}>
          <div className="m-cta-ring rounded-full">
            <Button variant="golden" size="lg" className="w-full gap-3" onClick={() => nav('/ingredients')}>{S.home.cta}<ArrowLeft size={22} aria-hidden /></Button>
          </div>
        </div>
      </div>
      <div aria-hidden className="pointer-events-none absolute inset-x-0 -bottom-[2px] h-[74px] overflow-hidden">
        <div className="m-wave m-live absolute -inset-x-8 inset-y-0"><svg viewBox="0 0 390 74" preserveAspectRatio="none" className="block h-full w-full"><path d="M0 40 Q80 14 160 38 T390 38 L390 74 0 74Z" fill="#FFB627" opacity=".16" /></svg></div>
        <svg viewBox="0 0 390 74" preserveAspectRatio="none" className="absolute inset-0 block h-full w-full"><path d="M0 48 Q70 22 150 44 T390 44 L390 74 0 74Z" fill="rgb(var(--cream))" /></svg>
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex translate-y-1/2 items-center justify-center" aria-hidden>
        <div className="m-glow-pulse absolute h-[400px] w-[400px] rounded-full" style={{ background: 'radial-gradient(closest-side, rgb(var(--gold) / .25), rgb(var(--gold) / 0))' }} />
        <motion.div style={{ y: y2 }} className="absolute start-[-28px] top-[8px] h-[112px] w-[112px]">
          <div className="m-bob m-live h-full w-full" style={{ animationDelay: '.2s' }}><Photo src={DISH_PHOTOS.shakshuka[1]!} className="h-full w-full rounded-full border-4 border-cream" eager /></div>
        </motion.div>
        <motion.div style={{ y: y2 }} className="absolute end-[-28px] top-[96px] h-[112px] w-[112px]">
          <div className="m-bob m-live h-full w-full" style={{ animationDelay: '1.1s' }}><Photo src={DISH_PHOTOS.lentil[0]!} className="h-full w-full rounded-full border-4 border-cream" eager /></div>
        </motion.div>
        {[-60, -10, 40].map((x, i) => (
          <svg key={x} className="m-steam m-live absolute start-1/2 -top-[56px] h-[90px] w-7" style={{ marginInlineStart: x, animationDelay: `${1.8 + i * 0.7}s` }} viewBox="0 0 28 90"><path d={STEAM} stroke="rgb(var(--cream))" strokeWidth="4" fill="none" strokeLinecap="round" opacity=".6" /></svg>
        ))}
        <motion.div style={{ y }} className="relative h-[300px] w-[300px]">
          <div className="m-plate m-live h-full w-full rounded-full border-[6px] border-cream"><Photo src={DISH_PHOTOS.koshari[0]!} className="h-full w-full rounded-full" imgClassName="m-spin-slow m-live" eager /></div>
        </motion.div>
      </div>
    </section>
  );
}
