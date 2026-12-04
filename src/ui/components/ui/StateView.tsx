import { motion } from 'framer-motion';
import { useEffect } from 'react';
import { play } from '../ux2/sfx';
import type { LucideIcon } from 'lucide-react';
import { MascotCue } from '../mascot/MascotCue';
import { POSE_SRC, type Pose } from '../mascot/poses';
import { UX2 } from '../world/worldFlag';
import { Button } from './Button';
/** Empty / error state: three soft overlapping circles + one icon. No clip-art, no emoji. */
export function StateView({ icon: Icon, title, text, action, onAction, tone = 'olive', h1, pose }: { h1?: boolean; icon: LucideIcon; title: string; text?: string; action?: string; onAction?: () => void; tone?: 'olive' | 'tomato'; pose?: Pose }) {
  useEffect(() => { if (UX2 && tone === 'tomato') play('error'); }, [tone]);
  const c = tone === 'tomato' ? 'bg-tomato-100 text-tomato-700' : 'bg-olive-100 text-olive';
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col items-center px-8 py-12 text-center" role="status">
      {UX2 ? <img src={pose ? POSE_SRC[pose] : tone === 'tomato' ? '/art/mascot/girl/sad.webp' : '/art/mascot/girl/idle.webp'} alt="" draggable={false} className="mb-6 h-60 w-auto" /> : <div className="relative mb-8 h-28 w-40" aria-hidden>
        <span className="absolute start-0 top-6 h-16 w-16 rounded-full bg-golden-100" />
        <span className="absolute end-0 top-6 h-16 w-16 rounded-full bg-herb-100" />
        <span className={`absolute inset-x-0 top-0 mx-auto flex h-24 w-24 items-center justify-center rounded-full ${c}`}><Icon size={36} strokeWidth={1.75} /></span>
      </div>}
      {tone === 'tomato' && !UX2 && <MascotCue moment="error" className="mb-4 self-center" />}
      {h1 ? <h1 className="section-title">{title}</h1> : <h2 className="section-title">{title}</h2>}
      {text && <p className="mt-2 max-w-[280px] text-base leading-relaxed text-ink-soft">{text}</p>}
      {action && <Button className="mt-6" onClick={onAction}>{action}</Button>}
    </motion.div>
  );
}
