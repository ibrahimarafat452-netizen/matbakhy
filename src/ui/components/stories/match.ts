/** Which layer-1 story a recipe/dish name belongs to. Tiny on purpose: the recipe screen imports it, the story text loads on tap. */
const norm = (s: string) => s.replace(/[\u064B-\u065F\u0670\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/\s+/g, ' ').trim();
const TABLE: [string, string][] = [
  ['كشري', 'cairo'], ['طعميه', 'tamiya'], ['طعمية', 'tamiya'], ['فلافل', 'tamiya'], ['فول مدمس', 'foul'], ['فول', 'foul'],
  ['كبدة اسكندراني', 'alex'], ['نشابي', 'aswan'], ['النشاب', 'aswan'], ['جاكود', 'jakood'], ['بط محشي', 'duck'],
  ['مشبك', 'damietta'], ['كاساتا', 'portsaid'], ['فطير مشلتت', 'menoufia'],
].map(([k, v]) => [norm(k as string), v as string]);
/** Whole-word match after normalising; longest key wins. No match gives null (no button). */
export function storyIdFor(name: string): string | null {
  const n = ` ${norm(name)} `; let best: [number, string] | null = null;
  for (const [k, id] of TABLE) if (n.includes(` ${k} `) && (!best || k.length > best[0])) best = [k.length, id];
  return best ? best[1] : null;
}
