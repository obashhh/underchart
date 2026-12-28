/* Minds for the people inside the Underchart coin.
   Runs on GitHub every five minutes or so. It reads the coin's public price, works out what their world looks like
   right now, and lets each of them take a turn thinking with Claude. Their decisions are written about ten
   minutes ahead, so everybody watching plays back the same ones. It never buys, sells or connects to a wallet.
   Nothing runs, and nothing is spent, without a coin address and ANTHROPIC_API_KEY. */
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url)), env = process.env;
const LEAD = 10;                                      // minutes between deciding and doing
const COVER = 15;                                     // minutes of decisions written past that, in case a run is late
const TURN = +(env.TURN_HOURS || 7) * 60;             // everybody gets a turn at least this often
const KEEP = [12 * 60, 6 * 60];                       // once the saved world is 12 hours old, move it up to 6 hours ago
const RIDDLE = +(env.RIDDLE_HOURS || 3) * 60;         // how often somebody sits up alone and tries to work out what the world is
const LIMIT = +(env.MONTHLY_LIMIT_USD || 15);         // stop asking Claude after this much in a month
const MAX_CALLS = +(env.MAX_CALLS || 90);             // and never more than this many questions in one run
const MODEL = env.CLAUDE_MODEL || 'claude-haiku-5-5', THINKER = env.CLAUDE_THINKER_MODEL || 'claude-sonnet-5-6', PRICE = { 'claude-haiku-5-5': [.1, .5], 'claude-sonnet-5-6': [2, 10] };   // dollars per million tokens, in and out (Dec 2026)
const API = env.ANTHROPIC_API_BASE || 'https://api.anthropic.com';
const copy = o => JSON.parse(JSON.stringify(o));

