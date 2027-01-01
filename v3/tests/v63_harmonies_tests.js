/* Run: node v3/tests/v63_harmonies_tests.js */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const HM = require('../harmonies_logic.js');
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
  const r = HM.createGame(names || ['Rand', 'Audrey', 'Sam'], opts || {});
  assert.ok(r.ok, r.error);
  return r.state;
}
function must(r) {
  assert.ok(r && r.ok, r && r.error);
  return r.state;
}

t('createGame: 1-4 players, solo ok, categories at 0, spirit off, river side, highest wins', () => {
  const s = game();
  assert.strictEqual(HM.GAME_KEY, 'harmonies');
  assert.strictEqual(s.type, 'harmonies');
  assert.strictEqual(s.players.length, 3);
  assert.strictEqual(s.lowWins, false);
  assert.strictEqual(s.naturesSpirit, false);
  assert.strictEqual(s.boardSide, 'river');
  assert.strictEqual(HM.waterSubtitle(s), 'River');
  assert.strictEqual(s.version, 'Side A (River)');
  assert.deepStrictEqual(s.players.map((p) => p.score), [0, 0, 0]);
  assert.strictEqual(s.players[0].trees, 0);
  assert.strictEqual(s.players[0].animalCubes, 0);
  assert.ok(!HM.createGame([]).ok);
  assert.ok(!HM.createGame(['A', 'B', 'C', 'D', 'E']).ok);
  assert.ok(HM.createGame(['Solo']).ok);
  assert.ok(HM.createGame(['A', 'B', 'C', 'D']).ok);
  assert.ok(!HM.createGame(['Rand', 'rand']).ok);
});

t('category steps and direct entry add into the player total', () => {
  let s = game();
  s = must(HM.adjustScore(s, 0, 'trees', 1));
  s = must(HM.setScore(s, 0, 'trees', 15));
  s = must(HM.setScore(s, 0, 'mountains', 10));
  s = must(HM.setScore(s, 0, 'fields', 10));
  s = must(HM.setScore(s, 0, 'buildings', 5));
  s = must(HM.setScore(s, 0, 'water', 8));
  s = must(HM.setScore(s, 0, 'animals', 5));
  assert.strictEqual(s.players[0].trees, 15);
  assert.strictEqual(HM.playerTotal(s, 0), 53);
  assert.strictEqual(s.players[0].score, 53);
  assert.ok(!HM.setScore(s, 0, 'trees', -1).ok);
  assert.ok(!HM.setScore(s, 0, 'naturesSpirit', 3).ok);
  s = must(HM.adjustScore(s, 0, 'animals', -2));
  assert.strictEqual(s.players[0].animals, 3);
  s = must(HM.adjustScore(s, 0, 'animals', -20));
  assert.strictEqual(s.players[0].animals, 0);
});

t('undo restores every increment and direct edit', () => {
  let s = game();
  s = must(HM.setScore(s, 1, 'trees', 12));
  s = must(HM.adjustScore(s, 1, 'trees', 1));
  assert.strictEqual(s.players[1].trees, 13);
  assert.ok(HM.canUndo(s));
  s = must(HM.undo(s));
  assert.strictEqual(s.players[1].trees, 12);
  s = must(HM.undo(s));
  assert.strictEqual(s.players[1].trees, 0);
  assert.ok(!HM.canUndo(s));
  assert.ok(!HM.undo(s).ok);
});

