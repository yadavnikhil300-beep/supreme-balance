/* How a coupon is checked and stored. Shared by the Admin Portal and the scraper.
   The code and link go in a separate document that players can read only after redeeming. */
globalThis.Coupons = (() => {
  const TODAY_TEXT = ['brand', 'title', 'code'];

  // Returns a list of problems; empty means the coupon can be saved.
  function problems(c) {
    const out = TODAY_TEXT.filter(k => !c[k] || !String(c[k]).trim()).map(k => k + ' is missing');
    if (!Number.isInteger(c.coin_cost) || c.coin_cost < 1) out.push('coin cost must be a whole number above 0');
    if (c.affiliate_url) {
      let ok = false;
      try { ok = new URL(c.affiliate_url).protocol === 'https:'; } catch (e) { /* not a link */ }
      if (!ok) out.push('the link must start with https://');
    }
    if (c.expires_at && !(c.expires_at instanceof Date && c.expires_at.getTime())) out.push('the expiry date can’t be read');
    return out;
  }

  const text = (v, max) => String(v || '').trim().slice(0, max);

  // Both documents in one commit. only: limit the public document to these fields (others keep their value).
  function writes(firebase, id, c, only) {
    const shared = { brand: text(c.brand, 80), title: text(c.title, 140), terms: text(c.terms, 400), expires_at: c.expires_at || null };
    let open = { ...shared, description: text(c.description, 400), coin_cost: c.coin_cost, active: c.active === true, source: text(c.source, 80) || 'manual' };
    if (only) open = Object.fromEntries(Object.entries(open).filter(([k]) => only.includes(k)));
    return [
      firebase.set('coupons/' + id, open, { merge: !!only }),
      firebase.set('coupon_codes/' + id, { ...shared, code: text(c.code, 120), affiliate_url: text(c.affiliate_url, 1000) })
    ];
  }
  const removal = (firebase, id) => [firebase.remove('coupons/' + id), firebase.remove('coupon_codes/' + id)];

  // Same brand and code is the same coupon, however it is typed.
  const key = (brand, code) => (String(brand) + '|' + String(code)).toLowerCase().replace(/[^\p{L}\p{N}|]/gu, '');

  return { problems, writes, removal, key };
})();
