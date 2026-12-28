/* Checks that the Claude key works, by letting three people in a brand new world decide one thing each. Reads no prices and changes nothing. */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
const env = process.env, API = env.ANTHROPIC_API_BASE || 'https://api.anthropic.com', html = readFileSync(env.PAGE || join(dirname(fileURLToPath(import.meta.url)), '../play/index.html'), 'utf8'), part = id => html.match(new RegExp(`<script id="${id}">([\\s\\S]*?)</script>`))[1];
const G = new Function(part('words') + part('engine') + ';return{createWorld,question,settle,villageOf,grown}')(), S = G.createWorld(2026);
if (!env.ANTHROPIC_API_KEY) { console.log('There is no secret called ANTHROPIC_API_KEY.'); process.exit(1); }
let tin = 0, tout = 0, ok = 0;
for (const b of S.folk.filter(b => b.m && G.grown(S, b)).sort((a, b) => b.m.grief + b.m.fear - a.m.grief - a.m.fear).filter((_, i) => i % 23 === 0).slice(0, 3)) {
  const q = G.question(S, b, false); if (!q) continue;
  const res = await fetch(API + '/v1/messages', { method: 'POST', signal: AbortSignal.timeout(60000), headers: { 'x-api-key': env.ANTHROPIC_API_KEY.trim(), 'anthropic-version': '2023-06-01', 'content-type': 'application/json' }, body: JSON.stringify({ model: env.CLAUDE_MODEL || 'claude-haiku-5-5', max_tokens: 2000, output_config: { effort: 'low' }, messages: [{ role: 'user', content: q.prompt }] }) });
  const j = await res.json().catch(() => ({})); if (!res.ok) { console.log(`Claude said no (${res.status}): ${String(j.error?.type || '')} ${String(j.error?.message || '').slice(0, 200)}`); process.exit(1); }
  tin += j.usage?.input_tokens || 0; tout += j.usage?.output_tokens || 0;
  let r = null; try { r = JSON.parse((j.content || []).filter(c => c.type === 'text').map(c => c.text).join('').match(/\{[\s\S]*\}/)[0]); } catch {}
  const a = G.settle(S, b, false, q.L, r); if (a) ok++;
  console.log(a ? `DECIDED ${b.name}, ${b.role} in ${G.villageOf(S, b).name} | ${a.k} | because: ${a.why} | says: ${a.say}` : `UNREADABLE answer from ${b.name}`);
}
console.log(`KEY WORKS. ${ok} of 3 answers were usable. Tokens in ${tin}, out ${tout}, cost $${((tin * .1 + tout * .5) / 1e6).toFixed(5)}`);
