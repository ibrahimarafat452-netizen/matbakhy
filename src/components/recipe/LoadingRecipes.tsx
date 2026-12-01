import { useEffect, useState } from 'react';
import { Button, Skeleton } from '@/components/ui';
import { t } from '@/lib/strings';

/** Generation loading screen: rotating honest messages (no claims of specific real steps), skeletons, cancel. */
export function LoadingRecipes({ onCancel }: { onCancel: () => void }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    const iv = setInterval(() => setI((x) => (x + 1) % t.loading.messages.length), 2600);
    return () => clearInterval(iv);
  }, []);
  return (
    <div className="flex flex-col gap-5 py-6" aria-busy="true">
      <div className="flex flex-col items-center gap-1 py-2 text-center">
        <p role="status" className="text-xl font-bold text-primary">
          {t.loading.messages[i]}
        </p>
        <p className="text-text-soft">{t.loading.sub}</p>
      </div>
      <div className="flex flex-col gap-4">
        {[0, 1, 2].map((n) => (
          <div key={n} className="flex flex-col items-center gap-2 rounded-xl border border-border bg-surface p-4">
            <Skeleton className="size-28 rounded-full" />
            <Skeleton className="h-5 w-1/2" />
            <Skeleton className="h-4 w-5/6" />
            <Skeleton className="h-4 w-2/3" />
          </div>
        ))}
      </div>
      <Button variant="secondary" className="mx-auto w-fit px-8" onClick={onCancel} data-testid="cancel-generation">
        {t.loading.cancel}
      </Button>
    </div>
  );
}
