// Z.ai GLM-4.7-Flash / GLM-4.5-Flash Egyptian-Arabic JSON quality test (20 prompts). PREPARED, NOT RUN: needs ZAI_API_KEY (vault link only).
// Usage: ZAI_API_KEY=... MODEL=glm-4.7-flash node scripts/zai-quality-test.mjs   (Z.ai free tier is about 1 concurrent request: strictly sequential)
// Endpoint per docs: https://docs.z.ai/guides/overview/pricing (verify base URL in the quick-start before running). Prints only metrics; writes outputs to /tmp/zai-out/.
import { writeFileSync, mkdirSync } from 'node:fs';
const KEY = process.env.ZAI_API_KEY; const MODEL = process.env.MODEL ?? 'glm-4.7-flash';
const BASE = process.env.ZAI_BASE ?? 'https://api.z.ai/api/paas/v4/chat/completions';
if (!KEY) { console.error('ZAI_API_KEY missing'); process.exit(1); }
const SETS = [['فراخ','بطاطس','طماطم'],['بيض','طماطم','بصل'],['مكرونة','لبن','جبنة'],['عدس','بصل','ثوم'],['رز','فراخ','جزر'],['بطاطس','بيض','جبنة'],['كوسة','لحمة مفرومة','طماطم'],['باذنجان','طماطم','ثوم'],['سمك','ليمون','بطاطس'],['فول','طماطم','بصل'],['ملوخية','فراخ','ثوم'],['بامية','لحمة','طماطم'],['فلفل رومي','رز','لحمة مفرومة'],['قرنبيط','بيض','دقيق'],['سبانخ','بيض','جبنة'],['كرنب','لحمة مفرومة','رز'],['حمص','طحينة','ليمون'],['شعرية','رز','فراخ'],['زبادي','خيار','ثوم'],['بسلة','جزر','لحمة']];
const SYS = 'You are a recipe engine for an Egyptian home-cooking app. Reply with ONE JSON object only: {name, description, ingredients:[{name,quantity,unit,ingredientType:selected|pantry|optional,optional}], steps:[{order,instruction,durationMinutes}], tips:[...]}. All text in Egyptian Arabic dialect (no fusha), reader addressed in general masculine. Use all selected ingredients only if they are cooked together in Egyptian home cooking. Every step has a numeric durationMinutes.';
mkdirSync('/tmp/zai-out', { recursive: true }); let ok = 0;
for (const [i, s] of SETS.entries()) {
  const t0 = Date.now();
  const r = await fetch(BASE, { method: 'POST', headers: { authorization: 'Bearer ' + KEY, 'content-type': 'application/json' }, body: JSON.stringify({ model: MODEL, temperature: 0.4, response_format: { type: 'json_object' }, thinking: { type: 'disabled' }, messages: [{ role: 'system', content: SYS }, { role: 'user', content: 'Selected ingredients: ' + s.join(', ') + '. Servings: 2. Meal: lunch.' }] }) });
  const j = await r.json().catch(() => ({})); let valid = false;
  try { const o = JSON.parse(j.choices[0].message.content); valid = o.steps?.length >= 2 && o.steps.every((x) => Number.isFinite(x.durationMinutes)) && o.ingredients?.length > 0; writeFileSync(`/tmp/zai-out/${String(i + 1).padStart(2, '0')}.json`, JSON.stringify(o, null, 2)); } catch { /* parse failure is visible as a missing file */ }
  if (valid) ok++;
  console.log(i + 1, r.status, Date.now() - t0 + 'ms', valid ? 'valid' : 'INVALID', j.usage?.total_tokens ?? '');
  await new Promise((res) => setTimeout(res, 3000));
}
console.log('valid', ok, '/', SETS.length);
