import { useLocation, useNavigate } from 'react-router-dom';
import { S } from '../../strings/ar';
import { useStore } from '../../app/store';
import { ingChip, servChip, W } from './worldCopy';
import { mealChosen } from './worldMeal';
import './world.css';

/** Breadcrumb context bar (spec §8): working chips «غدا · 3 مكونات · 2 فرد», each a real jump back to its step.
 *  Going back deletes nothing: the store keeps the meal, selection and servings. ↩ is always visible. */
export function ContextBar({ ingredients, onBack, backTo = '/', home }: { ingredients?: number; onBack?: () => void; backTo?: string; home?: boolean }) {
  const nav = useNavigate();
  const here = useLocation().pathname;
  const st = useStore();
  const n = ingredients ?? st.selection.length;
  const chosen = mealChosen();
  const goMeal = () => nav('/', { state: { stage: 'board' } });
  if (home && !chosen) return null; // nothing to go back to and nothing chosen yet: no cosmetic buttons
  return (
    <div className="ctxbar" role="navigation" aria-label={S.fridge.title}>
      <button type="button" className="ctx-back" aria-label={'رجوع'} onClick={onBack ?? (() => nav(backTo))}>{W.context.back}</button>
      <div className="ctx-chips">
        {chosen && (home ? <span className="ctx-chip static">{S.meals[st.mealType]}</span> : <button type="button" className="ctx-chip" onClick={goMeal}>{S.meals[st.mealType]}</button>)}
        {n > 0 && (here === '/fridge'
          ? <span className="ctx-chip static" aria-live="polite">{ingChip(n)}</span>
          : <button type="button" className="ctx-chip" onClick={() => nav('/fridge', { state: { from: 'world' } })}>{ingChip(n)}</button>)}
        {st.results.length > 0 && <span className="ctx-chip static">{servChip(st.servings)}</span>}
      </div>
    </div>
  );
}
