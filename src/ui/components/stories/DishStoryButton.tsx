import { lazy, Suspense, useState } from 'react';
import { BookOpen } from 'lucide-react';
import { UX2 } from '../world/worldFlag';
import { M } from './copy';
import { storyIdFor } from './match';
const Sheet = lazy(() => import('./StoryContent'));

/** «حكاية الأكلة» under a recipe title, only when the name matches a documented dish. The text loads on tap; the button itself is known at first paint, so nothing shifts. */
export function DishStoryButton({ name }: { name: string }) {
  const [open, setOpen] = useState(false);
  const id = storyIdFor(name);
  if (!id) return null;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={UX2 ? 'touch mt-3 inline-flex h-12 items-center gap-2 rounded-full border-2 border-[#B4781F] bg-gradient-to-b from-[#FFF3D6] to-[#F0D9A6] px-5 text-[17px] font-extrabold text-[#7a3d12] shadow-[0_3px_8px_rgba(90,52,16,0.25)] active:scale-[0.97]' : 'touch mt-3 inline-flex h-12 items-center rounded-full border-[1.5px] border-olive px-5 text-[16px] font-bold text-olive'}>{UX2 && <BookOpen size={18} aria-hidden />}{M.dishStory}</button>
      {open && <Suspense fallback={null}><Sheet id={id} onClose={() => setOpen(false)} /></Suspense>}
    </>
  );
}
