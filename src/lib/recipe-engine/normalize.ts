// Defensive normalization of raw AI output BEFORE schema validation. Free-tier models
// (notably gpt-oss-20b via Groq) sometimes double-encode: the whole payload as a JSON
// string, step entries as plain strings, or an instruction whose value is itself a JSON
// string like "{\"instruction\":\"...\"}". Repair the shape; never invent content.
// Anything still malformed after repair falls through to the normal validator rejections.

const tryParse = (s: string): unknown => {
  const t = s.trim();
  if (!t.startsWith('{') && !t.startsWith('[')) return undefined;
  try {
    return JSON.parse(t);
  } catch {
    return undefined;
  }
};

function normalizeStep(raw: unknown, index: number): unknown {
  let step = raw;
  if (typeof step === 'string') {
    const parsed = tryParse(step);
    step = parsed && typeof parsed === 'object' ? parsed : { instruction: step };
  }
  if (!step || typeof step !== 'object' || Array.isArray(step)) return { order: index + 1, instruction: String(step ?? '') };
  const o = { ...(step as Record<string, unknown>) };
  if (typeof o.instruction !== 'string') {
    const alt = o.text ?? o.step ?? o.content;
    if (typeof alt === 'string') o.instruction = alt;
  }
  if (typeof o.instruction === 'string') {
    const inner = tryParse(o.instruction);
    if (inner && typeof inner === 'object' && !Array.isArray(inner)) {
      const u = inner as Record<string, unknown>;
      const text = u.instruction ?? u.text ?? u.step;
      if (typeof text === 'string') o.instruction = text;
    }
  }
  if (typeof o.order !== 'number') o.order = index + 1; // fill only; wrong explicit orders stay validator-rejected
  return o;
}

/** Returns a structurally repaired copy of the provider payload (envelope + steps only). */
export function normalizeAiOutput(raw: unknown): unknown {
  let cur = raw;
  for (let i = 0; i < 2 && typeof cur === 'string'; i++) {
    const parsed = tryParse(cur);
    if (parsed === undefined) break;
    cur = parsed;
  }
  if (!cur || typeof cur !== 'object' || Array.isArray(cur)) return cur;
  const obj = cur as Record<string, unknown>;
  if (!Array.isArray(obj.recipes)) return cur;
  return { ...obj, recipes: obj.recipes.map((r) => {
    if (!r || typeof r !== 'object' || Array.isArray(r)) return r;
    const rec = { ...(r as Record<string, unknown>) };
    if (Array.isArray(rec.steps)) rec.steps = rec.steps.map(normalizeStep);
    return rec;
  }) };
}
