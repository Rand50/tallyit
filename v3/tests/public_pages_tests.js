// Public pages (landing at the root, privacy.html, terms.html): root redirect rules and static content.
//   node v3/tests/public_pages_tests.js     (reads the built files at the repo root; run python3 v3/build.py first after editing v3/site/)
const fs = require('fs'), path = require('path'), vm = require('vm');
const R = path.join(__dirname, '..', '..');
const read = (f) => fs.readFileSync(path.join(R, f), 'utf8');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) pass++; else { fail++; console.log('FAIL ' + name + (extra !== undefined ? ' :: ' + JSON.stringify(extra) : '')); } };

const index = read('index.html'), privacy = read('privacy.html'), terms = read('terms.html'), sw = read('sw.js'), manifest = JSON.parse(read('manifest.json'));
const script = index.match(/<script id="ps-root-redirect">([\s\S]*?)<\/script>/)[1];

function run({ search = '', hash = '', standalone = false, displayStandalone = false, storage = {}, storageThrows = false }) {
  let replaced = null;
  const keys = Object.keys(storage);
  const localStorage = storageThrows ? { get length() { throw new Error('denied'); } } : { length: keys.length, key: (i) => keys[i], getItem: (k) => storage[k] ?? null };
  const w = { location: { search, hash, replace: (u) => { replaced = u; } }, navigator: { standalone }, matchMedia: (q) => ({ matches: displayStandalone && q === '(display-mode: standalone)' }), localStorage };
  vm.runInNewContext(script, { window: w });
  return replaced;
}
const SB = 'sb-lezfdnqqfejqyxqwlcfg-auth-token';

// 1. Query or hash always goes straight into the app, untouched
ok('claim link', run({ search: '?claim=xyz' }) === './game_tracker.html?claim=xyz');
ok('add_friend link', run({ search: '?add_friend=ABC123' }) === './game_tracker.html?add_friend=ABC123');
ok('OAuth implicit hash', run({ hash: '#access_token=t&refresh_token=r&type=bearer' }) === './game_tracker.html#access_token=t&refresh_token=r&type=bearer');
ok('OAuth PKCE code', run({ search: '?code=abc' }) === './game_tracker.html?code=abc');
ok('auth error hash', run({ hash: '#error=access_denied&error_description=x' }) === './game_tracker.html#error=access_denied&error_description=x');
ok('query and hash both kept', run({ search: '?claim=a', hash: '#b' }) === './game_tracker.html?claim=a#b');
// 2. Installed Home Screen launch at the root
ok('iOS standalone', run({ standalone: true }) === './game_tracker.html');
ok('display-mode standalone', run({ displayStandalone: true }) === './game_tracker.html');
// 3. Signed-in browser visit
ok('Supabase session saved', run({ storage: { [SB]: '{"access_token":"x"}' } }) === './game_tracker.html');
// Logged out: landing page
ok('logged out shows landing', run({}) === null);
ok('PKCE verifier alone is not a session', run({ storage: { [SB + '-code-verifier']: 'v' } }) === null);
ok('other app keys are not a session', run({ storage: { gst_cache: '{}' } }) === null);
// Rand 2026-12-05 1:38 PM: no one uses the app without signing in, so local TallyIt game data alone must not skip the landing page
const snap = '[{"id":"s1","updatedAt":"2026-12-05T12:00:00Z","snapshot":{"type":"catan","players":[{"name":"Rand"}]}}]';
ok('local in-progress games without a session show the landing', run({ storage: { tallyit_active_sessions_v1: snap, gst_active: '{"type":"hearts","players":[{"name":"A"}]}', tallyit_spoons_active: '{"players":["A"]}' } }) === null);
ok('local history without a session shows the landing', run({ storage: { gst_cache: '{"userId":null,"players":["Rand"],"history":[{"id":"h1"}]}' } }) === null);
ok('empty session value is not a session', run({ storage: { [SB]: '' } }) === null);
ok('blocked storage shows landing', run({ storageThrows: true }) === null);

// Static content Google's checker reads without JS
const body = index.split('<body>')[1];
ok('description in static HTML', /keeps score for board and card games/.test(body) && /logged to your profile/.test(body));
ok('logo uses the 512px icon (sharp at 3x for 72px)', /<img class="ps-logo" src="assets\/icons\/icon-512.png" alt="TallyIt logo" width="72" height="72"/.test(body));
ok('Open TallyIt button', /<a class="ps-btn ps-btn-primary" id="ps-open" href="game_tracker.html">Open TallyIt<\/a>/.test(body));
ok('footer Privacy and Terms', /<footer[\s\S]*href="privacy.html"[\s\S]*href="terms.html"[\s\S]*<\/footer>/.test(index));
ok('no noscript refresh at the root', !/http-equiv="refresh"/i.test(index));
ok('PWA start_url skips the landing page', manifest.start_url === './game_tracker.html');

// Legal pages: Backend's text, contact and governing law
const strip = (h) => h.replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ');
const mdText = (f) => read('v3/site/' + f).split('\n').filter((l) => l.trim()).map((l) => l.replace(/^#+ |^ *- /, '').replace(/\*\*|`/g, '').replace(/^_(.*)_$/, '$1').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').trim());
for (const [f, html] of [['privacy-policy.md', privacy], ['terms-of-service.md', terms]]) {
  const txt = strip(html.split('<main')[1]);
  const missing = mdText(f).filter((l) => !txt.includes(l.replace(/\s+/g, ' ')));
  ok(f + ': every line of the source text is on the page', missing.length === 0, missing.slice(0, 3));
  ok(f + ': contact email', html.includes('mailto:randw50@gmail.com'));
  ok(f + ': no placeholders', !/\[(CONTACT EMAIL|DATE OF PUBLISHING|STATE)\]/.test(html));
}
ok('privacy title', /<h1>TallyIt Privacy Policy<\/h1>/.test(privacy));
ok('privacy Limited Use link', privacy.includes('href="https://developers.google.com/terms/api-services-user-data-policy"'));
ok('terms Florida law', /laws of the State of Florida/.test(terms));
ok('terms links privacy', terms.includes('href="/privacy.html"'));
for (const [n, h] of [['index', index], ['privacy', privacy], ['terms', terms]]) {
  ok(n + ': no blur', !/backdrop-filter\s*:\s*(?!none)/.test(h));
  ok(n + ': no emoji', !/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u.test(h));
  ok(n + ': viewport meta', h.includes('name="viewport"'));
  const sizes = [...h.matchAll(/font-size:\s*(\d+)px/g)].map((m) => +m[1]);
  ok(n + ': type scale 12/14/16/18', sizes.every((s) => [12, 14, 16, 18].includes(s)), sizes);
  const radii = [...h.matchAll(/border-radius:\s*(\d+)px/g)].map((m) => +m[1]);
  ok(n + ': radii 12/16', radii.every((r) => [12, 16].includes(r)), radii);
}
// Service worker precaches the legal pages so the in-app links open offline
ok('sw precaches privacy.html', sw.includes("'./privacy.html'"));
ok('sw precaches terms.html', sw.includes("'./terms.html'"));
// In-app links (gaps.md #7)
const app = read('game_tracker.html');
ok('sign-in view links', /<p class="auth-legal"><a href="privacy.html">Privacy Policy<\/a><a href="terms.html">Terms of Service<\/a><\/p>/.test(app));
ok('header menu links', /<div class="v20-hmenu-legal"><a href="privacy.html" role="menuitem">Privacy Policy<\/a>/.test(app));

console.log(`public pages: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
