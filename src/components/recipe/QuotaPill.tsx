import { useEffect, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { getQuota } from '@/lib/api/client';
import { useGeneration } from '@/features/recipe-generation/generationStore';
import { t } from '@/lib/strings';
import type { QuotaInfo } from '@/lib/recipe-engine/schema';

/** The visible per-phone daily counter. Uses the last generation response when present, else fetches. */
export function QuotaPill() {
  const g = useGeneration();
  const [fetched, setFetched] = useState<QuotaInfo | null>(null);
  useEffect(() => {
    if (g.quota) return;
    const ac = new AbortController();
    getQuota(ac.signal)
      .then(setFetched)
      .catch(() => undefined); // the counter is informational; never block the page on it
    return () => ac.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const q = g.quota ?? fetched;
  if (!q) return null;
  const empty = q.remaining === 0;
  return (
    <p
      data-testid="quota-pill"
      className={`inline-flex w-fit items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-semibold ${empty ? 'border-error bg-error-tint text-error' : 'border-border bg-herb-tint text-herb-ink'}`}
    >
      <Sparkles aria-hidden size={14} />
      {t.quota.pill(q.remaining, q.limit)}
    </p>
  );
}
