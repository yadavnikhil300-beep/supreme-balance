// Runs the Admin Portal on this computer only:  npm run admin
// The portal signs in and talks to Firebase itself. This server hands out the page and
// runs the scraper, using the signed-in admin's own permission.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import '../src/app-config.js';
import '../src/firebase-rest.js';
import { syncCoupons, readConfig } from '../scraper/scraper.mjs';

const PORT = Number(process.env.ADMIN_PORT) || 4680;
const file = p => new URL('../' + p, import.meta.url);
const PAGES = {                               // nothing else on the disk is reachable
  '/admin-portal/': ['admin-portal/index.html', 'text/html'],
  '/admin-portal/portal.js': ['admin-portal/portal.js', 'text/javascript'],
  '/admin-portal/coupons.js': ['admin-portal/coupons.js', 'text/javascript'],
  '/src/app-config.js': ['src/app-config.js', 'text/javascript'],
  '/src/firebase-rest.js': ['src/firebase-rest.js', 'text/javascript']
};
// Only set when testing against the Firebase emulators.
const hosts = process.env.FIREBASE_TEST_HOSTS ? JSON.parse(process.env.FIREBASE_TEST_HOSTS) : {};
if (process.env.FIREBASE_TEST_PROJECT) Object.assign(FIREBASE_CONFIG, { projectId: process.env.FIREBASE_TEST_PROJECT, apiKey: 'test' });

let syncing = false;
async function sync(req) {
  const token = (req.headers.authorization || '').replace(/^Bearer /, '');
  const firebase = createFirebase(FIREBASE_CONFIG, { ...hosts, getToken: async () => token });
  if (!firebase) return [400, { error: 'Firebase is not set up yet. Fill in src/app-config.js first.' }];
  let admin = null;
  try {
    const uid = JSON.parse(Buffer.from(token.split('.')[1] || '', 'base64url')).sub;
    admin = await firebase.get('admins/' + uid);     // Firestore itself verifies the token
  } catch (e) { /* not signed in */ }
  if (!admin) return [403, { error: 'Sign in as an admin first.' }];
  if (syncing) return [409, { error: 'A sync is already running.' }];
  syncing = true;
  try { return [200, await syncCoupons({ firebase, config: await readConfig() })]; }
  catch (e) { return [400, { error: e.message }]; }
  finally { syncing = false; }
}

createServer(async (req, res) => {
  const send = (code, type, body) => {
    res.writeHead(code, { 'Content-Type': type + '; charset=utf-8', 'Cache-Control': 'no-store', 'X-Frame-Options': 'DENY', 'X-Content-Type-Options': 'nosniff' });
    res.end(body);
  };
  try {
    // Refuses other host names, so a web page can't reach this through DNS tricks.
    if (![`127.0.0.1:${PORT}`, `localhost:${PORT}`].includes(req.headers.host)) return send(403, 'text/plain', 'Forbidden');
    const path = req.url.split('?')[0];
    if (path === '/' || path === '/admin-portal') { res.writeHead(302, { Location: '/admin-portal/' }); return res.end(); }
    if (path === '/api/sync' && req.method === 'POST') { const [code, body] = await sync(req); return send(code, 'application/json', JSON.stringify(body)); }
    if (path === '/admin-portal/hosts.js') return send(200, 'text/javascript', `globalThis.FIREBASE_HOSTS = ${JSON.stringify(hosts)};` +
      (process.env.FIREBASE_TEST_PROJECT ? `Object.assign(FIREBASE_CONFIG, ${JSON.stringify(FIREBASE_CONFIG)});` : ''));
    if (req.method === 'GET' && Object.hasOwn(PAGES, path)) return send(200, PAGES[path][1], await readFile(file(PAGES[path][0])));
    send(404, 'text/plain', 'Not found');
  } catch (e) { console.error(e); if (!res.headersSent) send(500, 'text/plain', 'Server error'); }
}).listen(PORT, '127.0.0.1', () => console.log(`Admin Portal: http://127.0.0.1:${PORT}/admin-portal/   (Ctrl+C to stop)`));
