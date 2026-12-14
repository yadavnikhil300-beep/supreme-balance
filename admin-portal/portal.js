'use strict';
const $ = id => document.getElementById(id);
const KEY = 'supreme-balance-admin';           // kept for this browser tab only
const firebase = createFirebase(FIREBASE_CONFIG, {
  ...globalThis.FIREBASE_HOSTS,
  session: JSON.parse(sessionStorage.getItem(KEY) || 'null'),
  onSession: s => s ? sessionStorage.setItem(KEY, JSON.stringify(s)) : sessionStorage.removeItem(KEY)
});
let coupons = [], flags = null, editing = null;

let hide = 0;
function say(text, bad) {
  $('status').textContent = text; $('status').className = bad ? 'bad' : ''; $('status').hidden = !text;
  clearTimeout(hide); if (!bad) hide = setTimeout(() => { $('status').hidden = true; }, 6000);
}
const explain = e => e.code === 'PERMISSION_DENIED' ? 'This account is not allowed to do that. Check that admins/' + firebase.uid + ' exists in Firestore.'
  : e.code === 'NETWORK' ? 'No connection to Firebase.'
  : /INVALID_LOGIN|INVALID_PASSWORD|EMAIL_NOT_FOUND/.test(e.message) ? 'Wrong email or password.' : e.message;
// Runs one action with its button disabled, and reports what went wrong.
async function run(button, work) {
  if (button) button.disabled = true;
  try { await work(); } catch (e) { say(explain(e), true); } finally { if (button) button.disabled = false; }
}

/* ---- Sign-in ---- */
async function enter() {
  if (!await firebase.get('admins/' + firebase.uid)) {
    const uid = firebase.uid;
    leave();
    throw new Error('Signed in, but this account is not an admin.\nCreate the document admins/' + uid + ' in the Firestore console, then sign in again.');
  }
  await load();
  $('login').hidden = true; $('app').hidden = $('signOut').hidden = false;
}
function leave() { firebase.signOut(); $('app').hidden = $('signOut').hidden = true; $('login').hidden = false; }
$('login').onsubmit = e => {
  e.preventDefault();
  run(e.submitter, async () => {
    await firebase.signInWithPassword($('email').value.trim(), $('password').value);
    $('password').value = '';
    await enter(); say('');
  });
};
$('signOut').onclick = leave;

/* ---- Data ---- */
async function load() {
  const [cfg, open, codes] = await Promise.all([firebase.get('config/app'), firebase.list('coupons', { limit: 5000 }), firebase.list('coupon_codes', { limit: 5000 })]);
  flags = { ...AppConfig.DEFAULTS, ...(cfg && cfg.data) };
  const secret = new Map(codes.map(d => [d.id, d.data]));
  coupons = open.map(d => ({ id: d.id, ...secret.get(d.id), ...d.data })).sort((a, b) => a.brand.localeCompare(b.brand));
  showFlags(); showRows();
}
function showFlags() {
  $('ads').checked = flags.ADS_ENABLED; $('live').checked = flags.COUPONS_LIVE;
  $('hours').value = +(flags.COUPON_COOLDOWN_SECONDS / 3600).toFixed(4);
}
$('flags').onsubmit = e => {
  e.preventDefault();
  const next = { ADS_ENABLED: $('ads').checked, COUPONS_LIVE: $('live').checked, COUPON_COOLDOWN_SECONDS: Math.round($('hours').value * 3600) };
  const turnsOn = ['ADS_ENABLED', 'COUPONS_LIVE'].filter(k => next[k] && !flags[k]);
  if (turnsOn.length && !confirm('Turn on ' + turnsOn.join(' and ') + ' for every player?')) return showFlags();
  run(e.submitter, async () => {
    await firebase.commit([firebase.set('config/app', next)]);
    flags = next; showFlags(); say('Saved. Games pick this up the next time they are opened or resumed, within about 10 minutes.');
  });
};

