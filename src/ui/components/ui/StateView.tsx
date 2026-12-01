import { motion } from 'framer-motion';
import type { LucideIcon } from 'lucide-react';
import { Button } from './Button';
/** Empty / error state: three soft overlapping circles + one icon. No clip-art, no emoji. */
export function StateView({ icon: Icon, title, text, action, onAction, tone = 'olive' }: { icon: LucideIcon; title: string; text?: string; action?: string; onAction?: () => void; tone?: 'olive' | 'tomato' }) {
  const c = tone === 'tomato' ? 'bg-tomato-100 text-tomato-700' : 'bg-olive-100 text-olive';
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col items-center px-8 py-12 text-center" role="status">
      <div className="relative mb-8 h-28 w-40" aria-hidden>
        <span className="absolute start-0 top-6 h-16 w-16 rounded-full bg-golden-100" />
        <span className="absolute end-0 top-6 h-16 w-16 rounded-full bg-herb-100" />
        <span className={`absolute inset-x-0 top-0 mx-auto flex h-24 w-24 items-center justify-center rounded-full ${c}`}><Icon size={36} strokeWidth={1.75} /></span>
      </div>
      <h2 className="section-title">{title}</h2>
      {text && <p className="mt-2 max-w-[280px] text-base leading-relaxed text-ink-soft">{text}</p>}
      {action && <Button className="mt-6" onClick={onAction}>{action}</Button>}
    </motion.div>
  );
}
