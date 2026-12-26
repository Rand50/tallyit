/* Run: node v3/tests/v74_betweentwocities_tests.js */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

let B2C;
try { B2C = require('../betweentwocities_logic.js'); } catch (e) { B2C = null; }
const RT = require('../v26_record_tools.js');
const Social = require('../social_scoring.js');
const HR = require('../house_rules.js');
const VC = require('../variations_catalog.js');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('PASS', name); }
  catch (e) { fail++; console.log('FAIL', name, '-', e.message); }
}
function read(rel) { return fs.readFileSync(path.join(__dirname, '..', '..', rel), 'utf8'); }

function game(names, opts) {
  assert.ok(B2C, 'BetweenTwoCitiesLogic is missing');
  const r = B2C.createGame(names || ['Rand', 'Audrey', 'Sam', 'Alex'], opts || {});
  assert.ok(r.ok, r.error);
  return r.state;
}
function must(r) {
  assert.ok(r && r.ok, r && r.error);
  return r.state;
}

const BASE = ['shops', 'factories', 'taverns', 'offices', 'parks', 'houses', 'civic'];

function scoreCity(state, cityIndex, scores) {
  let s = state;
  Object.keys(scores).forEach((k) => { s = must(B2C.setScore(s, cityIndex, k, scores[k])); });
  return s;
}

