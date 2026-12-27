/* The shared Underchart world.
   Runs on GitHub every few hours. It writes the next day of the story in advance: the real SOL price moves the
   ground, and Claude decides what some of the people do. Visitors' browsers play the result back, hour by hour.
   Nothing runs, and nothing is spent, until ANTHROPIC_API_KEY is set. */
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url)), env = process.env;
const HOUR = 36e5;                                   // one of their days lasts one real hour
const AHEAD = 23;                                    // hours written in advance, so a late run is never noticed
const BEHIND = 24;                                   // they live on the SOL chart from this many hours ago
const AMP = +(env.SOL_AMP || 1);                     // 1 is right for a memecoin: a 0.7% hour for SOL is about 20% for them, a 2.5% hour is a 2x or an earthquake
const LIMIT = +(env.MONTHLY_LIMIT_USD || 5);         // stop asking Claude after this much in a month
const MAX_CALLS = +(env.MAX_CALLS || 280);           // and never more than this many questions in one run
const ASKS = [1, 3, 6, 8, 11, 13, 16, 19, 22];       // moments of the day (of 24) when Claude decides for somebody
const EVERYDAY = env.CLAUDE_MODEL || 'claude-haiku-5-5', ELDER = env.CLAUDE_ELDER_MODEL || 'claude-sonnet-5-6';   // the bigger model decides for one elder every four of their days
const PRICE = { 'claude-haiku-5-5': [.1, .5], 'claude-sonnet-5-6': [2, 10] };   // dollars per million tokens, in and out (Dec 2026)
const API = env.ANTHROPIC_API_BASE || 'https://api.anthropic.com';

export function loadGame(file = join(here, '../play/index.html')) {
  const html = readFileSync(file, 'utf8'), part = id => html.match(new RegExp(`<script id="${id}">([\\s\\S]*?)</script>`))[1];
  return new Function(part('words') + part('engine') + ';return{createWorld,tick,step,playDay,whose,question,settle,decree,price}')();
}
const copy = o => JSON.parse(JSON.stringify(o));

