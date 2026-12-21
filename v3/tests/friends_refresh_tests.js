// Friends screen Refresh button: visible header control, live reload wiring, busy/debounce, error toast.
// Run: node v3/tests/friends_refresh_tests.js
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..', '..');
const read = (f) => fs.readFileSync(path.join(R, f), 'utf8');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) pass++; else { fail++; console.log('FAIL ' + name + (extra !== undefined ? ' :: ' + JSON.stringify(extra) : '')); } };

const markup = read('v3/friends_qr_markup.html');
const css = read('v3/friends_qr.css');
const sweep = read('v3/v28_sweep.css');
const engine = read('v3/engine.js');
const built = read('game_tracker.html');
const sw = read('sw.js');
const build = read('v3/build.py');

const btnRe = /<button\b[^>]*\bid="btn-refresh-social"[^>]*>/;
const srcBtn = markup.match(btnRe);
const builtBtn = built.match(btnRe);

ok('markup has #btn-refresh-social', !!srcBtn);
ok('built page has #btn-refresh-social', !!builtBtn);
ok('button is not hidden in markup', srcBtn && !/\bhidden\b/.test(srcBtn[0]), srcBtn && srcBtn[0]);
ok('built button is not hidden', builtBtn && !/\bhidden\b/.test(builtBtn[0]), builtBtn && builtBtn[0]);
ok('aria-label is Refresh friends', srcBtn && /aria-label="Refresh friends"/.test(srcBtn[0]), srcBtn && srcBtn[0]);
ok('title is Refresh friends', srcBtn && /title="Refresh friends"/.test(srcBtn[0]), srcBtn && srcBtn[0]);
ok('button calls refreshFriendsScreen', srcBtn && /refreshFriendsScreen/.test(srcBtn[0]), srcBtn && srcBtn[0]);
ok('circular-arrow refresh icon is present', /id="btn-refresh-social"[\s\S]{0,400}M21 12a9 9 0 1 1-2\.64-6\.36/.test(markup));
ok('Refresh label span is present', /id="btn-refresh-social"[\s\S]{0,500}<span>Refresh<\/span>/.test(markup));
ok('error toast node exists', /id="soc-refresh-toast"/.test(markup) && /id="soc-refresh-toast"/.test(built));

ok('v28 sweep no longer hides the Refresh button', !/#btn-refresh-social\s*\{\s*display:\s*none\s*!important/.test(sweep));
ok('built CSS no longer hides the Refresh button', !/#btn-refresh-social\s*\{\s*display:\s*none\s*!important/.test(built));
ok('refresh button is a 44px target', /#btn-refresh-social[^{]*\{[^}]*min-height:\s*44px/.test(css) || /#btn-refresh-social[^{]*\{[^}]*height:\s*44px/.test(css));
ok('refresh icon spins while loading', /\.soc-refresh-btn\.is-loading svg[\s\S]{0,80}animation:\s*socSpin/.test(css));
ok('reduced motion still marks busy without spin', /prefers-reduced-motion:\s*reduce[\s\S]{0,200}\.soc-refresh-btn\.is-loading svg[\s\S]{0,80}animation:\s*none/.test(css));

ok('engine exports refreshFriendsScreen', /refreshFriendsScreen/.test(engine) && /refreshSocial,\s*refreshFriendsScreen/.test(engine));
ok('handler reloads friends via refreshSocial(true)', /async function refreshFriendsScreen[\s\S]{0,1200}refreshSocial\(\s*true/.test(engine));
ok('handler also reloads the Friends Feed when present', /async function refreshFriendsScreen[\s\S]{0,1800}TallyItV30Feed[\s\S]{0,200}refresh/.test(engine));
ok('handler ignores repeat taps while busy', /async function refreshFriendsScreen[\s\S]{0,400}(friendsRefreshBusy|aria-busy)/.test(engine));
ok('handler covers signed-out', /async function refreshFriendsScreen[\s\S]{0,800}Sign in to refresh friends/.test(engine));
ok('handler covers offline', /async function refreshFriendsScreen[\s\S]{0,900}offline/.test(engine));
ok('handler shows a failure toast', /async function refreshFriendsScreen[\s\S]{0,1800}Could not refresh friends/.test(engine));
ok('loading state disables the button and sets aria-busy', /function setSocialLoading[\s\S]{0,500}disabled\s*=/.test(engine) && /aria-busy/.test(engine));

const cache = /const CACHE_NAME = '([^']+)'/.exec(sw);
const buildName = /^BUILD\s*=\s*'([^']+)'/m.exec(build);
ok('CACHE_NAME is a dated build slug', cache && /^v\d+(?:\.\d+)?[a-z0-9-]*-\d{4}-\d{2}-\d{2}$/.test(cache[1]), cache && cache[1]);
ok('BUILD matches CACHE_NAME', cache && buildName && cache[1] === buildName[1], { cache: cache && cache[1], build: buildName && buildName[1] });

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
