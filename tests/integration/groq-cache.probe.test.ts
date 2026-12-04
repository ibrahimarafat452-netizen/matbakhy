// MANUAL live probe (RUN_LIVE_PROBE=1): does Groq prompt caching reduce rate-limit accounting? Same prefix, spaced calls, prints rate-limit headers + usage only.
import { readFileSync } from 'node:fs';
import { describe, it } from 'vitest';
import { buildSystemPrompt } from '../../functions/_lib/prompt';
const run = process.env.RUN_LIVE_PROBE === '1' ? it : it.skip;
describe('groq cache', () => {
  run('headers', async () => {
    let key = '';
    for (const line of readFileSync('.dev.vars', 'utf8').split('\n')) { const m = line.match(/^\s*GROQ_API_KEY\s*=\s*(.*)\s*$/); if (m) key = m[1]!; }
    const model = process.env.GROQ_MODEL ?? 'openai/gpt-oss-120b';
    const sys = process.env.PAD ? buildSystemPrompt(false) + '\n\n' + buildSystemPrompt(false) : buildSystemPrompt(false);
    const users = ['فراخ وبطاطس', 'بيض وطماطم', 'عدس وبصل', 'مكرونة ولبن', 'رز وجزر'];
    for (const u of users) {
      const r = await fetch('https://api.groq.com/openai/v1/chat/completions', { method: 'POST', headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' }, body: JSON.stringify({ model, max_tokens: 5, messages: [{ role: 'system', content: sys }, { role: 'user', content: 'Reply with the single word ok. ' + u }] }) });
      const j = (await r.json()) as { usage?: { prompt_tokens: number; completion_tokens: number; total_tokens: number; prompt_tokens_details?: { cached_tokens?: number } } };
      const h = (n: string) => r.headers.get(n);
      console.log('CACHE', r.status, 'usage', JSON.stringify(j.usage), 'remTokens', h('x-ratelimit-remaining-tokens'), 'limTokens', h('x-ratelimit-limit-tokens'), 'remReq', h('x-ratelimit-remaining-requests'), 'resetTok', h('x-ratelimit-reset-tokens'));
      await new Promise((res) => setTimeout(res, 15000));
    }
  }, 200000);
});
