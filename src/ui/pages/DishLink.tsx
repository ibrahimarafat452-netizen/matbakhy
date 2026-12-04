import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { cacheRecipes, type StoredRecipe } from '@/services/storage';
import { saveServings } from '../components/ux2/servings';
import { libraryRecipeById } from '../components/ux2/pickDish';
import NotFound from './NotFound';
import { isDishLinkId } from './dishLinkId';

/** /d/<id>: the link someone pastes into WhatsApp. A clean device has no stored dish, so this loads the library file itself,
 *  keeps it in the local recipe cache and opens the steps screen. An unknown id shows the normal not-found page. Reads one static file. */
export default function DishLink() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const [missing, setMissing] = useState(false);
  const badId = !isDishLinkId(id);
  useEffect(() => {
    let alive = true;
    if (badId) return;
    void libraryRecipeById(id).then((r) => {
      if (!alive) return;
      if (!r || !r.id) { setMissing(true); return; }
      cacheRecipes([{ ...r, matchStatus: 'unknown' } as unknown as StoredRecipe]); // the server stamps library dishes the same way
      saveServings(r.id, r.servings || 4);
      nav(`/cook/${r.id}`, { replace: true });
    });
    return () => { alive = false; };
  }, [badId, id, nav]);
  return badId || missing ? <NotFound /> : null;
}
