// Reads coupons from the websites or APIs in scraper_config.json into the game's database.
//   Admin Portal button      uses the signed-in admin's permission
//   npm run scrape:test      prints what it finds, changes nothing, needs no Firebase
//   npm run scrape           for scheduled runs, needs a service account (see README.md)
import { readFile } from 'node:fs/promises';
import { createHash, createSign } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import * as cheerio from 'cheerio';
import '../src/app-config.js';
import '../src/firebase-rest.js';
import '../admin-portal/coupons.js';

const AGENT = 'CouponSync/1.0';
const isTodo = v => !v || String(v).startsWith('TODO');
export const readConfig = async () => JSON.parse(await readFile(new URL('./scraper_config.json', import.meta.url), 'utf8'));

/* ---- Fetching ---- */
async function fetchText(url, headers = {}) {
  const res = await fetch(url, { headers: { 'User-Agent': AGENT, ...headers }, signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`${new URL(url).host} answered ${res.status}`);
  return res.text();
}
// robots.txt: the longest matching rule for every robot wins, and Allow wins a tie.
export function robotsAllow(text, path) {
  let mine = false, inRules = false, best = { length: -1, allow: true };
  for (const line of text.split(/\r?\n/)) {
    const [, key, value] = line.replace(/#.*/, '').match(/^\s*([\w-]+)\s*:\s*(.*?)\s*$/) || [];
    if (!key) continue;
    const k = key.toLowerCase();
    if (k === 'user-agent') { if (inRules) { mine = false; inRules = false; } if (value === '*') mine = true; continue; }
    if (k !== 'allow' && k !== 'disallow') continue;
    inRules = true;
    if (!mine || !value) continue;
    const pattern = new RegExp('^' + value.replace(/[.+?^{}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\$$/, '$$'));
    if (pattern.test(path) && (value.length > best.length || (value.length === best.length && k === 'allow'))) best = { length: value.length, allow: k === 'allow' };
  }
  return best.allow;
}
async function checkRobots(url) {
  const u = new URL(url);
  let text = '';
  try { text = await fetchText(u.origin + '/robots.txt'); } catch (e) { return; }   // none published
  if (!robotsAllow(text, u.pathname + u.search)) throw new Error(`${u.host} does not allow automated reading of this page (robots.txt). Use their API or coupon feed instead.`);
}

/* ---- Extracting ---- */
const dig = (o, path) => path ? path.split('.').reduce((v, k) => v == null ? v : v[k], o) : o;
function extract(source, body) {
  if (source.type === 'json') {
    const items = dig(JSON.parse(body), source.json.items);
    if (!Array.isArray(items)) throw new Error(`${source.name}: no list found at json.items "${source.json.items}"`);
    return items.map(it => Object.fromEntries(Object.entries(source.json.fields).map(([k, p]) => [k, dig(it, p)])));
  }
  const $ = cheerio.load(body);
  return $(source.html.item).toArray().map(node => Object.fromEntries(Object.entries(source.html.fields).map(([k, rule]) => {
    const { selector, attr } = typeof rule === 'string' ? { selector: rule } : rule;
    const hit = selector ? $(node).find(selector).first() : $(node);
    return [k, attr ? hit.attr(attr) : hit.text().replace(/\s+/g, ' ')];
  })));
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
// null: no date given. undefined: there is a date but it can't be read, so the coupon is skipped.
// A date without a time lasts to the end of that day. 05/12/2026 is read day first.
export function parseExpiry(raw, zone = '+05:30') {
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw === 'number') return new Date(raw < 1e11 ? raw * 1000 : raw);
  const s = String(raw).trim();
  if (!s) return null;
  if (/^\d{4}-\d\d-\d\d[T ]\d\d:\d\d/.test(s)) { const d = new Date(/(Z|[+-]\d\d:?\d\d)$/.test(s) ? s : s.replace(' ', 'T') + zone); return isNaN(d) ? undefined : d; }
  let m, y, mo, d;
  if ((m = s.match(/(\d{4})-(\d{1,2})-(\d{1,2})/))) [, y, mo, d] = m;
  else if ((m = s.match(/(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/))) [, d, mo, y] = m;
  else if ((m = s.match(/(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]{3})[a-z]*\.?,?\s+(\d{4})/i))) { [, d, mo, y] = m; mo = MONTHS.indexOf(mo.toLowerCase()) + 1; }
  else if ((m = s.match(/([a-z]{3})[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})/i))) { [, mo, d, y] = m; mo = MONTHS.indexOf(mo.toLowerCase()) + 1; }
  else return undefined;
  const two = n => String(n).padStart(2, '0'), day = new Date(Date.UTC(y, mo - 1, d));
  if (day.getUTCMonth() !== mo - 1 || day.getUTCDate() !== Number(d)) return undefined;
  return new Date(`${y}-${two(mo)}-${two(d)}T23:59:59${zone}`);
}

/* ---- Syncing ---- */
export async function syncCoupons({ firebase, config, dryRun = false }) {
  const result = { added: 0, updated: 0, duplicates: 0, expired: 0, invalid: 0, published: !!config.auto_publish, notes: [], coupons: [] };
  const sources = config.sources.filter(s => s.enabled);
  if (!sources.length) throw new Error('No source is enabled in scraper/scraper_config.json.');
  if (sources.some(s => isTodo(s.url))) throw new Error('No website set yet. Put its address in scraper/scraper_config.json, where it says TODO.');

  const known = new Map(), open = new Map();
  if (!dryRun) {
    for (const d of await firebase.list('coupon_codes', { limit: 5000 })) known.set(Coupons.key(d.data.brand, d.data.code), d);
    for (const d of await firebase.list('coupons', { limit: 5000 })) open.set(d.id, d.data);
  }
  const seen = new Set(), writes = [];
  let working = 0;

  for (const source of sources) {
    let items;
    try {                                      // one broken site doesn't stop the others
      if (source.type !== 'json') await checkRobots(source.url);
      const headers = { ...source.headers };
      if (source.auth && !isTodo(source.auth.value)) {
        const v = source.auth.value;         // "env:NAME" reads the secret from an environment variable
        headers[source.auth.header] = v.startsWith('env:') ? process.env[v.slice(4)] || '' : v;
      }
      items = extract(source, await fetchText(source.url, headers));
      working++;
    } catch (e) { result.notes.push(`${source.name}: ${e.message}`); continue; }
    if (!items.length) result.notes.push(`${source.name}: the page loaded but no coupons matched. Check the selectors.`);

    for (const raw of items) {
      const clean = k => String(raw[k] ?? '').trim(), expires = parseExpiry(raw.expires_at, config.timezone);
      let link = clean('affiliate_url');
      try { link = link && new URL(link, source.url).href; } catch (e) { link = ''; }
      const c = { brand: clean('brand') || source.brand || '', title: clean('title'), code: clean('code'), description: clean('description'), terms: clean('terms'),
                  affiliate_url: link.startsWith('https:') ? link : '', expires_at: expires || null, source: source.name,
                  coin_cost: config.default_coin_cost, active: !!config.auto_publish };
      if (expires === undefined || Coupons.problems(c).length) { result.invalid++; continue; }
      if (c.expires_at && c.expires_at <= new Date()) { result.expired++; continue; }
      const key = Coupons.key(c.brand, c.code);
      if (seen.has(key)) { result.duplicates++; continue; }
      seen.add(key);

      const old = known.get(key);
      if (!old) {
        result.added++; result.coupons.push(c);
        if (!dryRun) writes.push(Coupons.writes(firebase, createHash('sha256').update(key).digest('hex').slice(0, 24), c));
      } else if (open.get(old.id)?.source === source.name && changed(old.data, c)) {
        result.updated++;                      // your coin cost and paused/live choice are left alone
        writes.push(Coupons.writes(firebase, old.id, c, ['brand', 'title', 'terms', 'description', 'expires_at']));
      } else result.duplicates++;
    }
  }
  if (!working) throw new Error(result.notes.join('\n'));
  for (let i = 0; i < writes.length; i += 100) await firebase.commit(writes.slice(i, i + 100).flat());
  return result;
}
const changed = (a, b) => ['title', 'terms', 'affiliate_url'].some(k => (a[k] || '') !== (b[k] || '')) || (a.expires_at?.getTime() || 0) !== (b.expires_at?.getTime() || 0);

/* ---- Command line ---- */
// Exchanges a service account key for an access token, without the Google SDK.
async function serviceToken(keyFile) {
  const key = JSON.parse(await readFile(keyFile, 'utf8')), b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url'), now = Math.floor(Date.now() / 1000);
  const head = b64({ alg: 'RS256', typ: 'JWT' }) + '.' + b64({ iss: key.client_email, scope: 'https://www.googleapis.com/auth/datastore', aud: key.token_uri, iat: now, exp: now + 3600 });
  const assertion = head + '.' + createSign('RSA-SHA256').update(head).sign(key.private_key, 'base64url');
  const res = await fetch(key.token_uri, { method: 'POST', body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }) });
  const r = await res.json();
  if (!res.ok) throw new Error('Service account refused: ' + (r.error_description || r.error));
  return r.access_token;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const dryRun = process.argv.includes('--dry-run'), config = await readConfig();
    let firebase = null;
    if (!dryRun) {
      const keyFile = process.env.GOOGLE_APPLICATION_CREDENTIALS;
      if (!keyFile) throw new Error('Set GOOGLE_APPLICATION_CREDENTIALS to your service account file, or use the button in the Admin Portal.');
      const token = await serviceToken(keyFile);
      firebase = createFirebase(FIREBASE_CONFIG, { getToken: async () => token });
      if (!firebase) throw new Error('Fill in src/app-config.js first.');
    }
    const r = await syncCoupons({ firebase, config, dryRun });
    if (dryRun) console.table(r.coupons.map(c => ({ brand: c.brand, title: c.title, code: c.code, expires: c.expires_at?.toISOString() ?? 'none' })));
    console.log(`${dryRun ? 'Test only, nothing saved. ' : ''}${r.added} new, ${r.updated} updated, ${r.duplicates} already listed, ${r.expired} expired, ${r.invalid} incomplete.`);
    r.notes.forEach(n => console.log(n));
  } catch (e) { console.error(e.message); process.exitCode = 1; }
}
