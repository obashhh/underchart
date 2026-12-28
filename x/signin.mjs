// Signs in to X. X gives a new refresh token every time and the old one stops working,
// so the new one is locked with the client secret and kept for the next run. Nothing here is ever printed.
import { readFileSync, writeFileSync, existsSync, mkdirSync, appendFileSync } from 'node:fs';
import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url)), FILE = join(HERE, 'state/signin.json'), API = process.env.X_API_BASE || 'https://api.x.com';
const { X_CLIENT_ID: ID, X_CLIENT_SECRET: SECRET, X_REFRESH_TOKEN: FIRST } = Object.fromEntries(['X_CLIENT_ID', 'X_CLIENT_SECRET', 'X_REFRESH_TOKEN'].map(k => [k, (process.env[k] || '').trim()]));
const key = () => Buffer.from(hkdfSync('sha256', SECRET, 'underchart', 'x sign-in', 32));
export const lock = t => { const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', key(), iv), d = Buffer.concat([c.update(t, 'utf8'), c.final()]); return [iv, c.getAuthTag(), d].map(b => b.toString('base64')).join('.'); };
export const unlock = s => { const [iv, tag, d] = s.split('.').map(p => Buffer.from(p, 'base64')), c = createDecipheriv('aes-256-gcm', key(), iv); c.setAuthTag(tag); return Buffer.concat([c.update(d), c.final()]).toString('utf8'); };
const mark = () => createHmac('sha256', key()).update(FIRST).digest('hex');           // tells whether the secret on GitHub was replaced by hand

async function main() {
  const missing = Object.entries({ X_CLIENT_ID: ID, X_CLIENT_SECRET: SECRET, X_REFRESH_TOKEN: FIRST }).filter(([, v]) => !v).map(([k]) => k);
  if (missing.length) throw new Error('Missing secrets: ' + missing.join(', '));
  let token = FIRST;
  if (existsSync(FILE)) try { const s = JSON.parse(readFileSync(FILE, 'utf8')); if (s.from === mark()) token = unlock(s.next); } catch { console.log('The saved sign-in could not be opened, so this uses X_REFRESH_TOKEN.'); }
  const res = await fetch(API + '/2/oauth2/token', { method: 'POST', headers: { Authorization: 'Basic ' + Buffer.from(`${ID}:${SECRET}`).toString('base64'), 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: token }), signal: AbortSignal.timeout(60000) });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || !j.access_token) throw new Error(`X would not sign in (${res.status}${/^[a-z_]+$/.test(j.error || '') ? ', ' + j.error : ''}). ` + (res.status === 401 ? 'Check X_CLIENT_ID and X_CLIENT_SECRET.' : 'Generate a new access token on X, with "Include refresh token" ticked, and save the refresh token as X_REFRESH_TOKEN.'));
  if (process.env.GITHUB_ACTIONS) for (const t of [j.access_token, j.refresh_token]) if (t) console.log('::add-mask::' + t);
  mkdirSync(dirname(FILE), { recursive: true }); writeFileSync(FILE, JSON.stringify({ from: mark(), next: lock(j.refresh_token || token) }));
  if (process.env.GITHUB_ENV) appendFileSync(process.env.GITHUB_ENV, `X_ACCESS_TOKEN=${j.access_token}\n`);
  const can = String(j.scope || '').split(' '), lacks = [['tweet.write', can.includes('tweet.write')], ['media', can.includes('media') || can.includes('media.write')]].filter(([, ok]) => !ok).map(([k]) => k);
  console.log('Signed in to X.' + (j.scope && lacks.length ? ` This token is missing: ${lacks.join(', ')}. Generate it again with those ticked.` : ''));
  if (process.env.WHO === 'yes') { console.log('X lists these permissions: ' + can.filter(c => /^[a-z.]+$/.test(c)).join(' ')); const r = await fetch(API + '/2/users/me', { headers: { Authorization: 'Bearer ' + j.access_token }, signal: AbortSignal.timeout(60000) }), u = await r.json().catch(() => ({})); console.log(r.ok && u.data ? `The account is @${u.data.username}.` : `Signed in, but X answered ${r.status} when asked which account this is.${r.status === 402 ? ' The developer account needs credit.' : ''}`); }
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main().catch(e => { console.error(e.message); process.exitCode = 1; });
