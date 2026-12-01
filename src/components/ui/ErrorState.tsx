import { Button } from './Button';
import { t } from '@/lib/strings';
export function ErrorState({
  title = t.error.title,
  hint = t.error.hint,
  onRetry,
}: {
  title?: string;
  hint?: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center gap-2 rounded-lg border border-error bg-error-tint px-4 py-8 text-center"
    >
      <p className="text-lg font-bold text-error">{title}</p>
      <p className="max-w-xs text-text">{hint}</p>
      {onRetry && (
        <Button variant="secondary" className="mt-3" onClick={onRetry}>
          {t.common.retry}
        </Button>
      )}
    </div>
  );
}
