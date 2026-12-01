import type { ReactNode } from 'react';
import { t } from '@/lib/strings';
export function EmptyState({
  title = t.empty.title,
  hint = t.empty.hint,
  action,
}: {
  title?: string;
  hint?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-2 py-12 text-center">
      <p className="text-lg font-bold">{title}</p>
      <p className="max-w-xs text-text-soft">{hint}</p>
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}
