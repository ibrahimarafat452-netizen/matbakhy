import { useEffect, useState } from 'react';
import { loadTags } from '@/lib/library/tags';
import { conditionFor } from '../components/recipe/healthyConditions';

/** The reviewed condition for a dish, read from tags.json - the one place it lives (main 2026-12-06, QA on production:
 *  the app used to carry a second copy of these sentences and the card could show words nobody reviewed). */
export function useDishCondition(id: string | undefined): string | undefined {
  const [map, setMap] = useState<Map<string, string> | null>(null);
  useEffect(() => {
    let live = true;
    void loadTags().then((tags) => {
      if (!live) return;
      const m = new Map<string, string>();
      tags.forEach((t, key) => {
        if (t.healthyCondition && t.healthyCondition.trim()) m.set(key, t.healthyCondition);
      });
      setMap(m);
    }).catch(() => { if (live) setMap(new Map()); });
    return () => { live = false; };
  }, []);
  return conditionFor(id, id ? map?.get(id) : undefined);
}

/** The safety note for a dish (allergy, illness, pregnancy), from tags.json. It is rendered whatever صحي says: a verdict
 *  must never delete a warning (main 2026-12-06, af-010 lost its peanut warning when it lost the tag). */
export function useDishSafetyNote(id: string | undefined): string | undefined {
  const [map, setMap] = useState<Map<string, string> | null>(null);
  useEffect(() => {
    let live = true;
    void loadTags().then((tags) => {
      if (!live) return;
      const m = new Map<string, string>();
      tags.forEach((t, key) => {
        if (t.safetyNote && t.safetyNote.trim()) m.set(key, t.safetyNote);
      });
      setMap(m);
    }).catch(() => { if (live) setMap(new Map()); });
    return () => { live = false; };
  }, []);
  const t = (id ? map?.get(id) : '') ?? '';
  return t.trim() ? t.trim() : undefined;
}