function cell(row, text, cls) { const td = row.insertCell(); td.textContent = text; if (cls) td.className = cls; return td; }
function showRows() {
  $('rows').replaceChildren(); $('none').hidden = coupons.length > 0; $('count').textContent = '(' + coupons.length + ')';
  for (const c of coupons) {
    const row = $('rows').insertRow(), old = c.expires_at && c.expires_at < new Date();
    cell(row, c.brand); cell(row, c.title);
    cell(row, '').append(Object.assign(document.createElement('code'), { textContent: c.code || 'missing' }));
    cell(row, c.coin_cost, 'num'); cell(row, c.expires_at ? c.expires_at.toLocaleDateString() : 'None');
    cell(row, old ? 'Expired' : c.active ? 'Live' : 'Paused', 'tag ' + (old ? 'old' : c.active ? 'on' : 'off'));
    const act = cell(row, ''), button = (text, work, cls) => {
      const b = Object.assign(document.createElement('button'), { textContent: text, className: cls || '' });
      b.onclick = () => run(b, work); act.append(b);
    };
    button('Edit', async () => openEdit(c));
    button(c.active ? 'Pause' : 'Show', async () => { await firebase.commit([firebase.set('coupons/' + c.id, { active: !c.active }, { merge: true, exists: true })]); await load(); });
    button('Delete', async () => {
      if (!confirm('Delete ' + c.brand + ', ' + c.title + '? Players who already redeemed it keep their code.')) return;
      await firebase.commit(Coupons.removal(firebase, c.id)); await load(); say('Deleted.');
    }, 'bad');
  }
}

/* ---- Add and edit ---- */
const localDay = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
function openEdit(c) {
  const f = $('edit').elements;
  editing = c; $('edit').reset(); $('edit').hidden = false;
  $('editTitle').textContent = c ? 'Edit coupon' : 'New coupon';
  f.active.checked = c ? c.active : true;
  if (c) {
    for (const k of ['brand', 'title', 'code', 'coin_cost', 'affiliate_url', 'description', 'terms']) f[k].value = c[k] ?? '';
    f.expires_at.value = c.expires_at ? localDay(c.expires_at) : '';
  }
  $('edit').scrollIntoView({ block: 'nearest' }); f.brand.focus();
}
$('add').onclick = () => openEdit(null);
$('cancel').onclick = () => { $('edit').hidden = true; };
$('edit').onsubmit = e => {
  e.preventDefault();
  const f = $('edit').elements, c = { source: editing ? editing.source : 'manual', active: f.active.checked, coin_cost: Number(f.coin_cost.value) };
  for (const k of ['brand', 'title', 'code', 'affiliate_url', 'description', 'terms']) c[k] = f[k].value.trim();
  c.expires_at = f.expires_at.value ? new Date(f.expires_at.value + 'T23:59:59') : null;
  const bad = Coupons.problems(c);
  if (coupons.some(x => x !== editing && Coupons.key(x.brand, x.code) === Coupons.key(c.brand, c.code))) bad.push('this brand already has that code');
  if (bad.length) return say('Not saved: ' + bad.join(', ') + '.', true);
  run(e.submitter, async () => {
    await firebase.commit(Coupons.writes(firebase, editing ? editing.id : crypto.randomUUID(), c));
    $('edit').hidden = true; await load(); say('Saved and live in the database.');
  });
};

/* ---- Scraper ---- */
$('sync').onclick = () => run($('sync'), async () => {
  say('Reading the website…');
  const res = await fetch('/api/sync', { method: 'POST', headers: { Authorization: 'Bearer ' + await firebase.token() } });
  const r = await res.json();
  if (!res.ok) throw new Error(r.error);
  await load();
  say(`Sync finished. ${r.added} added, ${r.updated} updated, ${r.duplicates} already listed, ${r.expired} expired, ${r.invalid} skipped as incomplete.` +
      (r.added && !r.published ? '\nNew coupons are paused. Check them, then press Show.' : '') + (r.notes.length ? '\n' + r.notes.join('\n') : ''));
});

if (!firebase) $('setup').hidden = false;
else if (firebase.uid) enter().catch(e => { leave(); say(explain(e), true); });
else $('login').hidden = false;
