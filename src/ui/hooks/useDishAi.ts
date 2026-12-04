import { useEffect, useState } from 'react';
import { loadDishAi } from '@/lib/api/flags';

/** The AI button on a dish search miss. Off until the server's gate says on (one /api/health read per session). */
export function useDishAi(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let live = true;
    void loadDishAi().then((v) => { if (live) setOn(v); });
    return () => { live = false; };
  }, []);
  return on;
}