t('createGame: 3-7 player ring builds N shared cities, default Capitals on, Districts off', () => {
  const s = game(['Rand', 'Audrey', 'Sam', 'Alex']);
  assert.strictEqual(B2C.GAME_KEY, 'betweentwocities');
  assert.strictEqual(s.type, 'betweentwocities');
  assert.strictEqual(s.players.length, 4);
  assert.strictEqual(s.cities.length, 4);
  assert.strictEqual(s.lowWins, false);
  assert.strictEqual(s.houseRules.includeCapitals, true);
  assert.strictEqual(s.houseRules.includeDistricts, false);
  assert.deepStrictEqual(B2C.activeKeys(s), BASE);
  assert.deepStrictEqual(s.cities[0].owners, [0, 1]);
  assert.deepStrictEqual(s.cities[1].owners, [1, 2]);
  assert.deepStrictEqual(s.cities[2].owners, [2, 3]);
  assert.deepStrictEqual(s.cities[3].owners, [3, 0]);
  assert.match(s.cities[0].label, /City 1/);
  assert.match(s.cities[0].label, /Rand/);
  assert.match(s.cities[0].label, /Audrey/);
  assert.deepStrictEqual(s.players.map((p) => p.score), [0, 0, 0, 0]);
  assert.ok(B2C.createGame(['A', 'B', 'C']).ok);
  assert.ok(B2C.createGame(['A', 'B', 'C', 'D', 'E', 'F', 'G']).ok);
  assert.ok(!B2C.createGame(['Solo']).ok);
  assert.ok(!B2C.createGame(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']).ok);
  assert.ok(!B2C.createGame(['Rand', 'rand']).ok);
  const n = B2C.normalize({ players: [{ name: 'Rand' }, { name: 'Audrey' }, { name: 'Sam' }] });
  assert.ok(n.ok);
  assert.strictEqual(B2C.init(['A', 'B', 'C', 'D']).ok, true);
});

t('2-player variant builds four cities, two per player', () => {
  const s = game(['Rand', 'Audrey']);
  assert.strictEqual(s.cities.length, 4);
  assert.deepStrictEqual(s.cities.map((c) => c.owners), [[0], [0], [1], [1]]);
  assert.match(s.cities[0].label, /Rand/);
  assert.match(s.cities[0].label, /City A/);
  assert.match(s.cities[1].label, /City B/);
  assert.match(s.cities[2].label, /Audrey/);
  assert.match(s.cities[2].label, /City A/);
  assert.match(s.cities[3].label, /City B/);
  const cities = B2C.playerCities(s, 0);
  assert.strictEqual(cities.length, 2);
  assert.strictEqual(cities[0].index, 0);
  assert.strictEqual(cities[1].index, 1);
});

t('city total is the sum of active categories; player score is the lower city', () => {
  let s = game(['Rand', 'Audrey', 'Sam']);
  s = scoreCity(s, 0, { shops: 10, factories: 8, taverns: 9, offices: 6, parks: 8, houses: 4, civic: 3 });
  s = scoreCity(s, 1, { shops: 5, factories: 6, taverns: 4, offices: 7, parks: 8, houses: 6, civic: 4 });
  s = scoreCity(s, 2, { shops: 2, factories: 2, taverns: 2, offices: 2, parks: 2, houses: 2, civic: 2 });
  assert.strictEqual(B2C.cityTotal(s, 0), 48);
  assert.strictEqual(B2C.cityTotal(s, 1), 40);
  assert.strictEqual(B2C.cityTotal(s, 2), 14);
  const rand = B2C.playerSummary(s, 0);
  assert.strictEqual(rand.lowerCity, 14);
  assert.strictEqual(rand.higherCity, 48);
  assert.strictEqual(B2C.playerTotal(s, 0), 14);
  const audrey = B2C.playerSummary(s, 1);
  assert.strictEqual(audrey.lowerCity, 40);
  assert.strictEqual(audrey.higherCity, 48);
  assert.strictEqual(s.players[1].score, 40);
});

t('Capitals toggle hides Civic; Districts toggle adds the Districts row', () => {
  let s = game(['Rand', 'Audrey', 'Sam'], { houseRules: { includeCapitals: false, includeDistricts: false } });
  assert.deepStrictEqual(B2C.activeKeys(s), ['shops', 'factories', 'taverns', 'offices', 'parks', 'houses']);
  s = scoreCity(s, 0, { shops: 4, factories: 4, taverns: 4, offices: 4, parks: 4, houses: 4 });
  assert.ok(!B2C.setScore(s, 0, 'civic', 3).ok);
  assert.ok(!B2C.setScore(s, 0, 'districts', 2).ok);
  assert.strictEqual(B2C.cityTotal(s, 0), 24);

  s = game(['Rand', 'Audrey', 'Sam'], { houseRules: { includeCapitals: true, includeDistricts: true } });
  assert.deepStrictEqual(B2C.activeKeys(s), BASE.concat(['districts']));
  s = scoreCity(s, 0, { shops: 1, factories: 1, taverns: 1, offices: 1, parks: 1, houses: 1, civic: 1, districts: 5 });
  assert.strictEqual(B2C.cityTotal(s, 0), 12);
});

t('adjustScore steps by -1 / +1 / +5 and rejects illegal values', () => {
  let s = game(['Rand', 'Audrey', 'Sam']);
  s = must(B2C.adjustScore(s, 0, 'shops', 5));
  assert.strictEqual(s.cities[0].scores.shops, 5);
  s = must(B2C.adjustScore(s, 0, 'shops', 1));
  assert.strictEqual(s.cities[0].scores.shops, 6);
  s = must(B2C.adjustScore(s, 0, 'shops', -1));
  assert.strictEqual(s.cities[0].scores.shops, 5);
  s = must(B2C.setScore(s, 0, 'shops', 0));
  assert.ok(!B2C.adjustScore(s, 0, 'shops', -1).ok);
  assert.ok(!B2C.setScore(s, 0, 'shops', -2).ok);
  assert.ok(!B2C.setScore(s, 0, 'shops', 100).ok);
  assert.ok(!B2C.setScore(s, 0, 'unknown', 3).ok);
  assert.ok(!B2C.setScore(s, 9, 'shops', 3).ok);
});

t('highest lower-city wins; higher city breaks a lower-city tie; shared win if both cities match', () => {
  let s = game(['Rand', 'Audrey', 'Sam']);
  // City 0 Rand+Audrey 20, City 1 Audrey+Sam 18, City 2 Sam+Rand 30
  // Rand 20/30, Audrey 18/20, Sam 18/30 -> Rand wins on lower city
  s = scoreCity(s, 0, { shops: 20 });
  s = scoreCity(s, 1, { shops: 18 });
  s = scoreCity(s, 2, { shops: 30 });
  let ranked = B2C.standings(s);
  assert.strictEqual(ranked[0].name, 'Rand');
  assert.strictEqual(ranked[0].score, 20);
  assert.strictEqual(ranked.filter((r) => r.isWinner).map((r) => r.name).join(', '), 'Rand');

  s = game(['Rand', 'Audrey', 'Sam']);
  s = scoreCity(s, 0, { shops: 40 });
  s = scoreCity(s, 1, { shops: 20 });
  s = scoreCity(s, 2, { shops: 20 });
  // Rand 20/40, Audrey 20/40, Sam 20/20 -> Rand and Audrey share on higher city
  ranked = B2C.standings(s);
  assert.strictEqual(ranked[0].score, 20);
  assert.strictEqual(ranked.filter((r) => r.isWinner).map((r) => r.name).sort().join(', '), 'Audrey, Rand');

  s = game(['Rand', 'Audrey']);
  s = scoreCity(s, 0, { shops: 12 });
  s = scoreCity(s, 1, { shops: 18 });
  s = scoreCity(s, 2, { shops: 12 });
  s = scoreCity(s, 3, { shops: 18 });
  ranked = B2C.standings(s);
  assert.strictEqual(ranked.filter((r) => r.isWinner).length, 2);
  const fin = B2C.finish(s);
  assert.strictEqual(fin.record.winner, 'Rand, Audrey');
  assert.strictEqual(fin.record.lowWins, false);
});

t('higher-city tiebreaker decides when lower cities match and higher cities differ', () => {
  let s = game(['Rand', 'Audrey']);
  s = scoreCity(s, 0, { shops: 10 });
  s = scoreCity(s, 1, { shops: 22 });
  s = scoreCity(s, 2, { shops: 10 });
  s = scoreCity(s, 3, { shops: 16 });
  const ranked = B2C.standings(s);
  assert.strictEqual(ranked[0].name, 'Rand');
  assert.strictEqual(ranked[0].lowerCity, 10);
  assert.strictEqual(ranked[0].higherCity, 22);
  assert.strictEqual(ranked[1].name, 'Audrey');
  assert.strictEqual(ranked[1].higherCity, 16);
  assert.strictEqual(ranked[0].isWinner, true);
  assert.strictEqual(ranked[1].isWinner, false);
});

t('undo restores city scores and standings', () => {
  let s = game();
  s = must(B2C.setScore(s, 0, 'parks', 8));
  s = must(B2C.adjustScore(s, 1, 'houses', 5));
  assert.ok(B2C.canUndo(s));
  s = must(B2C.undo(s));
  assert.strictEqual(s.cities[1].scores.houses, 0);
  s = must(B2C.undo(s));
  assert.strictEqual(s.cities[0].scores.parks, 0);
  assert.ok(!B2C.canUndo(s));
});

t('finish writes placements, lower/higher city, per-city breakdown, and History tools', () => {
  let s = game(['Rand', 'Audrey', 'Sam', 'Alex'], { id: 'b2c1' });
  s = scoreCity(s, 0, { shops: 10, factories: 8, taverns: 9, offices: 6, parks: 8, houses: 4, civic: 3 });
  s = scoreCity(s, 1, { shops: 10, factories: 8, taverns: 4, offices: 10, parks: 12, houses: 5, civic: 3 });
  s = scoreCity(s, 2, { shops: 5, factories: 6, taverns: 9, offices: 7, parks: 8, houses: 6, civic: 4 });
  s = scoreCity(s, 3, { shops: 7, factories: 5, taverns: 6, offices: 8, parks: 7, houses: 5, civic: 3 });
  const fin = B2C.finish(s);
  assert.ok(fin.ok, fin.error);
  const rec = fin.record;
  assert.strictEqual(rec.type, 'betweentwocities');
  assert.strictEqual(rec.lowWins, false);
  assert.strictEqual(rec.cities.length, 4);
  assert.strictEqual(rec.cities[0].total, 48);
  assert.strictEqual(rec.players[0].lowerCity, Math.min(rec.players[0].leftCity, rec.players[0].rightCity));
  assert.strictEqual(rec.players[0].score, rec.players[0].lowerCity);
  const d = RT.describeRecord(rec);
  assert.strictEqual(d.gameKey, 'betweentwocities');
  assert.strictEqual(d.gameName, 'Between Two Cities');
  assert.ok(d.categories.some((c) => c.key === 'lowerCity'));
  assert.ok(d.categories.some((c) => c.key === 'higherCity'));
  assert.ok(d.categories.some((c) => /City 1/.test(c.label) && /Shops/.test(c.label)));
  const city1Shops = d.categories.find((c) => /City 1/.test(c.label) && /Shops/.test(c.label));
  assert.strictEqual(city1Shops.values[0], 10);
  assert.strictEqual(city1Shops.values[1], 10);
  assert.strictEqual(city1Shops.values[2], '—');
  assert.strictEqual(city1Shops.values[3], '—');
  const lb = Social.computeGroupLeaderboard([rec], [], { gameType: 'betweentwocities' });
  assert.ok(Array.isArray(lb));
  const perm = RT.canEditRecord(rec, null);
  assert.strictEqual(perm.canEdit, true);
});

t('History record_tools edit recomputes lower-city scores and the winner', () => {
  let s = game(['Rand', 'Audrey']);
  s = scoreCity(s, 0, { shops: 10 });
  s = scoreCity(s, 1, { shops: 12 });
  s = scoreCity(s, 2, { shops: 20 });
  s = scoreCity(s, 3, { shops: 20 });
  const rec = B2C.finish(s).record;
  assert.strictEqual(rec.winner, 'Audrey');
  const edited = RT.recomputeRecord(rec, { categories: [
    { index: 0, key: 'city-0-shops', value: 30 },
    { index: 0, key: 'city-1-shops', value: 30 }
  ] }, { enforcePermission: false });
  assert.ok(edited.ok, (edited.errors || []).join('; '));
  assert.strictEqual(edited.record.cities[0].scores.shops, 30);
  assert.strictEqual(edited.record.cities[1].scores.shops, 30);
  assert.strictEqual(edited.record.players[0].lowerCity, 30);
  assert.strictEqual(edited.record.winner, 'Rand');
});

t('catalog, house rules, and aliases register Between Two Cities', () => {
  assert.strictEqual(Social.GAMES_META.betweentwocities.low, false);
  assert.strictEqual(Social.GAMES_META.betweentwocities.name, 'Between Two Cities');
  assert.strictEqual(VC.normalizeGameKey('betweentwocities'), 'betweentwocities');
  assert.strictEqual(VC.normalizeGameKey('Between Two Cities'), 'betweentwocities');
  assert.strictEqual(VC.normalizeGameKey('between-two-cities'), 'betweentwocities');
  const schema = HR.getRuleSchema('betweentwocities');
  assert.ok(schema.some((r) => r.key === 'includeCapitals' && r.defaultValue === true));
  assert.ok(schema.some((r) => r.key === 'includeDistricts' && r.defaultValue === false));
  assert.strictEqual(RT.GAMES.betweentwocities.name, 'Between Two Cities');
  const vars = VC.getVariationsForGame('betweentwocities');
  assert.ok(vars.some((v) => v.isDefault));
});

t('tracker markup, header art, safe-area, and cache stay scoped to Between Two Cities', () => {
  const css = read('v3/betweentwocities.css');
  const ui = read('v3/betweentwocities.js');
  const markup = read('v3/betweentwocities_markup.html');
  const shell = read('v3/shell.html');
  assert.match(css, /var\(--tt-sat, 0px\)/);
  assert.ok(!/--tt-sat-c/.test(css), 'Between Two Cities header must not use --tt-sat-c');
  assert.match(css, /b2c-header-a/);
  assert.match(ui, /BetweenTwoCitiesEngineSync/);
  assert.match(markup, /id="b2c-shell"/);
  assert.match(markup, /Live Player Standings|Player Standings/);
  assert.match(markup, /id="b2c-score-strip"/);
  assert.match(css, /@media \(min-width: 1024px\)[\s\S]*body\.theme-betweentwocities \.b2c-score-strip \{ display: none; \}/);
  assert.match(css, /#btn-activity/);
  assert.match(ui, /fill="currentColor"/);
  assert.ok(css.indexOf('body.theme-betweentwocities') === css.indexOf('body.theme-'));
  assert.ok(!/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u.test(css + ui + markup));
  assert.match(shell, /id="b2c-shell"|__B2C_MARKUP__/);
  assert.match(read('sw.js'), /betweentwocities|b2c-header/);
  assert.match(read('sw.js'), /const CACHE_NAME = 'v105-play-menu-favorites-safearea-2026-12-25'/);
  assert.match(read('v3/build.py'), /^BUILD = 'v105-play-menu-favorites-safearea-2026-12-25'/m);
  assert.match(read('sw.js'), /const CACHE_NAME = 'v105-play-menu-favorites-safearea-2026-12-25'/);
  assert.match(read('v3/build.py'), /^BUILD = 'v105-play-menu-favorites-safearea-2026-12-25'/m);
});

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
