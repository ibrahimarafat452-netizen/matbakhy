import { Link } from 'react-router-dom';
import { t } from '@/lib/strings';
import { EmptyState } from '@/components/ui';
export default function NotFound() {
  return (
    <EmptyState
      title={t.notFound.title}
      hint={t.notFound.hint}
      action={
        <Link
          to="/"
          className="inline-flex min-h-11 items-center rounded-md bg-primary px-5 font-semibold text-on-primary"
        >
          {t.notFound.cta}
        </Link>
      }
    />
  );
}
