/* Central switches for ads and coupons.
   DEFAULTS below are what the game uses until the server answers, and whenever it
   can't be reached. They fail closed: no server, no ads, no coupons.
   Once Firebase is filled in, the Admin Portal changes the live values without an app update. */

// Firebase console > Project settings > General. These two values are public identifiers,
// not secrets: firebase/firestore.rules is what protects the data.
// Left empty, the game never contacts Firebase and simply runs on DEFAULTS.
globalThis.FIREBASE_CONFIG = {
  projectId: '',
  apiKey: ''
};

globalThis.AppConfig = (() => {
  const DEFAULTS = Object.freeze({
    ADS_ENABLED: false,
    COUPONS_LIVE: false,
    COUPON_COOLDOWN_SECONDS: 10800           // 3 hours
  });
  const MAX_COOLDOWN = 30 * 86400, REFRESH_MS = 10 * 60 * 1000;
  let values = { ...DEFAULTS }, fetchedAt = -Infinity, pending = null;
  const listeners = [];

  // Only a real boolean true turns anything on; a typo in the database leaves it off.
  function clean(raw) {
    const s = raw && raw.COUPON_COOLDOWN_SECONDS;
    return {
      ADS_ENABLED: !!raw && raw.ADS_ENABLED === true,
      COUPONS_LIVE: !!raw && raw.COUPONS_LIVE === true,
      COUPON_COOLDOWN_SECONDS: Number.isFinite(s) && s >= 0 && s <= MAX_COOLDOWN ? Math.floor(s) : DEFAULTS.COUPON_COOLDOWN_SECONDS
    };
  }
  function apply(raw) {
    const before = JSON.stringify(values);
    values = clean(raw);
    if (JSON.stringify(values) !== before) listeners.forEach(f => f(values));
  }

  return {
    DEFAULTS,
    get ADS_ENABLED() { return values.ADS_ENABLED; },
    get COUPONS_LIVE() { return values.COUPONS_LIVE; },
    get COUPON_COOLDOWN_SECONDS() { return values.COUPON_COOLDOWN_SECONDS; },
    onChange(f) { listeners.push(f); },

    // Reads config/app from Firestore. Resolves true if the server answered.
    refresh(firebase, force = false) {
      if (!firebase) return Promise.resolve(false);
      if (!force && performance.now() - fetchedAt < REFRESH_MS) return Promise.resolve(true);
      if (!pending) pending = firebase.get('config/app', { auth: false })
        .then(doc => { fetchedAt = performance.now(); apply(doc && doc.data); return true; })
        .catch(() => false)
        .finally(() => { pending = null; });
      return pending;
    }
  };
})();
