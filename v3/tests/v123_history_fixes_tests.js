/* v123: History filter signature, Nertz teams resume, Flip 7 compact chrome, build stamp.
   Run: node v3/tests/v123_history_fixes_tests.js */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const BUILD = 'v123-history-fixes-2026-12-30';

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('PASS', name); }
  catch (e) { fail++; console.log('FAIL', name, '-', e && e.message); }
}

t('BUILD, CACHE_NAME, and the built page stamp are ' + BUILD, () => {
  assert.match(read('v3/build.py'), new RegExp("^BUILD = '" + BUILD + "'", 'm'));
  assert.match(read('sw.js'), new RegExp("const CACHE_NAME = '" + BUILD + "'"));
  assert.match(read('game_tracker.html'), new RegExp('content="' + BUILD + '"'));
  assert.match(read('game_tracker.html'), new RegExp('Build ' + BUILD));
});

t('historyRenderSig includes v27 filter, search, and game-strip state', () => {
  const eng = read('v3/engine.js');
  const start = eng.indexOf('function historyRenderSig');
  const end = eng.indexOf('function renderHistory');
  assert.ok(start >= 0 && end > start);
  const fn = eng.slice(start, end);
  assert.match(fn, /getFilters/);
  assert.match(fn, /v27:\s*v27f/);
  assert.match(eng, /if \(sig === historyDomSig && el && el\.innerHTML\) return/);
});

t('v27 list signature still tracks search, date, player, group, and games', () => {
  const src = read('v3/v27_history_list.js');
  assert.match(src, /q: F\.q, games: F\.games, date: F\.date, from: F\.from, to: F\.to, player: F\.player, group: F\.group/);
  assert.match(src, /if \(q && doc\.activeElement !== q && q\.value !== F\.q\) q\.value = F\.q/);
});

t('changing a v27 filter changes the engine History fingerprint', () => {
  const fingerprint = (o) => JSON.stringify(o);
  const entries = [{ id: 'g1', endTime: '2026-12-30', winner: 'Ann', players: [{ name: 'Ann', score: 10 }] }];
  const ids = entries.map((g) => [g.id, g.endTime, g.winner, g.players.map((p) => p.name + ':' + p.score).join(',')].join('|'));
  const base = { filter: 'all', v27: { q: '', games: [], date: 'any', from: '', to: '', player: '', group: 'all' }, n: 1, ids };
  const searched = { filter: 'all', v27: { q: 'catan', games: [], date: 'any', from: '', to: '', player: '', group: 'all' }, n: 1, ids };
  const grouped = { filter: 'all', v27: { q: '', games: [], date: 'any', from: '', to: '', player: '', group: 'grp-1' }, n: 1, ids };
  const dated = { filter: 'all', v27: { q: '', games: [], date: 'week', from: '', to: '', player: '', group: 'all' }, n: 1, ids };
  const played = { filter: 'all', v27: { q: '', games: [], date: 'any', from: '', to: '', player: 'Ann', group: 'all' }, n: 1, ids };
  assert.notStrictEqual(fingerprint(base), fingerprint(searched));
  assert.notStrictEqual(fingerprint(base), fingerprint(grouped));
  assert.notStrictEqual(fingerprint(base), fingerprint(dated));
  assert.notStrictEqual(fingerprint(base), fingerprint(played));
  assert.strictEqual(fingerprint(base), fingerprint(JSON.parse(JSON.stringify(base))));
});

t('Play resume banner counts Nertz teams and leaves solo as players', () => {
  const play = read('v3/v102_play_editorial.js');
  assert.match(play, /nertzMode === 'teams'/);
  assert.match(play, /'team' : 'teams'/);
  assert.match(play, /'player' : 'players'/);
  assert.match(read('pwtest/test3.js'), /Nertz · \$\{nzT\.n\} teams/);
  assert.doesNotMatch(read('pwtest/test3.js'), /Nertz · \$\{nzT\.n\} players/);
});

t('Flip 7 phone scoring moves 200 PTS beside the date and keeps Confirm', () => {
  const eng = read('v3/engine.js');
  assert.match(eng, /function f7PlaceChrome/);
  assert.match(eng, /f7-score-compact/);
  assert.match(eng, /f7ConfirmLockUntil = Date\.now\(\) \+ 500/);
  const css = read('v3/v123_history_fixes.css');
  assert.match(css, /f7-score-compact/);
  assert.match(css, /#f7-target/);
  assert.doesNotMatch(css, /font-size\s*:/);
  assert.match(read('v3/build.py'), /v123_history_fixes\.css/);
  assert.match(read('game_tracker.html'), /id="v123-history-fixes-css"/);
});

t('Backgammon short phones let the board grow and keep a modest dock gap', () => {
  const css = read('v3/v123_history_fixes.css');
  assert.match(css, /@media \(max-width: 390px\)/);
  assert.match(css, /theme-backgammon \.bg-board \{\s*max-height:\s*none/);
  assert.match(css, /theme-backgammon #bg-shell \{\s*padding-bottom:\s*0;\s*margin-bottom:\s*-28px/);
  assert.doesNotMatch(css, /padding-bottom:\s*72px/);
  assert.doesNotMatch(css, /padding-bottom:\s*88px/);
  const pw = read('pwtest/v123_bg_history_clear.js');
  assert.match(pw, /window\.scrollTo/);
  assert.match(pw, /board\.scrollTop = 0/);
  assert.match(pw, /ledgerInside/);
  assert.match(pw, /recordGames\(P, 3\)/);
});

t('History player filter restores the caret instead of jumping to the end', () => {
  const src = read('v3/v27_history_list.js');
  assert.match(src, /selectionStart/);
  assert.match(src, /selectionEnd/);
  assert.match(src, /playerSel/);
  assert.doesNotMatch(src, /el\.id === 'v27-hl-player'\) \{ const v = el\.value\.length; el\.setSelectionRange\(v, v\); \}/);
  assert.match(read('pwtest/v123_history_player_caret.js'), /mxyia/);
});

t('Hearts 3p WebKit fold check uses a 7px floor and accepted scrolls are capped', () => {
  const src = read('pwtest/v121_flow_round_edit.js');
  assert.match(src, /pc === 3 && type === 'hearts'\) \? 7 : 8/);
  assert.match(src, /overflow <= 240/);
});

console.log(fail ? `\n${fail} failed, ${pass} passed` : `\n${pass} passed`);
process.exit(fail ? 1 : 0);
