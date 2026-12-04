import { M } from './copy';
import { EXTRAS, STORY_BY_ID } from './stories';
import { Sheet } from '../ui/Dialog';

/** One story: verbatim lines, then, from a station only, the layer-2 cards of that province.
 *  Owner 6:03 AM: no source display anywhere in the UI (story data keeps its sources). */
export function StoryContent({ id, withExtras, onClose }: { id: string; withExtras?: boolean; onClose: () => void }) {
  const st = STORY_BY_ID[id]; if (!st) return null;
  const extras = withExtras ? EXTRAS[id] ?? [] : [];
  return (
    <div>
      <p className="text-[14px] font-bold text-ink-soft">{st.city}</p>
      <ul className="mt-2 space-y-4">{st.lines.map((l) => <li key={l} className="text-[17px] leading-[1.9] text-ink">{l}</li>)}</ul>
      {extras.length > 0 && (
        <section className="mt-5" aria-labelledby="extras-h">
          <h3 id="extras-h" className="text-[16px] font-extrabold text-olive">{M.extrasHead}</h3>
          <ul tabIndex={0} aria-label={M.extrasLabel} className="-mx-1 mt-2 flex snap-x snap-mandatory gap-3 overflow-x-auto px-1 pb-2 focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-olive">
            {extras.map((x) => (
              <li key={x.name} className="w-[78%] shrink-0 snap-center rounded-2xl bg-cream p-3">
                <p className="text-[17px] font-extrabold text-olive">{x.name}</p>
                <p className="mt-1 text-[15px] leading-[1.7] text-ink">{x.line}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
      <button type="button" onClick={onClose} className="touch mb-2 mt-6 h-12 w-full rounded-full border-[1.5px] border-olive text-[16px] font-bold text-olive">{M.close}</button>
    </div>
  );
}

/** The same story sheet, opened from a recipe screen. Loaded on tap only. */
export default function DishStorySheet({ id, onClose }: { id: string; onClose: () => void }) {
  const st = STORY_BY_ID[id];
  return <Sheet open onClose={onClose} title={st?.dish ?? ''} closeLabel={M.close}><StoryContent id={id} onClose={onClose} /></Sheet>;
}
