/* A small Firestore + Firebase Auth client over their REST APIs.
   Shared by the game, the Admin Portal and the scraper, so none of them needs the SDK. */
globalThis.createFirebase = function createFirebase(config, options = {}) {
  if (!config || !config.projectId || !config.apiKey) return null;
  const authHost = options.authHost || 'https://identitytoolkit.googleapis.com';
  const tokenHost = options.tokenHost || 'https://securetoken.googleapis.com';
  const storeHost = options.storeHost || 'https://firestore.googleapis.com';
  const DB = 'projects/' + config.projectId + '/databases/(default)';
  const DOCS = storeHost + '/v1/' + DB + '/documents';
  const name = path => DB + '/documents/' + path;

  let session = options.session || null;     // { uid, refreshToken, idToken, expires }
  const saveSession = s => { session = s; if (options.onSession) options.onSession(s); };
  let clock = null;                          // last server time, paired with the monotonic clock

  async function request(url, body, token) {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = 'Bearer ' + token;
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), options.timeout || 15000);
    let res, data;
    try {
      res = await fetch(url, { method: body ? 'POST' : 'GET', headers, body: body ? JSON.stringify(body) : undefined, signal: stop.signal });
      data = await res.json().catch(() => null);
    } catch (e) {
      throw Object.assign(new Error('No connection'), { code: 'NETWORK' });
    } finally { clearTimeout(timer); }
    if (!res.ok) {
      const err = (Array.isArray(data) ? data[0] : data) || {}, e = err.error || {};
      throw Object.assign(new Error(e.message || 'HTTP ' + res.status), { code: e.status || e.message || 'HTTP', http: res.status });
    }
    return data;
  }

  /* ---- Sign-in ---- */
  async function signIn(method, body) {
    const r = await request(authHost + '/v1/accounts:' + method + '?key=' + encodeURIComponent(config.apiKey), { ...body, returnSecureToken: true });
    saveSession({ uid: r.localId, refreshToken: r.refreshToken, idToken: r.idToken, expires: Date.now() + (r.expiresIn - 120) * 1000 });
    return session;
  }
  let renewing = null;
  async function token() {
    if (options.getToken) return options.getToken();
    if (!session) return null;
    if (session.idToken && Date.now() < session.expires) return session.idToken;
    if (!renewing) renewing = request(tokenHost + '/v1/token?key=' + encodeURIComponent(config.apiKey), { grant_type: 'refresh_token', refresh_token: session.refreshToken })
      .then(r => saveSession({ uid: r.user_id, refreshToken: r.refresh_token, idToken: r.id_token, expires: Date.now() + (r.expires_in - 120) * 1000 }))
      .finally(() => { renewing = null; });
    await renewing;
    return session.idToken;
  }

  /* ---- Values ---- */
  function encode(v) {
    if (v === null || v === undefined) return { nullValue: null };
    if (typeof v === 'boolean') return { booleanValue: v };
    if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
    if (v instanceof Date) return { timestampValue: v.toISOString() };
    return { stringValue: String(v) };
  }
  function decode(v) {
    if ('integerValue' in v) return Number(v.integerValue);
    if ('timestampValue' in v) return new Date(v.timestampValue);
    if ('nullValue' in v) return null;
    if ('mapValue' in v) return fields(v.mapValue.fields);
    if ('arrayValue' in v) return (v.arrayValue.values || []).map(decode);
    return Object.values(v)[0];
  }
  const fields = f => Object.fromEntries(Object.entries(f || {}).map(([k, v]) => [k, decode(v)]));
  const toDoc = d => ({ id: d.name.split('/').pop(), data: fields(d.fields) });
  const setClock = iso => { const ms = Date.parse(iso); if (ms) clock = { ms, at: performance.now() }; };

  /* ---- Documents ---- */
  // A missing document resolves to null.
  async function get(path, { auth = true } = {}) {
    const [r] = await request(DOCS + ':batchGet', { documents: [name(path)] }, auth ? await token() : null);
    setClock(r.readTime);
    return r.found ? toDoc(r.found) : null;
  }
  // where: [field, value] for an equality filter.
  async function list(path, { where, limit = 500 } = {}) {
    const parts = path.split('/'), collectionId = parts.pop(), parent = parts.length ? '/' + parts.join('/') : '';
    const q = { from: [{ collectionId }], limit };
    if (where) q.where = { fieldFilter: { field: { fieldPath: where[0] }, op: 'EQUAL', value: encode(where[1]) } };
    const rows = await request(DOCS + parent + ':runQuery', { structuredQuery: q }, await token());
    for (const r of rows) if (r.readTime) setClock(r.readTime);
    return rows.filter(r => r.document).map(r => toDoc(r.document));
  }
  // All writes succeed together or not at all.
  //   set(path, data, { merge, exists, serverTime: ['field'] })   remove(path)
  async function commit(writes) {
    const r = await request(DOCS + ':commit', { writes }, await token());
    setClock(r.commitTime);
    return r;
  }
  function set(path, data, { merge = false, exists, serverTime = [] } = {}) {
    const w = { update: { name: name(path), fields: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, encode(v)])) } };
    if (merge) w.updateMask = { fieldPaths: Object.keys(data) };
    if (exists !== undefined) w.currentDocument = { exists };
    if (serverTime.length) w.updateTransforms = serverTime.map(f => ({ fieldPath: f, setToServerValue: 'REQUEST_TIME' }));
    return w;
  }
  const remove = path => ({ delete: name(path) });

  return {
    get, list, commit, set, remove,
    get uid() { return session && session.uid; },
    signInAnonymously: () => session ? Promise.resolve(session) : signIn('signUp', {}),
    signInWithPassword: (email, password) => signIn('signInWithPassword', { email, password }),
    signOut: () => saveSession(null),
    token,
    // The server's clock, carried forward by the monotonic clock. Changing the phone's
    // date has no effect on it. null until the server has answered once.
    now: () => clock && clock.ms + performance.now() - clock.at
  };
};