t("Nature's Spirit toggle adds a row and includes it in the total", () => {
  let s = game(['Audrey', 'Rand'], { naturesSpirit: false });
  s = must(HM.setScore(s, 0, 'trees', 10));
  assert.strictEqual(s.players[0].score, 10);
  s = must(HM.setNaturesSpirit(s, true));
  assert.strictEqual(s.naturesSpirit, true);
  assert.ok(/Nature's Spirit/.test(s.version));
  s = must(HM.setScore(s, 0, 'naturesSpirit', 7));
  assert.strictEqual(s.players[0].naturesSpirit, 7);
  assert.strictEqual(s.players[0].score, 17);
  s = must(HM.setNaturesSpirit(s, false));
  assert.strictEqual(s.players[0].score, 10);
  s = must(HM.undo(s));
  assert.strictEqual(s.naturesSpirit, true);
  assert.strictEqual(s.players[0].score, 17);
});

t('board side changes the Water subtitle and does not change the total', () => {
  let s = game(['Rand'], { boardSide: 'river' });
  s = must(HM.setScore(s, 0, 'water', 8));
  assert.strictEqual(HM.waterSubtitle(s), 'River');
  assert.strictEqual(s.players[0].score, 8);
  s = must(HM.setBoardSide(s, 'islands'));
  assert.strictEqual(s.boardSide, 'islands');
  assert.strictEqual(HM.waterSubtitle(s), 'Islands');
  assert.strictEqual(s.version, 'Side B (Islands)');
  assert.strictEqual(s.players[0].score, 8);
  s = must(HM.setBoardSide(s, 'Side A (River)'));
  assert.strictEqual(HM.waterSubtitle(s), 'River');
});

t('selectPlayer keeps scoring on the chosen seat', () => {
  let s = game();
  s = must(HM.selectPlayer(s, 2));
  assert.strictEqual(s.selected, 2);
  s = must(HM.setScore(s, s.selected, 'fields', 9));
  assert.strictEqual(s.players[2].fields, 9);
  assert.strictEqual(s.players[0].fields, 0);
  assert.ok(!HM.selectPlayer(s, 9).ok);
});

t('highest total wins; a score tie uses Animal cubes, otherwise the win is shared', () => {
  let s = game(['Rand', 'Audrey', 'Sam']);
  s = must(HM.setScore(s, 0, 'trees', 20));
  s = must(HM.setScore(s, 1, 'trees', 20));
  s = must(HM.setScore(s, 2, 'trees', 11));
  let fin = HM.finish(s);
  assert.strictEqual(fin.record.winner, 'Rand, Audrey');
  assert.ok(fin.record.players[0].isWinner && fin.record.players[1].isWinner);
  assert.ok(!fin.record.players[2].isWinner);
  s = must(HM.setAnimalCubes(s, 0, 2));
  s = must(HM.setAnimalCubes(s, 1, 5));
  fin = HM.finish(s);
  assert.strictEqual(fin.record.winner, 'Audrey');
  assert.strictEqual(fin.record.players[1].place, 1);
  assert.strictEqual(fin.record.players[0].place, 2);
  assert.ok(!fin.record.players[0].isWinner);
  s = must(HM.setAnimalCubes(s, 0, 5));
  fin = HM.finish(s);
  assert.strictEqual(fin.record.winner, 'Rand, Audrey');
  assert.strictEqual(fin.record.players[0].animalCubes, 5);
  s = must(HM.adjustAnimalCubes(s, 0, -5));
  s = must(HM.adjustAnimalCubes(s, 1, -5));
  fin = HM.finish(s);
  assert.strictEqual(fin.record.winner, 'Rand, Audrey');
});

t('solo mode finishes with that player as the winner', () => {
  let s = game(['Rand'], { id: 'hm-solo' });
  s = must(HM.setScore(s, 0, 'mountains', 6));
  const rec = HM.finish(s).record;
  assert.strictEqual(rec.players.length, 1);
  assert.strictEqual(rec.winner, 'Rand');
  assert.ok(rec.players[0].isWinner);
  assert.strictEqual(rec.players[0].score, 6);
});

t('finish writes placements, winner, and History category breakdown', () => {
  let s = game(['Rand', 'Audrey', 'Sam'], { id: 'hm1', houseRules: { boardSide: 'river', naturesSpirit: false } });
  s = must(HM.setScore(s, 0, 'trees', 15));
  s = must(HM.setScore(s, 0, 'mountains', 10));
  s = must(HM.setScore(s, 0, 'fields', 10));
  s = must(HM.setScore(s, 0, 'buildings', 5));
  s = must(HM.setScore(s, 0, 'water', 8));
  s = must(HM.setScore(s, 0, 'animals', 5));
  s = must(HM.setScore(s, 1, 'trees', 20));
  s = must(HM.setScore(s, 1, 'fields', 18));
  s = must(HM.setScore(s, 1, 'animals', 9));
  s = must(HM.setScore(s, 2, 'trees', 14));
  s = must(HM.setScore(s, 2, 'water', 12));
  s = must(HM.setScore(s, 2, 'buildings', 15));
  const fin = HM.finish(s);
  assert.ok(fin.ok, fin.error);
  const rec = fin.record;
  assert.strictEqual(rec.type, 'harmonies');
  assert.strictEqual(rec.game_key, 'harmonies');
  assert.strictEqual(rec.lowWins, false);
  assert.strictEqual(rec.players[0].score, 53);
  assert.strictEqual(rec.players[1].score, 47);
  assert.strictEqual(rec.players[2].score, 41);
  assert.strictEqual(rec.winner, 'Rand');
  assert.strictEqual(rec.players[0].place, 1);
  assert.strictEqual(rec.players[1].place, 2);
  assert.strictEqual(rec.players[2].place, 3);
  assert.ok(rec.meta && rec.meta.harmonies);
  assert.strictEqual(rec.meta.harmonies.naturesSpirit, false);
  assert.strictEqual(rec.meta.harmonies.waterSubtitle, 'River');
  assert.ok(!('naturesSpirit' in rec.players[0]));

  const d = RT.describeRecord(rec);
  assert.strictEqual(d.gameKey, 'harmonies');
  assert.strictEqual(d.gameName, 'Harmonies');
  assert.strictEqual(d.mode, 'categories');
  assert.ok(d.categories.some((c) => c.key === 'trees' && c.label === 'Trees'));
  assert.ok(d.categories.some((c) => c.key === 'mountains'));
  assert.ok(d.categories.some((c) => c.key === 'animalCubes' && c.tiebreakOnly));
  assert.ok(!d.categories.some((c) => c.key === 'naturesSpirit'));
  assert.deepStrictEqual(d.players.map((p) => p.score), [53, 47, 41]);
  assert.deepStrictEqual(d.players.map((p) => p.place), [1, 2, 3]);
  assert.strictEqual(d.winnerNames.join(', '), 'Rand');
  const lb = Social.computeGroupLeaderboard([rec], [], { gameType: 'harmonies' });
  assert.ok(Array.isArray(lb));
});

t("History record_tools edit recomputes Harmonies totals and the Animal cubes tiebreak", () => {
  let s = game(['Rand', 'Audrey']);
  s = must(HM.setScore(s, 0, 'trees', 10));
  s = must(HM.setScore(s, 1, 'trees', 10));
  s = must(HM.setAnimalCubes(s, 1, 3));
  const rec = HM.finish(s).record;
  assert.strictEqual(rec.winner, 'Audrey');
  const edited = RT.recomputeRecord(rec, { categories: [{ index: 0, key: 'trees', value: 14 }] }, { enforcePermission: false });
  assert.ok(edited.ok, (edited.errors || []).join('; '));
  assert.strictEqual(edited.record.players[0].trees, 14);
  assert.strictEqual(edited.record.players[0].score, 14);
  assert.strictEqual(edited.record.winner, 'Rand');
  const cubes = RT.recomputeRecord(edited.record, { categories: [{ index: 1, key: 'trees', value: 14 }, { index: 1, key: 'animalCubes', value: 4 }] }, { enforcePermission: false });
  assert.ok(cubes.ok, (cubes.errors || []).join('; '));
  assert.strictEqual(cubes.record.players[0].score, 14);
  assert.strictEqual(cubes.record.players[1].score, 14);
  assert.strictEqual(cubes.record.players[1].animalCubes, 4);
  assert.strictEqual(cubes.record.winner, 'Audrey');
  const d = RT.describeRecord(cubes.record);
  assert.strictEqual(d.players[1].place, 1);
  assert.strictEqual(d.players[0].place, 2);
});

t("Nature's Spirit finish and History breakdown include the spirit row", () => {
  let s = game(['Audrey', 'Rand'], { houseRules: { naturesSpirit: true, boardSide: 'islands' } });
  s = must(HM.setScore(s, 0, 'water', 10));
  s = must(HM.setScore(s, 0, 'naturesSpirit', 5));
  s = must(HM.setScore(s, 1, 'water', 12));
  const rec = HM.finish(s).record;
  assert.strictEqual(rec.players[0].naturesSpirit, 5);
  assert.strictEqual(rec.players[0].score, 15);
  assert.strictEqual(rec.winner, 'Audrey');
  assert.strictEqual(rec.meta.harmonies.waterSubtitle, 'Islands');
  const d = RT.describeRecord(rec);
  assert.ok(d.categories.some((c) => c.key === 'naturesSpirit' && c.label === "Nature's Spirit"));
});

t('catalog, house rules, and aliases register Harmonies', () => {
  assert.strictEqual(Social.GAMES_META.harmonies.low, false);
  assert.strictEqual(Social.GAMES_META.harmonies.name, 'Harmonies');
  assert.strictEqual(VC.normalizeGameKey('harmonies'), 'harmonies');
  assert.strictEqual(VC.normalizeGameKey("Harmonies"), 'harmonies');
  const schema = HR.getRuleSchema('harmonies');
  assert.ok(schema.some((r) => r.key === 'boardSide' && r.defaultValue === 'river'));
  assert.ok(schema.some((r) => r.key === 'naturesSpirit' && r.defaultValue === false));
  const defs = HR.getDefaultRules('harmonies');
  assert.strictEqual(defs.boardSide, 'river');
  assert.strictEqual(defs.naturesSpirit, false);
  assert.strictEqual(RT.GAMES.harmonies.name, 'Harmonies');
  const vars = VC.getVariationsForGame('harmonies');
  assert.ok(vars.some((v) => v.versionLabel === 'Side A (River)' && v.isDefault));
  assert.ok(vars.some((v) => /Islands/.test(v.versionLabel)));
  assert.ok(vars.some((v) => /Nature/.test(v.name)));
});

t('tracker markup, icons, and iPhone scroll lock stay scoped to Harmonies', () => {
  const css = read('v3/harmonies.css');
  const ui = read('v3/harmonies.js');
  const markup = read('v3/harmonies_markup.html');
  const shell = read('v3/shell.html');
  assert.match(css, /body\.theme-harmonies \.hm-val[\s\S]*dashed/);
  assert.match(css, /background-position:\s*center,\s*center 72%/);
  assert.ok(!/margin-top:\s*-/.test(css), 'bands must not overlap with a negative margin');
  assert.match(ui, /if \(editing !== key\) return;/);
  assert.match(markup, /id="hm-spirit"/);
  assert.match(ui, /\$\('hm-spirit'\)/);
  assert.match(css, /body\.theme-harmonies\.theme-harmonies\.v262-ctl-body[\s\S]*padding-bottom:\s*0 !important/);
  assert.ok(css.indexOf('body.theme-harmonies') === css.indexOf('body.theme-'));
  assert.ok(!/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u.test(css + ui + markup));
  assert.match(ui, /preventScroll:\s*true/);
  assert.match(ui, /M3 19 L9 7/);
  assert.match(ui, /HarmoniesEngineSync/);
  assert.match(markup, /Harmonies/);
  assert.doesNotMatch(markup, /Score Tracker/);
  assert.match(css, /harmonies-band-forest-peaks\.webp/);
  assert.match(css, /harmonies-band-fields-village\.webp/);
  assert.match(css, /harmonies-band-river-wildlife\.webp/);
  assert.ok(shell.indexOf('id="hm-shell"') < 0 || /#hm-shell \{ display: none; \}/.test(shell));
  assert.match(shell, /id="hm-setup"/);
  assert.match(shell, /id="hm-spirit-toggle"/);
  assert.match(read('sw.js'), /harmonies-box-flat\.webp/);
  assert.match(read('sw.js'), /const CACHE_NAME = 'v126-nertz-signtoggle-2027-01-01'/);
});

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
