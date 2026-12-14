// Copies the game into www/ for the app, adding the Capacitor and plugin scripts.
// index.html and src/ are the source: edit those, never www/.
import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync, existsSync } from 'node:fs';

const scripts = {
  'capacitor.js': 'node_modules/@capacitor/core/dist/capacitor.js',
  'app.js': 'node_modules/@capacitor/app/dist/plugin.js',
  'admob.js': 'node_modules/@capacitor-community/admob/dist/plugin.js'
};
rmSync('www', { recursive: true, force: true });
mkdirSync('www');
for (const [name, from] of Object.entries(scripts)) {
  writeFileSync('www/' + name, readFileSync(from, 'utf8').replace(/\n\/\/# sourceMappingURL=.*\s*$/, '\n'));
}
cpSync('src', 'www/src', { recursive: true });
const html = readFileSync('index.html', 'utf8'), tags = Object.keys(scripts).map(n => `<script src="${n}"></script>`).join('\n');
const at = html.indexOf('<script>');
if (at < 0) throw new Error('index.html: no <script> found');
writeFileSync('www/index.html', html.slice(0, at) + tags + '\n' + html.slice(at));
for (const [, file] of html.matchAll(/<script src="([^"]+)"/g)) if (!existsSync('www/' + file)) throw new Error('www/ is missing ' + file);
console.log('www/ built');
