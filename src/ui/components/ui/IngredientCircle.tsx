import { Photo } from './Photo';
import { TINT_FOR } from '../../mock/ingredients';
/** Cut-out style ingredient photo on a soft tinted circle; ingredients without a photo show their first letter. */
export function IngredientCircle({ name, image, tint, size = 72, ring, className = '' }: { name: string; image?: string; tint?: string; size?: number; ring?: boolean; className?: string }) {
  const t = tint ?? TINT_FOR(name);
  return (
    <div className={`relative shrink-0 rounded-full ${ring ? 'ring-[3px] ring-golden ring-offset-2 ring-offset-cream' : ''} ${className}`} style={{ width: size, height: size, background: t }}>
      {image ? <Photo src={image} alt="" blend tint={t} className="h-full w-full rounded-full" imgClassName="scale-110 p-0" /> : (
        <span aria-hidden className="flex h-full w-full items-center justify-center rounded-full font-bold text-olive/70" style={{ fontSize: size * 0.4 }}>{[...name.trim()][0]}</span>
      )}
    </div>
  );
}
