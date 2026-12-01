import { t } from '@/lib/strings';
import { EmptyState } from '@/components/ui';
// Phase 1 shell: real screen arrives in a later phase. Honest copy, not presented as a working feature.
export default function Results() {
  return <EmptyState title="الأكلات المقترحة" hint={t.placeholders.results} />;
}
