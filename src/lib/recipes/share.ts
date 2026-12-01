// Share helpers: Web Share API with clipboard fallback. Plain text formatted for WhatsApp. No invented URLs.
import { appConfig } from '@/app/config';
import { formatQuantity } from '@/lib/recipe-engine';
import type { Recipe } from '@/lib/recipe-engine/schema';

export function recipeShareText(r: Recipe): string {
  const lines = [
    r.name,
    `${r.servings} أفراد • ${r.totalTimeMinutes} دقيقة`,
    '',
    'المكونات:',
    ...r.ingredients.map((i) => `- ${i.name}: ${formatQuantity(i.quantity, i.unit)}${i.optional ? ' (اختياري)' : ''}`),
    '',
    'الخطوات:',
    ...r.steps.map((s) => `${s.order}. ${s.instruction}`),
    '',
    `من ${appConfig.name} — النهارده هتاكل إيه؟`,
  ];
  return lines.join('\n');
}

export function resultsShareText(names: string[]): string {
  return [`اقتراحات النهارده من ${appConfig.name}:`, ...names.map((n) => `- ${n}`), '', 'النهارده هتاكل إيه؟'].join('\n');
}

export async function shareText(title: string, text: string): Promise<'shared' | 'copied' | 'cancelled'> {
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, text });
      return 'shared';
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled';
      // share unsupported for this payload: fall through to clipboard
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    return 'copied';
  } catch {
    return 'cancelled';
  }
}
