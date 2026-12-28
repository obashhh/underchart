// Underchart on X. A few times a day the world moves on, one being's journal page is posted,
// and anything in the updates folder is posted too.
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, appendFileSync } from 'node:fs';
import { basename, extname, join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url)), at = (...p) => join(HERE, ...p), GAME = at('../play/index.html');   // always the game that is on the site

/* ---- settings you may want to change ---- */
export const DAYS_PER_POST = 3;        // world days that pass between posts
const BUSY_UNTIL = '2026-12-31T06:00:00Z';   // launch days: a page an hour until then
const QUIET_HOURS = [15, 20, 1];             // after that, three a day (UTC): 9 am, 2 pm and 7 pm in St. Louis in winter
const MOST_A_DAY = 24;                       // X lets a free account post 50 times a day, and the rest are for people
export const WHALE_CHANCE = 0.85;      // how often the hidden whale acts between posts
const MAX_UPDATES = 3;                 // most project updates posted in one run
const ALLOW_LINKS = process.env.ALLOW_LINKS === 'on';   // X charges far more for a post with a link

const LIVE = process.env.POSTING === 'on', PICTURES = process.env.PICTURES === 'on';   // pictures need X's media.write permission
const API = process.env.X_API_BASE || 'https://api.x.com';
const TOKEN = process.env.X_ACCESS_TOKEN;   // made by signin.mjs just before this runs

/* ---- the world, taken straight from the game file ---- */
export function loadGame() {
  const html = readFileSync(GAME, 'utf8');
  const part = id => html.match(new RegExp(`<script id="${id}">([\\s\\S]*?)</script>`))[1];
  return new Function(part('words') + part('engine') + ';return{createWorld,tick,act,upgrade,LAWS,price}')();
}
export function newWorld(game, seed) {
  const world = game.createWorld(seed), last = world.log.at(-1);
  return { world, lastEntry: last ? last.id : 0, lastDay: world.t, lastAt: 0, sent: [], posted: [], shapes: [], kinds: [], generation: 1 };
}

