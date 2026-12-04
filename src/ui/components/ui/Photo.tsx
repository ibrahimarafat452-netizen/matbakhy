import { useState } from 'react';
import { motion } from 'framer-motion';
import { ImageOff } from 'lucide-react';

interface Props { src: string; alt?: string; className?: string; imgClassName?: string; layoutId?: string; eager?: boolean; tint?: string; style?: React.CSSProperties; blend?: boolean }
/** Lazy image with a blurred tinted placeholder and a graceful fallback if the file fails. */
export function Photo({ src, alt = '', className = '', imgClassName = '', layoutId, eager, tint = 'rgb(var(--cream-300))', style, blend }: Props) {
  const [state, setState] = useState<'loading' | 'ok' | 'err'>('loading');
  const Wrap = layoutId ? motion.div : 'div';
  const wrapProps = layoutId ? { layoutId, transition: { type: 'spring', stiffness: 260, damping: 30 } } : {};
  return (
    <Wrap {...(wrapProps as object)} className={`relative overflow-hidden ${className}`} style={{ background: tint, ...style }}>
      {state !== 'ok' && state !== 'err' && <div className="absolute inset-0 animate-pulse" style={{ background: `linear-gradient(135deg, ${tint}, #fff6)`, filter: 'blur(8px)' }} aria-hidden />}
      {state === 'err' ? (
        <div role="img" aria-label={alt || 'صورة'} className="absolute inset-0 flex items-center justify-center text-ink-soft"><ImageOff size={24} aria-hidden /></div>
      ) : (
        <img src={src} alt={alt} loading={eager ? 'eager' : 'lazy'} decoding="async" draggable={false}
          fetchPriority={eager ? 'high' : undefined}
          onLoad={() => setState('ok')} onError={() => setState('err')}
          className={`h-full w-full object-cover ${eager ? 'opacity-100' : `transition-opacity duration-500 ${state === 'ok' ? 'opacity-100' : 'opacity-0'}`} ${blend ? 'mix-blend-multiply' : ''} ${imgClassName}`} />
      )}
    </Wrap>
  );
}