/* the rules and the way of reading the price both come straight from the page, so this and every browser always agree */
export function load(coin, file = env.PAGE || join(here, '../play/index.html')) {
  const html = readFileSync(file, 'utf8'), part = id => html.match(new RegExp(`<script id="${id}">([\\s\\S]*?)</script>`))[1], feed = part('view').match(/\/\*FEED<\*\/([\s\S]*?)\/\*>FEED\*\//)[1];
  return new Function('COIN_', 'sayLive', part('words') + part('engine') + feed + ';return{L:L_1,findPools,history_,settledTo,feedOne,takeMinds,firstWorld,mintOk,awake,grown,villageOf,question,settle,byId,DAYMIN,riddle,grade,ready}')(coin, () => {});
}

/* ---- Claude ---- */
export function makeMind(ledger, now = Date.now()) {
  const month = new Date(now).toISOString().slice(0, 7); if (ledger.month !== month) Object.assign(ledger, { month, usd: 0, calls: 0 });
  let calls = 0, stop = '';
  return { get calls() { return calls; }, get stop() { return stop; }, async ask(prompt, model = MODEL) {
    for (let turn = 0; turn < 3 && !stop; turn++) {
      if (ledger.usd + .01 > LIMIT) { stop = `the monthly limit of $${LIMIT} is reached`; return null; }
      let res;
      try { res = await fetch(API + '/v1/messages', { method: 'POST', signal: AbortSignal.timeout(60000), headers: { 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' }, body: JSON.stringify({ model, max_tokens: 3000, output_config: { effort: 'low' }, messages: [{ role: 'user', content: prompt }] }) }); }
      catch (e) { console.log('No answer from Claude.', e.message); return null; }
      if (res.status === 429 || res.status >= 500) { await new Promise(r => setTimeout(r, +(env.RETRY_MS || 6000) * (turn + 1))); continue; }
      if (!res.ok) { stop = `Claude said no (${res.status}): ${(await res.text()).slice(0, 200)}`; return null; }      // bad key or no credit: leave it for this run
      const j = await res.json(), [pi, po] = PRICE[model] || [5, 25], u = j.usage || {};
      calls++; ledger.calls++; ledger.usd += ((u.input_tokens || 0) * pi + (u.output_tokens || 0) * po) / 1e6;
      const m = (j.content || []).filter(c => c.type === 'text').map(c => c.text).join('').match(/\{[\s\S]*\}/);
      try { return m ? JSON.parse(m[0]) : null; } catch { return null; }
    }
    return null;
  } };
}

/* ---- one run ---- */
export async function run(coin, old, mind, ledger) {
  const G = load(coin), L = G.L;
  if (!G.mintOk(coin.mint)) return { note: 'No coin address yet.' };
  const mine = old && old.v === 1 && old.mint === coin.mint && old.base ? old : null; if (mine) G.takeMinds(mine, 0);
  await G.findPools(); await G.history_(mine ? L.base.next : coin.from || 0);
  if (!mine) { const have = [...L.cs.keys()].sort((a, b) => a - b); if (!have.length) return { note: 'The coin has not traded yet.' }; L.from = Math.max(coin.from || 0, have[0]); const t = have.filter(q => q <= L.from).pop(); L.first = t === undefined ? null : L.cs.get(t)[0]; }
  /* catch the world up to now, and keep a copy from a few hours ago for newcomers to start from */
  const to = G.settledTo(); let W = G.firstWorld(); if (!mine) W.thinks = 1; let base = mine ? mine.base : { m: 0, next: L.next, last: L.last, world: copy({ ...W, fx: [] }) };
  const end = W.coin.m + Math.max(0, (to - L.next) / 60 + 1), save = end - base.m > KEEP[0] ? Math.floor((end - KEEP[1]) / G.DAYMIN) * G.DAYMIN : -1;
  while (L.next <= to) { if (W.coin.m === save) base = { m: save, next: L.next, last: L.last, world: copy({ ...W, fx: [] }) }; G.feedOne(W); }
  const m = W.coin.m; if (!W.coin.scale) return { note: 'The coin has not traded yet.' };
  /* whose turn is it? the ones who have waited longest, and sooner if they are grieving, frightened or an elder */
  const start = Math.max(m + LEAD, mine ? mine.upto : 0), stopAt = m + LEAD + COVER, last = ledger.last || (ledger.last = {}), acts = Object.fromEntries(Object.entries(mine ? mine.acts : {}).filter(([k]) => +k >= base.m));
  const up = G.awake(W).filter(b => b.m && G.grown(W, b)), wait = b => m - (last[b.id] ?? m - TURN * (.4 + .9 * ((b.id * 7919) % 97) / 97)), boss = b => G.villageOf(W, b).elder === b.id;
  const due = b => wait(b) + (b.m.grief > .4 || b.m.fear > .4 ? 70 : 0) + (boss(b) ? 50 : 0), span = Math.max(0, stopAt - start), room = Math.min(MAX_CALLS, Math.ceil(up.length * span / TURN) + (span > 2 ? 1 : 0));
  const turn = up.filter(b => wait(b) > 30).sort((a, b) => due(b) - due(a) || a.id - b.id).slice(0, room); let n = 0, made = 0;
  const one = async () => { while (n < turn.length) { const i = n++, b = turn[i], at = start + Math.floor((i + .5) * span / turn.length), lead = boss(b) && (b.id + m) % 4 !== 0, q = [lead, false].map(l => { const k = G.question(W, b, l); return k && { ...k, lead: l }; }).find(Boolean); if (!q) { last[b.id] = m; continue; }
    const r = await mind.ask(q.prompt), a = r && G.settle(W, b, q.lead, q.L, r); if (!a) continue; delete a.q; for (const k in a) if (a[k] === '' || a[k] === null || a[k] === 0) delete a[k]; a.k = a.k || ''; (acts[at] = acts[at] || []).push(a); last[b.id] = m; made++; } };
  await Promise.all([one(), one(), one(), one(), one(), one()]);
  /* one of them, alone at night, tries to work out what the world is. A second Claude marks the answer, and is strict about it. */
  let guess = '';
  if (span && G.ready(W) && !ledger.solved && m - (ledger.riddle ?? -1e9) >= RIDDLE) {
    const tried = ledger.tried || (ledger.tried = []), pool = up.filter(b => !tried.includes(b.id) && !turn.includes(b)), who = pool.sort((a, b) => (b.lean === 'record') * .5 + b.m.odd - (a.lean === 'record') * .5 - a.m.odd || a.id - b.id)[Math.floor(m / 7) % Math.min(12, pool.length || 1)];
    const r = who && await mind.ask(G.riddle(W, who), THINKER), t = r && typeof r.answer === 'string' ? r.answer.replace(/\s+/g, ' ').trim().slice(0, 400) : '';
    if (t) { const j = await mind.ask(G.grade(t)); if (j) { const ok = j.verdict === 'knows', a = { id: who.id, k: 'theory', text: t }; if (ok) { a.ok = 1; ledger.solved = m; } if (typeof r.diary === 'string' && r.diary.trim()) a.d = r.diary.replace(/\s+/g, ' ').trim().slice(0, 220); (acts[start] = acts[start] || []).push(a); ledger.riddle = m; tried.push(who.id); if (tried.length > 40) tried.shift(); guess = `${who.name} had a go at the big question: ${ok ? 'they worked it out' : j.verdict === 'close' ? 'close' : 'not yet'}.`; } }
  }
  for (const k in acts) acts[k].sort((a, b) => a.id - b.id);
  for (const id in last) if (!W.folk.some(b => b.id === +id)) delete last[id];
  return { made, guess, m, day: W.t, people: W.folk.length, file: { v: 1, mint: coin.mint, from: L.from, upto: stopAt, ai: mind.stop && !mind.calls ? 0 : 1, at: Date.now(), base, acts, ledger } };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const coin = JSON.parse(readFileSync(env.COIN || join(here, 'coin.json'), 'utf8'));
  if (!coin.mint) { console.log('No coin address yet, so nobody was asked anything.'); process.exit(0); }
  if (!env.ANTHROPIC_API_KEY) { console.log('No ANTHROPIC_API_KEY yet, so they go by their own nature.'); process.exit(0); }
  const dir = env.OUT || join(here, 'out'), file = join(dir, 'minds.json'); mkdirSync(dir, { recursive: true });
  let old = null; if (existsSync(file)) try { old = JSON.parse(readFileSync(file, 'utf8')); } catch { console.log('The last file could not be read. Starting again from the first trade.'); }
  if (old && old.mint !== coin.mint) { const { month, usd, calls } = old.ledger || {}; old = { ledger: month ? { month, usd, calls } : {} }; }      // a different coin is a different world: only the bill carries over
  const ledger = old?.ledger || {}, mind = makeMind(ledger);
  try {
    const r = await run(coin, old, mind, ledger);
    if (!r.file) { console.log(r.note); process.exit(0); }
    writeFileSync(file, JSON.stringify(r.file)); writeFileSync(join(dir, 'ok'), 'yes');
    console.log(`Day ${r.day}, ${r.people} people. ${r.made} of them decided something with Claude in this run.${r.guess ? ' ' + r.guess : ''} This month: ${ledger.calls} decisions, $${ledger.usd.toFixed(3)} of $${LIMIT}.${mind.stop ? ' Stopped early: ' + mind.stop : ''}`);
  } catch (e) { console.log({ busy: 'The price feed is busy. The next run will try again.', missing: 'The price feed has not listed the coin yet.', down: 'The price feed did not answer. The next run will try again.' }[e.message] || e.stack); }
}