/* The hidden whale: its luck is fixed by the world and the day, so a rerun gives the same result. */
function dice(seed) { let r = seed | 0; return () => { r = (r + 0x6D2B79F5) | 0; let t = Math.imul(r ^ r >>> 15, 1 | r); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export function advance(game, S) {
  const roll = dice(S.seed * 31 + S.t * 977), acts = roll() < WHALE_CHANCE, when = Math.floor(roll() * DAYS_PER_POST);
  for (let d = 0; d < DAYS_PER_POST && !S.over; d++) {
    if (acts && d === when) {
      const first = roll(), luck = roll(), size = luck < .28 ? 0 : luck < .56 ? 1 : luck < .8 ? 2 : luck < .93 ? 3 : 4;   // how hard it pushes: a memecoin whale, so sometimes 10x
      const order = first < .36 ? ['sell', 'buy'] : first < .7 ? ['buy', 'sell'] : first < .86 ? ['lock', 'buy'] : ['burn', 'buy'];
      for (const kind of order) if (game.act(S, kind, kind === 'burn' ? (size === 4 ? 4 : size === 3 ? 2 : 0) : size)) break;
    }
    game.tick(S);
  }
  S.fx = [];
}

/* ---- is it time for a page? ---- */
export function due(state, now = Date.now()) {
  const busy = now < Date.parse(BUSY_UNTIL), gap = (now - (state.lastAt || 0)) / 6e4, day = (state.times || []).filter(t => now - t < 864e5).length;
  return day < MOST_A_DAY && gap >= (busy ? 50 : 170) && (busy || QUIET_HOURS.includes(new Date(now).getUTCHours()));
}

/* ---- choosing and wording a post ---- */
/* This world is play money. Next to a real coin, its trades and prices would read like news, so they stay out. */
const MONEY = /whale|\bSOL\b|price|bought|\bbuy|\bsold|\bsell|trade|trading|\bfees?\b|\block|burn|supply|token|chart|[+\u2212]\d|\d%|\dx\b/i;
const RANK = { inside: 100, knock: 90, moons: 85, hands: 85, climb: 85, mountains: 85, stars: 85, trade: 85, lift: 85, quake: 80, quake0: 70, empty: 62, found: 60, star: 58, famine: 56, slide: 54, rise: 52, fall: 50, summer: 48, night: 46, dawn: 45, hunger: 44, frost: 44, fade: 40, wake: 40, convert: 38, aware: 34, m_leave: 90, m_stay: 86, m_heard: 84, m_calm: 80, m_unheard: 82, m_warm: 74, m_still: 74, m_turned: 57, m_foe: 57, m_flee: 56, m_edge: 53, m_join: 55, m_elder: 51, m_watch: 47, m_store: 46, m_brace: 45, s_rift: 96, s_aurora: 92, s_flood: 88, s_long: 87, s_harvest: 80, s_const: 78, s_seeker: 73, s_summer: 66, s_forget: 64, s_snow: 62, s_rain: 61, s_stream: 60, s_fog: 57, s_hill: 54, s_breeze: 49, s_wind: 47,  old: 24, ambient: 22, birth: 18 };
export const plainTruth = t => t
  .replace(/^You (sold|bought|burned|locked)/, 'A whale $1')
  .replace('is asking you for warmth. A buy would answer them.', 'is asking whoever is out there for warmth.').replace('is asking you for three days without a big sell.', 'is asking whoever is out there for three quiet days.')
  .replace('You left the ground alone for three days.', 'Nobody sold big for three days.').replace('Three days went by and you did not buy.', 'Three days went by and nobody answered.').replace(/^(They asked for \w+\.) You (sold|bought)\./, '$1 A whale $2.').replace(/^Your lock/, "A whale's lock").replace(/^Your trading fee/, 'A trading fee')
  .replace(/ without a trade from you\..*$/, ' without a big trade.')
  .replace('The fees ran out. Trade, or they stop thinking.', 'Trading fees pay for their thinking, and the fees ran out.').replace('move your chart', 'move the chart').replace(/(\d) SOL\b/g, '$1 play SOL');
export function weight(text) { let n = 0; for (const ch of text) { const c = ch.codePointAt(0); n += c <= 4351 || (c >= 8192 && c <= 8205) || (c >= 8208 && c <= 8223) || (c >= 8242 && c <= 8247) ? 1 : 2; } return n; }
export const hasLink = t => /https?:\/\/|www\.|\b[a-z0-9-]+\.(com|org|net|io|ai|app|xyz|fun|dev|co|gg|me|tools|site)\b/i.test(t);
export function compose(e) {
  const truth = e.truth && !MONEY.test(plainTruth(e.truth)) ? `\n\nWhat really happened: ${plainTruth(e.truth)}` : '';
  const text = `“${e.text}”\n\n${e.who}, ${e.role} in ${e.at}. Day ${e.day}${truth}`;
  return weight(text) <= 280 ? text : `“${e.text}”\n\n${e.who}, ${e.role} in ${e.at}. Day ${e.day}`;
}
/* two lines are "the same" if only the names and numbers differ */
export const shape = t => t.replace(/[A-Z][\w']*/g, '#').replace(/\d+/g, '#');
export function choose(state, rest = 45) {
  const recent = state.shapes.slice(-rest), lastKinds = state.kinds.slice(-6);
  const ok = e => e.day >= state.lastDay && !state.posted.includes(e.text) && !recent.includes(shape(e.text)) && weight(compose(e)) <= 280 && !hasLink(compose(e));
  const score = e => (RANK[e.kind] ?? 20) - 14 * lastKinds.filter(k => k === e.kind).length;
  return state.world.log.filter(e => e.id > state.lastEntry - 12 && ok(e)).sort((a, b) => score(b) - score(a) || b.id - a.id)[0];
}
/* move the world on until somebody has something new to say */
export function nextPage(game, state) {
  const S = state.world; advance(game, S);
  let e = choose(state);
  for (let i = 0; !e && i < 4 && !S.over; i++) { advance(game, S); e = choose(state); }
  return e || choose(state, 12);
}
export function remember(state, e, shown) {
  state.posted.push(shown); state.shapes.push(shape(e.text)); state.kinds.push(e.kind); state.lastDay = e.day; state.lastEntry = state.world.log.at(-1).id;
  state.posted = state.posted.slice(-800); state.shapes = state.shapes.slice(-120); state.kinds = state.kinds.slice(-30);
}

/* ---- optional: Claude writes the page, knowing only what the being can sense ---- */
const SEEN = { quake: 'The ground broke and the new land fell sharply.', quake0: 'The ground broke and the new land fell sharply, but nobody was hurt.', summer: 'Sudden great warmth, and the new land rose sharply.', star: 'A star went out and did not return.', rise: 'A mountain appeared overnight.', fall: 'A mountain that had stood for sixty days fell.', night: 'The light has nearly gone and nothing moves.', slide: 'The new land has been a little lower every day for twelve days.', famine: 'The grain stores are empty.', s_breeze: 'Flowers came up overnight on the newest land.', s_rain: 'Warm rain fell and left a pond behind.', s_summer: 'Sudden great heat, and a child was born in it.', s_harvest: 'Every grain store filled to the roof in one day, and there was a feast.', s_aurora: 'Huge moving lights covered the whole sky.', s_wind: 'A cold wind came through and the newest flowers died.', s_snow: 'Snow fell on the newest land and nobody can travel.', s_flood: 'The ground shook, and then water covered the low land and took the grain.', s_rift: 'The land split open and the newest village was lost.', s_const: 'A whole constellation went dark at once. Travellers used to steer by it.', s_long: 'The sun did not come up for a whole day.', s_hill: 'A hill appeared overnight.', s_stream: 'A mountain appeared overnight with a stream running off it.', s_fog: 'Fog has come in over the edge of the world and will not lift.', s_seeker: 'Nothing has happened in the sky for five days. The writer has walked to the edge to look.', s_forget: 'Nothing has happened in the sky for ten days, and people are giving up on it.' };
const VIEW = { faith: 'believes something out there is awake and may care about them', record: 'trusts only what can be measured and written down', doubt: 'distrusts big explanations and prefers practical work' };
export function brief(state, e) {
  const S = state.world, dead = S.graves.filter(g => g.day === e.day).map(g => g.name);
  return `You are writing one journal entry for a small being in an imaginary world.

The world as its people know it: New land forms every day at the eastern edge, and its height is different each day. Land in the west is old and does not change. Two moons hang in the sky and their sizes change. There are stars. Mountains sometimes appear overnight behind the land. Some days are warm, some are cold, and sometimes the ground breaks. Nobody knows why any of this happens.

The writer: ${e.who}, a ${e.role} in the village of ${e.at}, who ${VIEW[e.lean]}.
Today is day ${e.day}. ${SEEN[e.kind] || ''}${dead.length ? ' The dead: ' + dead.join(', ') + '.' : ''}
A plain version of what the writer has to say, to rewrite and not to copy: ${e.text}
Earlier entries by others, do not echo their ideas or phrasing:
${state.posted.slice(-12).map(t => '- ' + t).join('\n') || '- none'}

Write one or two sentences, at most 26 words, in the first person. Use plain words and one concrete, particular detail. The writer knows only what is listed here and guesses honestly about the cause. No hashtags, no emoji, no title and no quotation marks.

Reply with the entry only.`;
}
async function claudeLine(state, e) {
  const res = await fetch((process.env.ANTHROPIC_API_BASE || 'https://api.anthropic.com') + '/v1/messages', { method: 'POST', headers: { 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: process.env.CLAUDE_MODEL || 'claude-sonnet-5-6', max_tokens: 2000, messages: [{ role: 'user', content: brief(state, e) }] }), signal: AbortSignal.timeout(90000) });
  if (!res.ok) throw new Error(`Claude answered ${res.status}.`);
  const t = ((await res.json()).content || []).filter(c => c.type === 'text').map(c => c.text).join(' ').replace(/\s+/g, ' ').replace(/^["“]+|["”]+$/g, '').trim();
  if (!t || weight(compose({ ...e, text: t })) > 280 || hasLink(t) || /[@#$]/.test(t)) throw new Error('Claude\'s line did not fit the rules.');
  return t;
}
/* The big discoveries keep their fixed wording. */
const FIXED = new Set(['inside', 'knock', 'moons', 'hands', 'climb', 'mountains', 'stars', 'trade', 'lift']);

/* ---- the picture: the real game, opened at the right spot ---- */
export async function picture(S, e, file) {
  const { chromium } = await import('playwright');
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 900 }, deviceScaleFactor: 2 });
    await page.addInitScript(json => { window.__still = true; localStorage.setItem('underchart-2', json); }, JSON.stringify({ ...S, over: null, fx: [], ...(['s_fog', 's_seeker', 's_forget'].includes(e.kind) ? {} : { fog: null }) }));
    await page.goto(pathToFileURL(GAME).href);
    await page.addStyleTag({ content: '#stage{height:675px!important}#nav,#card,#end,#tip,#toast,#grab,#rungs{display:none!important}' });
    const edge = new Set(['quake', 'quake0', 'summer', 'rise', 'slide', 'star', 'knock', 'inside', 's_breeze', 's_rain', 's_summer', 's_harvest', 's_aurora', 's_wind', 's_snow', 's_flood', 's_rift', 's_const', 's_long', 's_hill', 's_stream', 's_fog', 's_seeker', 's_forget']);
    const home = S.vill.find(v => v.name === e.at); const rift = e.kind === 's_rift' ? (S.marks || []).filter(m => m.k === 'chasm').at(-1) : null;
    await page.evaluate(({ t, z }) => { const c = window.__cam; c.zt = z; if (t !== null) { c.follow = false; c.to = t - 1200 * .24 / 2 / z; } }, { t: rift ? rift.t : edge.has(e.kind) || !home ? null : home.t, z: edge.has(e.kind) ? 17 : 22 });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(1800);
    /* the sky as it was at that moment */
    const sky = { s_rain: ['rain', 2600], s_summer: ['summer', 3200], s_harvest: ['harvest', 3200], s_aurora: ['aurora', 5200], s_snow: ['snow', 3600], s_wind: ['cold', 1600], s_flood: ['flood', 5600] }[e.kind];
    if (sky) { await page.evaluate(k => window.__world().fx.push({ kind: k, v: .1 }), sky[0]); await page.waitForTimeout(sky[1]); }
    await page.locator('#stage').screenshot({ path: file });
  } finally { await browser.close(); }
}

/* ---- talking to X ---- */
async function call(path, body) {
  const url = API + path, res = await fetch(url, { method: 'POST', headers: { Authorization: 'Bearer ' + TOKEN, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(60000) });
  const raw = await res.text(); let data; try { data = JSON.parse(raw); } catch { data = {}; }
  if (!res.ok) {
    const hint = { 401: 'X did not accept the sign-in.', 402: 'The X developer account is out of credit.', 403: 'X refused. The token probably needs tweet.write and media ticked, or the account is locked.', 429: 'Too many requests. It will try again next run.' }[res.status] || '';
    throw new Error(`X answered ${res.status}. ${hint} ${raw.slice(0, 300)}`);
  }
  return data;
}
async function send(text, image) {
  const body = { text, made_with_ai: true };
  if (image) {
    let up; try { up = await call('/2/media/upload', { media: readFileSync(image).toString('base64'), media_category: 'tweet_image' }); } catch (err) { throw new Error('The picture was refused. ' + err.message); }
    const id = up?.data?.id; if (!id) throw new Error('X did not return an id for the picture.');
    body.media = { media_ids: [String(id)] };
  }
  const out = await call('/2/tweets', body);
  if (!out?.data?.id) throw new Error('X did not confirm the post.');
  return out.data.id;
}

/* ---- one run ---- */
async function main() {
  const game = loadGame(), file = at('state/world.json'), problems = [];
  if (LIVE && existsSync(at('PAUSED'))) throw new Error('Paused, so nothing was posted.');
  if (LIVE && !TOKEN) throw new Error('Not signed in to X, so nothing was posted.');
  const state = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : newWorld(game, 2026);
  const save = () => { if (LIVE) { mkdirSync(at('state'), { recursive: true }); writeFileSync(file, JSON.stringify(state)); } };
  const out = at('preview'); mkdirSync(out, { recursive: true });
  console.log(LIVE ? 'LIVE: posts will go to X.' : 'PREVIEW: nothing will be posted.');

  /* 1. project updates: one text file is one post, with an optional picture of the same name */
  const files = existsSync(at('updates')) ? readdirSync(at('updates')).filter(f => /\.txt$/i.test(f) && !state.sent.includes(f)).sort() : [];
  let sent = 0;
  for (const f of files) {
    if (sent >= MAX_UPDATES) { console.log(`${f} waits for the next run.`); continue; }
    const text = readFileSync(at('updates', f), 'utf8').replace(/\r/g, '').trim(), stem = basename(f, extname(f));
    const pic = PICTURES && ['.png', '.jpg', '.jpeg', '.webp'].map(x => stem + x).find(x => existsSync(at('updates', x)));
    if (!text) { problems.push(`${f} is empty.`); continue; }
    if (weight(text) > 280) { problems.push(`${f} is ${weight(text)} characters. The limit is 280.`); continue; }
    if (hasLink(text) && !ALLOW_LINKS) { problems.push(`${f} has a link, which costs more. Set ALLOW_LINKS to on if you want it.`); continue; }
    sent++;
    console.log(`\n--- update: ${f}${pic ? ' + ' + pic : ''}\n${text}`);
    if (!LIVE) { writeFileSync(join(out, `update-${stem}.txt`), text); continue; }
    try {
      console.log('posted', await send(text, pic && at('updates', pic)));
      state.sent.push(f); save();
    } catch (err) { problems.push(`${f}: ${err.message}`); }
  }

  /* 2. the journal page */
  if (process.env.EVENT === 'push') console.log('\nNew update files only, so the journal page waits for its usual time.');
  else if (LIVE && !due(state)) console.log('\nIt is not time for a page yet.');
  else {
    if (state.world.over) { const g = state.generation + 1; Object.assign(state, newWorld(game, 2026 + g * 7919), { posted: state.posted, shapes: state.shapes, kinds: state.kinds, generation: g, sent: state.sent, lastAt: state.lastAt, times: state.times }); }
    const e = nextPage(game, state);
    if (!e) console.log('\nNothing new worth posting this time.');
    else {
      let line = e.text;
      if (process.env.ANTHROPIC_API_KEY && !FIXED.has(e.kind)) try { line = await claudeLine(state, e); } catch (err) { console.log('Using the scripted line. ' + err.message); }
      const text = compose({ ...e, text: line }), shot = join(out, 'today.png'); let pic = PICTURES ? shot : null;
      if (PICTURES) try { await picture(state.world, e, shot); } catch (err) { pic = null; problems.push('The picture failed, so this went without one: ' + err.message.split('\n')[0]); }
      writeFileSync(join(out, 'today.txt'), text); console.log(`\n--- journal page (${weight(text)} of 280)\n${text}`);
      try {
        if (LIVE && pic) try { console.log('posted', await send(text, pic)); } catch (err) { if (!/^(The picture was refused|X did not return an id for the picture)/.test(err.message)) throw err; problems.push('Posted without the picture. ' + err.message); console.log('posted', await send(text)); }
        else if (LIVE) console.log('posted', await send(text));
        remember(state, e, line); state.lastAt = Date.now(); state.times = [...(state.times || []), state.lastAt].slice(-60); save();
      } catch (err) { problems.push('Journal page: ' + err.message); }
    }
  }
  if (problems.length) { console.error('\nProblems:\n- ' + problems.join('\n- ')); process.exitCode = 1; }
}
/* asked first on every run, so that the bot only signs in when it has something to say */
function ask() {
  const file = at('state/world.json'), state = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : { lastAt: 0, sent: [] };
  const updates = existsSync(at('updates')) && readdirSync(at('updates')).some(f => /\.txt$/i.test(f) && !state.sent.includes(f));
  const paused = existsSync(at('PAUSED')), yes = paused ? false : LIVE ? updates || process.env.EVENT !== 'push' && due(state) : process.env.EVENT !== 'schedule';
  console.log(paused ? 'Paused. Nothing will be posted until x/PAUSED is removed.' : yes ? 'Yes.' : 'Not yet.'); if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `due=${yes}\n`);
}
if (process.argv[2] === '--due') ask();
else if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main().catch(e => { console.error(e.message); process.exitCode = 1; });
