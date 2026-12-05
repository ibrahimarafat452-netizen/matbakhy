import { Check, Ellipsis } from 'lucide-react';
import { motion } from 'framer-motion';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useIngredients } from '../../hooks/useIngredients';
import { CATALOG, CATEGORIES } from '../../mock/ingredients';
import { S } from '../../strings/ar';
import { IngredientCircle } from '../ui/IngredientCircle';
import { HOME_COPY } from './homeCopy';

const SHOWN = 6;
/** Quick pick on Home: a row of overlapping ingredient circles per category (tap to select), category chips, and a button to the full list. */
export function QuickIngredients() {
  const nav = useNavigate();
  const ing = useIngredients();
  const [cat, setCat] = useState<(typeof CATEGORIES)[number]>('vegetables');
  const items = CATALOG.filter((c) => c.category === cat).slice(0, SHOWN);
  return (
    <div>
      <ul className="flex items-center" aria-label={HOME_COPY.quickTitle}>
        {items.map((c, i) => {
          const on = ing.has(c.id);
          return (
            <li key={c.id} className={i ? '-ms-2' : ''} style={{ zIndex: on ? 20 : SHOWN - i }}>
              <motion.button type="button" aria-pressed={on} aria-label={c.nameAr} onClick={() => ing.toggle(c.id)} whileTap={{ scale: 0.92 }} className="touch relative block h-12 w-12 rounded-full">
                <IngredientCircle name={c.nameAr} image={c.image} tint={c.tint} size={48} ring={on} className="border-2 border-surface" />
                {on && <span className="absolute -end-0.5 -top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-golden text-goldink"><Check size={12} aria-hidden /></span>}
              </motion.button>
            </li>
          );
        })}
        <li className="-ms-2">
          <button type="button" aria-label={HOME_COPY.quickAll} onClick={() => nav('/ingredients')} className="touch flex h-12 w-12 items-center justify-center rounded-full border-2 border-dashed border-olive/50 bg-cream-200 text-olive"><Ellipsis size={20} aria-hidden /></button>
        </li>
      </ul>
      <div role="radiogroup" aria-label={HOME_COPY.quickTitle} className="mt-4 flex flex-wrap gap-2">
        {CATEGORIES.map((k) => (
          <button key={k} type="button" role="radio" aria-checked={cat === k} onClick={() => setCat(k)} className={`touch h-12 shrink-0 rounded-full px-4 text-[15px] font-bold transition-colors ${cat === k ? 'bg-olive text-cream' : 'bg-cream-200 text-olive'}`}>{S.ingredients.categories[k]}</button>
        ))}
      </div>
      <button type="button" onClick={() => nav('/ingredients')} className="touch mt-4 flex h-14 w-full items-center justify-center gap-2 rounded-full bg-olive text-lg font-bold text-cream">{HOME_COPY.quickAll}</button>
    </div>
  );
}