/* ---- the real market ---- */
async function getJson(url) {
  const r = await fetch(url, { headers: { 'user-agent': 'underchart-story', accept: 'application/json' }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`${url} answered ${r.status}`); return r.json();
}
/* hour (ms) -> how much SOL moved in that hour */
export async function solHours() {
  const put = rows => new Map(rows.filter(([t, o, c]) => t > 0 && o > 0 && c > 0).map(([t, o, c]) => [t * 1000, { r: c / o - 1, c }]));
  try { return put((await getJson((env.SOL_API || 'https://api.exchange.coinbase.com') + '/products/SOL-USD/candles?granularity=3600')).map(q => [q[0], +q[3], +q[4]])); }
  catch (e) { console.log('First price source failed.', e.message); }
  try { const j = await getJson((env.SOL_API2 || 'https://api.kraken.com') + '/0/public/OHLC?pair=SOLUSD&interval=60'), k = Object.keys(j.result).find(q => q !== 'last'); return put(j.result[k].map(q => [q[0], +q[1], +q[4]])); }
  catch (e) { console.log('Second price source failed too. The ground stays quiet for now.', e.message); }
  return new Map();
}

/* ---- Claude ---- */
export function makeMind(ledger, now = Date.now) {
  const month = new Date(now()).toISOString().slice(0, 7);
  if (ledger.month !== month) Object.assign(ledger, { month, usd: 0, calls: 0 });
  let calls = 0, stop = '';
  const ask = async (prompt, elder) => {
    if (stop) return null;
    if (calls >= MAX_CALLS) { stop = 'enough questions for one run'; return null; }
    if (ledger.usd + .02 > LIMIT) { stop = `the monthly limit of $${LIMIT} is reached`; return null; }
    const model = elder ? ELDER : EVERYDAY;
    for (let turn = 0; turn < 3; turn++) {
      let res;
      try {
        res = await fetch(API + '/v1/messages', { method: 'POST', signal: AbortSignal.timeout(90000), headers: { 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
          body: JSON.stringify({ model, max_tokens: 3000, output_config: { effort: 'low' }, messages: [{ role: 'user', content: prompt }] }) });
      } catch (e) { console.log('No answer from Claude.', e.message); return null; }
      if (res.status === 429 || res.status >= 500) { await new Promise(r => setTimeout(r, +(env.RETRY_MS || 8000) * (turn + 1))); continue; }
      if (!res.ok) { const why = (await res.text()).slice(0, 200); stop = `Claude said no (${res.status}): ${why}`; return null; }   // bad key, no credit: leave it for this run
      const j = await res.json(), [pi, po] = PRICE[model] || [5, 25], u = j.usage || {};
      calls++; ledger.calls++; ledger.usd += ((u.input_tokens || 0) * pi + (u.output_tokens || 0) * po) / 1e6;
      ledger.in = (ledger.in || 0) + (u.input_tokens || 0); ledger.out = (ledger.out || 0) + (u.output_tokens || 0);
      const text = (j.content || []).filter(c => c.type === 'text').map(c => c.text).join(''), m = text.match(/\{[\s\S]*\}/);
      try { return m ? JSON.parse(m[0]) : null; } catch { return null; }
    }
    return null;
  };
  return { ask, get calls() { return calls; }, get stop() { return stop; } };
}

/* ---- the story ---- */
/* SOL's hour, turned into a memecoin's hour. The direction is always SOL's own. The further they already are from
   where they started, the harder it is to go further and the easier it is to come back. */
export function swing(r, away, amp = AMP) {
  if (!r) return 0; const up = r > 0, out = away > 0 === up, l = amp * 62 * Math.abs(r) ** 1.12 * (out ? 1 / (1 + .5 * Math.abs(away)) : 1 + .25 * Math.abs(away));
  return Math.max(-.912, Math.min(9.9, Math.exp(up ? l : -l) - 1));
}
const newStory = (game, start, seed) => { const base = game.createWorld(seed); base.market = 1; base.p0 = game.price(base); base.you = { sol: 1e8, tok: 1e12 }; base.fx = []; return { v: 1, start, base, days: [], sol: [], ledger: {}, book: 1 }; };
export async function grow(game, old, { now = Date.now(), sol, mind, ahead = AHEAD, rand = Math.random }) {
  const hour = Math.floor(now / HOUR) * HOUR;
  let st = old && old.v === 1 && old.base ? old : newStory(game, hour, 2026);
  /* long gap: nobody saw those hours, so they never happened */
  const end = () => st.start + st.days.length * HOUR;
  if (end() < hour) { const S = copy(st.base); for (const d of st.days) game.playDay(S, d); S.fx = []; st = { ...st, base: S, start: hour, days: [], sol: [] }; }
  /* forget what is more than two hours old */
  while (st.days.length && st.start + 3 * HOUR <= now) { game.playDay(st.base, st.days.shift()); st.sol.shift(); st.base.fx = []; st.start += HOUR; }
  const S = copy(st.base); for (const d of st.days) game.playDay(S, d);
  while (end() < hour + ahead * HOUR) {
    if (S.over) { const g = (st.book || 1) + 1; st.book = g; st.next = newStory(game, end(), 2026 + g * 7919); break; }
    const acts = [], candle = sol.get(end() - BEHIND * HOUR), imp = candle ? swing(candle.r, Math.log(game.price(S) / S.p0)) : 0;
    if (Math.abs(imp) >= .02) acts.push({ q: 2 + Math.floor(rand() * 18), m: Math.round(imp * 1e4) / 1e4 });
    while (S.q < 24 && !S.over) {
      if (ASKS.includes(S.q)) {
        const who = game.whose(S, rand), q = who && game.question(S, who.b, who.lead);
        if (q) { const a = game.settle(S, who.b, who.lead, q.L, await mind.ask(q.prompt, who.lead && S.t - (st.elder ?? -9) >= 4 && (st.elder = S.t, true))); if (a) acts.push(a); }
      }
      game.step(S, acts);
    }
    game.tick(S); S.fx = []; st.days.push(acts); st.sol.push(candle ? [+candle.c.toFixed(2), +(candle.r * 100).toFixed(2)] : null);
  }
  st.base.fx = []; st.ai = mind.stop && !mind.calls ? 0 : 1;
  const e = [...S.log].reverse().find(l => l.src === 'claude') || S.log.at(-1);
  return { story: st, live: { v: 1, until: end(), people: st.base.folk.length, day: st.base.t, ai: st.ai, line: e ? { text: e.text, who: e.who } : null } };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!env.ANTHROPIC_API_KEY) { console.log('Switched off. Add ANTHROPIC_API_KEY to this repository\u2019s secrets to start the shared world.'); process.exit(0); }
  const dir = env.OUT || join(here, '../out'), file = join(dir, 'now.json'), now = env.NOW ? +env.NOW : Date.now(); mkdirSync(dir, { recursive: true });
  let old = null; if (existsSync(file)) try { old = JSON.parse(readFileSync(file, 'utf8')); } catch { console.log('The last page could not be read. Starting a new world.'); }
  if (old && old.next && now >= old.next.start) old = { ...old.next, ledger: old.ledger, book: old.book };
  const game = loadGame(), ledger = old?.ledger || {}, mind = makeMind(ledger, () => now);
  const { story, live } = await grow(game, old, { now, sol: await solHours(), mind }); story.ledger = ledger;
  writeFileSync(file, JSON.stringify(story)); writeFileSync(join(dir, 'live.json'), JSON.stringify(live)); writeFileSync(join(dir, 'ok'), 'yes');
  console.log(`Written up to ${new Date(live.until).toISOString()}. Claude decided ${mind.calls} times in this run. This month: ${ledger.calls} decisions, $${ledger.usd.toFixed(3)} of $${LIMIT}.${mind.stop ? ' Stopped early: ' + mind.stop : ''}`);
}
