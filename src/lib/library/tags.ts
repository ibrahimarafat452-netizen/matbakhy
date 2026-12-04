import { dishTagsSchema, type DishTag } from '@/contract/library';

/** Where preference tags come from. Static file now; a backend can implement the same interface. */
export interface TagsSource { load(): Promise<DishTag[]> }
export const staticTagsSource: TagsSource = {
  async load() {
    const res = await fetch('/library/tags.json');
    if (!res.ok) return [];
    const parsed = dishTagsSchema.safeParse(await res.json());
    return parsed.success ? parsed.data : [];
  },
};
let source: TagsSource = staticTagsSource;
export const setTagsSource = (s: TagsSource): void => { source = s; cache = null; };
let cache: Promise<Map<string, DishTag>> | null = null;
/** id -> tags; empty map when the data cannot load (dishes then count as untagged). */
export function loadTags(): Promise<Map<string, DishTag>> {
  cache ??= source.load().then((l) => new Map(l.map((t) => [t.id, t]))).catch(() => new Map());
  return cache;
}
