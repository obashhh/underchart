/* Checks that the Claude key works. A few people in a brand new world decide something, then two of them try the big question. Reads no prices and changes nothing. */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
const env = process.env, API = env.ANTHROPIC_API_BASE || 'https://api.anthropic.com', html = readFileSync(env.PAGE || join(dirname(fileURLToPath(import.meta.url)), '../play/index.html'), 'utf8'), part = id => html.match(new RegExp(`<script id="${id}">([\\s\\S]*?)</script>`))[1];
const G = new Function(part('words') + part('engine') + ';return{coinWorld,minute,question,settle,decree,villageOf,grown,riddle,grade,PIECES}')(), S = G.coinWorld(2026); S.thinks = 1;
if (!env.ANTHROPIC_API_KEY) { console.log('There is no secret called ANTHROPIC_API_KEY.'); process.exit(1); }
const PRICE = { 'claude-haiku-5-5': [.1, .5], 'claude-sonnet-5-6': [2, 10] }, spent = {};
async function ask(prompt, model = 'claude-haiku-5-5') {
  const res = await fetch(API + '/v1/messages', { method: 'POST', signal: AbortSignal.timeout(90000), headers: { 'x-api-key': env.ANTHROPIC_API_KEY.trim(), 'anthropic-version': '2023-06-01', 'content-type': 'application/json' }, body: JSON.stringify({ model, max_tokens: 3000, output_config: { effort: 'low' }, messages: [{ role: 'user', content: prompt }] }) });
  const j = await res.json().catch(() => ({})); if (!res.ok) { console.log(`Claude said no (${res.status}): ${String(j.error?.type || '')} ${String(j.error?.message || '').slice(0, 200)}`); process.exit(1); }
  const s = spent[model] = spent[model] || { n: 0, in: 0, out: 0 }; s.n++; s.in += j.usage?.input_tokens || 0; s.out += j.usage?.output_tokens || 0;
  try { return JSON.parse((j.content || []).filter(c => c.type === 'text').map(c => c.text).join('').match(/\{[\s\S]*\}/)[0]); } catch { return null; }
}
/* a made-up morning: a climb, a crash and a slow recovery */
let p = 1; const live = n => { for (let i = 0; i < n; i++) { p *= Math.exp(i < 60 ? .012 : i < 72 ? -.12 : .004); G.minute(S, p, 1); } }; live(150);
const some = S.folk.filter(b => b.m && G.grown(S, b)).sort((a, b) => b.m.grief + b.m.fear - a.m.grief - a.m.fear).filter((_, i) => i % 19 === 0).slice(0, 3);
for (let turn = 1; turn <= 2; turn++) { for (const b of some) {
  const q = G.question(S, b, false); if (!q) continue; const r = await ask(q.prompt), a = G.settle(S, b, false, q.L, r);
  if (!a) { console.log(`UNREADABLE ${b.name}`); continue; } console.log(`TURN ${turn} ${b.name} in ${G.villageOf(S, b).name}, believes ${b.lean} | ${a.k} | because: ${a.why} | says: ${a.say} | DIARY: ${a.d}${a.l ? ' | NOW BELIEVES ' + a.l : ''}`); G.decree(S, a);
} live(100); }
const pieces = { hands: 'Most days are pushed along by many small hands. A few days are pushed by something far too big to be one of them. There is a large one out there.', moons: 'Multiply the two moons together and you get the same number, every night, for 260 nights. When one swells the other shrinks by exactly enough. Something is keeping a balance.' };
for (const k in pieces) S.laws[k] = S.laws[k] || { day: S.t, who: '', text: pieces[k] };
for (const b of S.folk.filter(b => b.m && G.grown(S, b)).sort((a, b) => b.m.odd - a.m.odd).slice(0, 3)) {
  const r = await ask(G.riddle(S, b), 'claude-sonnet-5-6'); if (!r?.answer) { console.log('UNREADABLE theory'); continue; } const v = await ask(G.grade(r.answer)); console.log(`THEORY ${b.name}: ${r.answer} | ${v?.verdict} | DIARY: ${r.diary}`); G.decree(S, { id: b.id, k: 'theory', text: r.answer });
}
const cost = Object.entries(spent).map(([m, s]) => `${m}: ${s.n} answers, ${Math.round(s.in / s.n)} in, ${Math.round(s.out / s.n)} out, $${((s.in * PRICE[m][0] + s.out * PRICE[m][1]) / 1e6 / s.n).toFixed(5)} each`); console.log('KEY WORKS. ' + cost.join(' | '));
