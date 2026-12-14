/* Rewards: coins for partner coupons, at most one per cooldown.
   The server decides: firestore.rules checks its own clock and hands out a code only
   after a valid claim. The countdown here is just a picture of that decision.
   Loads after the game, and uses its $, save, persist, refreshCoins, sfx, COIN and copyText. */
const AUTH_KEY = 'supreme-balance-player';
const firebase = createFirebase(FIREBASE_CONFIG, {
  session: (() => { try { return JSON.parse(localStorage.getItem(AUTH_KEY)); } catch (e) { return null; } })(),
  onSession: s => { try { s ? localStorage.setItem(AUTH_KEY, JSON.stringify(s)) : localStorage.removeItem(AUTH_KEY); } catch (e) {} }
});

const Rewards = (() => {
  let tab = 'store', status = 'loading', coupons = [], owned = new Set();
  let lastClaim = 0;                         // server time of the newest claim, ms
  let busy = false, armed = null, note = '', loading = null, wasWaiting = false;

  // Coins that came from ads never buy coupons: AdMob forbids ad rewards with real-world value.
  const spendable = () => Math.max(0, save.coins - save.bonus);
  const waitLeft = () => lastClaim && firebase ? Math.max(0, lastClaim + AppConfig.COUPON_COOLDOWN_SECONDS * 1000 - firebase.now()) : 0;
  const two = n => String(n).padStart(2, '0');
  function clockText(ms) {
    const s = Math.ceil(ms / 1000);
    return two(Math.floor(s / 3600)) + 'h ' + two(Math.floor(s / 60) % 60) + 'm ' + two(s % 60) + 's';
  }
  const dateText = d => d ? 'Valid until ' + new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : 'No end date given';
  const safeLink = u => { try { return new URL(u).protocol === 'https:' ? u : ''; } catch (e) { return ''; } };
  const expired = c => !!c.expires_at && c.expires_at.getTime() <= firebase.now();

  /* ---- Server ---- */
  function load() {
    if (!loading) loading = fetchAll().finally(() => { loading = null; render(); });
    return loading;
  }
  async function fetchAll(again = true) {
    if (!await AppConfig.refresh(firebase, true)) { status = firebase ? 'offline' : 'soon'; return; }
    if (!AppConfig.COUPONS_LIVE) { status = 'soon'; return; }
    try {
      await firebase.signInAnonymously();
      const me = 'users/' + firebase.uid;
      const [offers, player, claims] = await Promise.all([
        firebase.list('coupons', { where: ['active', true] }), firebase.get(me), firebase.list(me + '/redemptions')
      ]);
      coupons = offers.map(d => ({ id: d.id, ...d.data })).filter(c => !expired(c)).sort((a, b) => a.coin_cost - b.coin_cost);
      lastClaim = player ? player.data.last_coupon_claimed_at.getTime() : 0;
      owned = new Set(claims.map(d => d.id));
      await settle();
      for (const d of claims) if (!save.redeemed.some(r => r.id === d.id)) await collect(d.id, d.data.claimed_at);
      status = 'ready';
    } catch (e) {
      // The saved sign-in is no longer valid: start a new one, once.
      if (again && /TOKEN|USER_NOT_FOUND|USER_DISABLED|UNAUTHENTICATED/.test(e.code + e.message)) { firebase.signOut(); return fetchAll(false); }
      status = 'offline';
    }
  }

  // Fetches the code of a coupon this player has redeemed, and keeps it on the phone.
  async function collect(id, when) {
    const doc = await firebase.get('coupon_codes/' + id);
    if (!doc || save.redeemed.some(r => r.id === id)) return;
    const c = doc.data;
    save.redeemed.unshift({ id, brand: c.brand, title: c.title, code: c.code, link: safeLink(c.affiliate_url), terms: c.terms,
                            expires: c.expires_at ? c.expires_at.getTime() : null, at: when.getTime() });
    persist();
  }

  // A claim is written down before it is sent, so losing the connection or closing the
  // app halfway never loses coins: here the server says whether it went through.
  async function settle() {
    const claim = save.claim;
    if (!claim) return true;
    const doc = claim.uid === firebase.uid ? await firebase.get('users/' + claim.uid + '/redemptions/' + claim.id) : null;
    if (!doc) { refund(); return false; }
    owned.add(claim.id);
    await collect(claim.id, doc.data.claimed_at);
    save.claim = null; persist();
    return true;
  }
  function refund() {
    save.coins += save.claim.cost; save.claim = null;
    persist(); refreshCoins();
  }

  async function redeem(c) {
    if (busy || loading || save.claim || waitLeft() > 0 || owned.has(c.id) || spendable() < c.coin_cost) return;
    busy = true; armed = null; note = '';
    save.coins -= c.coin_cost;               // both in one save, so neither can happen alone
    save.claim = { id: c.id, cost: c.coin_cost, uid: firebase.uid };
    persist(); refreshCoins(); render();
    const me = 'users/' + firebase.uid;
    try {
      const r = await firebase.commit([
        firebase.set(me, { last_coupon_id: c.id }, { serverTime: ['last_coupon_claimed_at'] }),
        firebase.set(me + '/redemptions/' + c.id, { coin_cost: c.coin_cost }, { exists: false, serverTime: ['claimed_at'] })
      ]);
      lastClaim = Date.parse(r.commitTime);
      owned.add(c.id);
    } catch (e) {
      if (e.http >= 400 && e.http < 500) {   // a clear no
        refund(); busy = false;
        await load();
        note = waitLeft() > 0 ? 'The next coupon isn’t unlocked yet. Your coins are back.' : 'That coupon isn’t available any more. Your coins are back.';
        return render();
      }
    }
    try {
      if (await settle()) { tab = 'mine'; sfx.win(3); } else note = 'No connection, so nothing was redeemed. Your coins are back.';
    } catch (e) { note = 'The connection dropped. We’ll finish this, or return your coins, when you’re back online.'; }
    busy = false;
    render();
  }

  /* ---- Screen ---- */
  function el(tag, cls, text) {              // text only: coupon details come from outside
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }
  const message = (title, text) => { const m = el('div', 'empty'); m.append(el('h3', '', title), el('p', '', text)); return m; };

  function redeemButton(c) {
    const b = el('button', 'btn'), left = waitLeft(), short = c.coin_cost - spendable();
    b.disabled = true;
    if (owned.has(c.id)) b.textContent = 'Redeemed';
    else if (save.claim && save.claim.id === c.id) b.textContent = 'Redeeming…';
    else if (left > 0) { b.dataset.wait = ''; b.textContent = 'Unlocks in ' + clockText(left); }
    else if (short > 0) b.textContent = 'Need ' + short + ' more coins';
    else {
      b.disabled = busy || !!save.claim; b.classList.add('primary');
      b.innerHTML = (armed === c.id ? 'Tap again to spend ' : 'Redeem for ') + COIN + ' ' + Number(c.coin_cost);
      b.onclick = () => { if (armed === c.id) redeem(c); else { armed = c.id; render(); } };
    }
    return b;
  }
  function storeCard(c) {
    const card = el('article', 'coupon'), cost = el('span', 'cost');
    cost.innerHTML = COIN + ' ' + Number(c.coin_cost);
    const head = el('header'); head.append(el('b', '', c.brand), cost);
    card.append(head, el('h3', '', c.title));
    if (c.description) card.append(el('p', '', c.description));
    card.append(el('small', '', (c.terms ? c.terms + '. ' : '') + dateText(c.expires_at)), redeemButton(c));
    return card;
  }
  function ownedCard(r) {
    const card = el('article', 'coupon'), head = el('header'), row = el('div', 'row'), copy = el('button', 'btn primary', 'Copy code');
    head.append(el('b', '', r.brand));
    copy.onclick = async () => { copy.textContent = await copyText(r.code) ? 'Copied' : 'Copy failed'; setTimeout(() => { copy.textContent = 'Copy code'; }, 1600); };
    row.append(copy);
    if (r.link) { const a = el('a', 'btn', 'Open offer'); a.href = r.link; a.target = '_blank'; a.rel = 'noopener noreferrer'; row.append(a); }
    card.append(head, el('h3', '', r.title), el('code', '', r.code), el('small', '', (r.terms ? r.terms + '. ' : '') + dateText(r.expires)), row);
    return card;
  }

  function render() {
    const list = $('rewardList'), top = list.scrollTop, live = AppConfig.COUPONS_LIVE;
    $('rewardTabs').hidden = !live && !save.redeemed.length;
    document.querySelectorAll('#rewardTabs button').forEach(b => b.setAttribute('aria-pressed', b.dataset.tab === tab));
    list.replaceChildren();
    const left = waitLeft();
    wasWaiting = left > 0;
    $('rewardTimer').hidden = !live || status !== 'ready' || tab !== 'store';
    $('rewardTimer').classList.toggle('open', !left);
    $('rewardTimer').textContent = left ? 'Next coupon unlocks in ' + clockText(left) : 'You can redeem one coupon now';
    $('rewardNote').textContent = note; $('rewardNote').hidden = !note;

    if (tab === 'mine') {
      if (save.redeemed.length) list.append(...save.redeemed.map(ownedCard));
      else list.append(message('No coupons yet', 'Coupons you redeem are kept here, with their codes.'));
    } else if (status === 'soon') list.append(message('Rewards Store Coming Soon', 'Keep Collecting Coins!'));
    else if (status === 'loading') list.append(message('Loading', 'Fetching today’s offers.'));
    else if (status === 'offline') {
      const m = message('Can’t reach the store', 'Check your internet connection and try again.'), b = el('button', 'btn primary', 'Try again');
      b.onclick = () => { status = 'loading'; render(); load(); };
      m.append(b); list.append(m);
    } else {
      if (save.bonus > 0) list.append(el('p', 'fine', save.bonus + ' of your coins are 2× bonus coins. They work everywhere in the game, but not for coupons.'));
      if (coupons.length) list.append(...coupons.map(storeCard));
      else list.append(message('No offers right now', 'New coupons are added often. Keep collecting coins.'));
    }
    list.scrollTop = top;
  }

  // Once a second: only the digits change, so a tap is never lost to a redraw.
  setInterval(() => {
    if ($('rewards').hidden || status !== 'ready') return;
    const left = waitLeft();
    if (!left) { if (wasWaiting) render(); return; }
    $('rewardTimer').textContent = 'Next coupon unlocks in ' + clockText(left);
    document.querySelectorAll('#rewardList [data-wait]').forEach(b => { b.textContent = 'Unlocks in ' + clockText(left); });
  }, 1000);

  return {
    open() {
      tab = 'store'; note = ''; armed = null;
      status = firebase ? 'loading' : 'soon';
      $('rewards').hidden = false; refreshCoins(); render(); $('closeRewards').focus();
      load();
    },
    close() { $('rewards').hidden = true; },
    show(t) { tab = t; armed = null; note = ''; render(); },
    // The monotonic clock can stop while the phone sleeps, so ask the server again.
    resume() { if (!$('rewards').hidden && !busy) load(); else AppConfig.refresh(firebase); }
  };
})();

$('openRewards').onclick = () => { wakeAudio(); Rewards.open(); };
$('closeRewards').onclick = Rewards.close;
$('rewardTabs').onclick = e => { const b = e.target.closest('button'); if (b) Rewards.show(b.dataset.tab); };
addEventListener('visibilitychange', () => { if (!document.hidden) Rewards.resume(); });
AppConfig.refresh(firebase);                 // does nothing until Firebase is configured
