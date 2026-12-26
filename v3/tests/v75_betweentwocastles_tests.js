/* Run: node v3/tests/v75_betweentwocastles_tests.js */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const BTC = require('../betweentwocastles_logic.js');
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
  const r = BTC.createGame(names || ['Rand', 'Audrey', 'Sam', 'Mia'], opts || {});
  assert.ok(r.ok, r.error);
  return r.state;
}
function must(r) {
  assert.ok(r && r.ok, r && r.error);
  return r.state;
}
function fillCastle(state, castleIndex, value) {
  let s = state;
  BTC.activeKeys(s).forEach((k) => { s = must(BTC.setScore(s, castleIndex, k, value)); });
  return s;
}

t('createGame: 3-8 ring, default 4 castles, all 15 rows, Secrets on', () => {
  const s = game();
  assert.strictEqual(BTC.GAME_KEY, 'betweentwocastles');
  assert.strictEqual(s.type, 'betweentwocastles');
  assert.strictEqual(s.players.length, 4);
  assert.strictEqual(s.castles.length, 4);
  assert.strictEqual(s.twoPlayer, false);
  assert.strictEqual(s.includeSecrets, true);
  assert.strictEqual(BTC.ROWS.length, 15);
  assert.deepStrictEqual(BTC.ALL_KEYS, [
    'food', 'living', 'utility', 'outdoor', 'activity', 'corridor', 'downstairs',
    'sleeping', 'ballrooms', 'towers', 'fountains', 'grandFoyers', 'bonusCards',
    'royalAttendants', 'throneRoom'
  ]);
  assert.deepStrictEqual(s.castles[0].playerIndexes, [0, 1]);
  assert.deepStrictEqual(s.castles[1].playerIndexes, [1, 2]);
  assert.deepStrictEqual(s.castles[2].playerIndexes, [2, 3]);
  assert.deepStrictEqual(s.castles[3].playerIndexes, [3, 0]);
  assert.ok(!BTC.createGame(['Rand']).ok);
  assert.ok(!BTC.createGame(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I']).ok);
  assert.ok(BTC.createGame(['A', 'B']).ok);
  assert.ok(BTC.createGame(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']).ok);
});

t('3-8 ring: Castle N is Player N and Player 1; each player owns two neighbors', () => {
  const s = game(['P1', 'P2', 'P3']);
  assert.strictEqual(s.castles.length, 3);
  assert.deepStrictEqual(BTC.playerCastles(s, 0), { left: 2, right: 0 });
  assert.deepStrictEqual(BTC.playerCastles(s, 1), { left: 0, right: 1 });
  assert.deepStrictEqual(BTC.playerCastles(s, 2), { left: 1, right: 2 });
  assert.strictEqual(BTC.castleBuilders(s, 2), 'P3 & P1');
});

t('2-player variant builds four solo castles', () => {
  const s = game(['Rand', 'Audrey']);
  assert.strictEqual(s.twoPlayer, true);
  assert.strictEqual(s.castles.length, 4);
  assert.deepStrictEqual(s.castles.map((c) => c.label), [
    'Rand Castle A', 'Rand Castle B', 'Audrey Castle A', 'Audrey Castle B'
  ]);
  assert.deepStrictEqual(BTC.playerCastles(s, 0), { left: 0, right: 1 });
  assert.deepStrictEqual(BTC.playerCastles(s, 1), { left: 2, right: 3 });
});

t('castle total sums active rows; player score is the lower castle', () => {
  let s = game(['Rand', 'Audrey', 'Sam']);
  s = must(BTC.setScore(s, 0, 'food', 4));
  s = must(BTC.setScore(s, 0, 'living', 8));
  s = must(BTC.setScore(s, 0, 'throneRoom', 1));
  assert.strictEqual(BTC.castleTotal(s, s.castles[0]), 13);
  s = fillCastle(s, 1, 2);
  s = fillCastle(s, 2, 1);
  const rand = BTC.playerSummary(s, 0);
  assert.strictEqual(rand.leftCastleTotal, 15);
  assert.strictEqual(rand.rightCastleTotal, 13);
  assert.strictEqual(rand.lowerCastle, 13);
  assert.strictEqual(rand.higherCastle, 15);
  assert.strictEqual(s.players[0].score, 13);
});

t('Secrets toggle hides Ballrooms, Activity, and Grand Foyers from the total', () => {
  let on = game(['Rand', 'Audrey', 'Sam'], { includeSecrets: true });
  on = must(BTC.setScore(on, 0, 'activity', 3));
  on = must(BTC.setScore(on, 0, 'ballrooms', 2));
  on = must(BTC.setScore(on, 0, 'grandFoyers', 1));
  on = must(BTC.setScore(on, 0, 'food', 4));
  assert.strictEqual(BTC.castleTotal(on, on.castles[0]), 10);
  assert.strictEqual(BTC.activeKeys(on).length, 15);

  let off = game(['Rand', 'Audrey', 'Sam'], { includeSecrets: false });
  assert.strictEqual(off.includeSecrets, false);
  assert.deepStrictEqual(BTC.activeKeys(off), BTC.ALL_KEYS.filter((k) => BTC.SECRET_KEYS.indexOf(k) < 0));
  assert.strictEqual(BTC.activeKeys(off).length, 12);
  const blocked = BTC.setScore(off, 0, 'ballrooms', 5);
  assert.ok(!blocked.ok);
  off = must(BTC.setScore(off, 0, 'food', 4));
  off.castles[0].scores.ballrooms = 9;
  assert.strictEqual(BTC.castleTotal(off, off.castles[0]), 4);
});

t('highest lower-castle wins; higher castle breaks a tie; shared win if both match', () => {
  let s = game(['Rand', 'Audrey', 'Sam']);
  s = fillCastle(s, 0, 4);
  s = fillCastle(s, 1, 3);
  s = fillCastle(s, 2, 2);
  let ranked = BTC.standings(s);
  assert.strictEqual(ranked[0].name, 'Audrey');
  assert.ok(ranked[0].isWinner);
  assert.strictEqual(s.players[0].score, Math.min(s.players[0].leftCastleTotal, s.players[0].rightCastleTotal));
  assert.strictEqual(s.players[0].score, 30);

  s = game(['Ann', 'Bo', 'Cy']);
  BTC.activeKeys(s).forEach((k) => {
    s = must(BTC.setScore(s, 0, k, 3));
    s = must(BTC.setScore(s, 1, k, 3));
    s = must(BTC.setScore(s, 2, k, 2));
  });
  ranked = BTC.standings(s);
  assert.strictEqual(ranked[0].name, 'Bo');
  assert.strictEqual(ranked[0].lowerCastle, 45);
  assert.ok(ranked[1].lowerCastle < ranked[0].lowerCastle);
  assert.strictEqual(ranked.filter((r) => r.isWinner).length, 1);

  s = game(['Ann', 'Bo']);
  s = must(BTC.setScore(s, 0, 'food', 10));
  s = must(BTC.setScore(s, 1, 'food', 20));
  s = must(BTC.setScore(s, 2, 'food', 10));
  s = must(BTC.setScore(s, 3, 'food', 15));
  ranked = BTC.standings(s);
  assert.strictEqual(ranked[0].lowerCastle, ranked[1].lowerCastle);
  assert.ok(ranked[0].higherCastle > ranked[1].higherCastle);
  assert.strictEqual(ranked[0].name, 'Ann');
  assert.strictEqual(ranked.filter((r) => r.isWinner).length, 1);

  s = game(['Ann', 'Bo']);
  s = fillCastle(s, 0, 2);
  s = fillCastle(s, 1, 3);
  s = fillCastle(s, 2, 2);
  s = fillCastle(s, 3, 3);
  ranked = BTC.standings(s);
  assert.strictEqual(ranked[0].lowerCastle, ranked[1].lowerCastle);
  assert.strictEqual(ranked[0].higherCastle, ranked[1].higherCastle);
  assert.strictEqual(ranked.filter((r) => r.isWinner).length, 2);
  assert.strictEqual(s.winner, 'Ann, Bo');
});

t('bumpScore supports -1 / +1 / +5 and rejects going below 0', () => {
  let s = game();
  s = must(BTC.bumpScore(s, 0, 'food', 5));
  assert.strictEqual(s.castles[0].scores.food, 5);
  s = must(BTC.bumpScore(s, 0, 'food', 1));
  assert.strictEqual(s.castles[0].scores.food, 6);
  s = must(BTC.bumpScore(s, 0, 'food', -1));
  assert.strictEqual(s.castles[0].scores.food, 5);
  s = must(BTC.setScore(s, 0, 'food', 0));
  assert.ok(!BTC.bumpScore(s, 0, 'food', -1).ok);
});

t('undo restores the previous castle score', () => {
  let s = game();
  assert.strictEqual(BTC.canUndo(s), false);
  s = must(BTC.setScore(s, 0, 'sleeping', 12));
  assert.strictEqual(BTC.canUndo(s), true);
  s = must(BTC.undo(s));
  assert.strictEqual(s.castles[0].scores.sleeping, 0);
  assert.strictEqual(BTC.canUndo(s), false);
});

t('finish writes History with per-castle breakdown and lower/higher castles', () => {
  let s = game(['Rand', 'Audrey', 'Sam', 'Mia']);
  s = must(BTC.setScore(s, 0, 'food', 4));
  s = must(BTC.setScore(s, 0, 'living', 8));
  const fin = BTC.finish(s);
  assert.ok(fin.ok, fin.error);
  const rec = fin.record;
  assert.strictEqual(rec.type, 'betweentwocastles');
  assert.strictEqual(rec.lowWins, false);
  assert.strictEqual(rec.castles.length, 4);
  assert.strictEqual(rec.castles[0].scores.food, 4);
  assert.strictEqual(rec.castles[0].total, 12);
  rec.players.forEach((p) => {
    assert.ok(typeof p.lowerCastle === 'number');
    assert.ok(typeof p.higherCastle === 'number');
    assert.strictEqual(p.score, p.lowerCastle);
  });
  const d = RT.describeRecord(rec);
  assert.strictEqual(d.gameKey, 'betweentwocastles');
  assert.strictEqual(d.gameName, 'Between Two Castles');
  assert.ok(d.categories.some((c) => c.key === 'lowerCastle'));
  assert.ok(d.categories.some((c) => c.key === 'higherCastle'));
  assert.ok(d.extra && Array.isArray(d.extra.castles) && d.extra.castles.length === 4);
  const lb = Social.computeGroupLeaderboard([rec], [], { gameType: 'betweentwocastles' });
  assert.ok(Array.isArray(lb));
});

t('History record_tools edit recomputes castle totals, lower castle, and winner', () => {
  let s = game(['Rand', 'Audrey', 'Sam']);
  s = fillCastle(s, 0, 1);
  s = fillCastle(s, 1, 1);
  s = fillCastle(s, 2, 1);
  const rec = BTC.finish(s).record;
  const edited = RT.recomputeRecord(rec, {
    categories: [{ index: 0, key: 'castle-0-food', value: 20 }]
  }, { enforcePermission: false });
  assert.ok(edited.ok, (edited.errors || []).join('; '));
  assert.strictEqual(edited.record.castles[0].scores.food, 20);
  assert.ok(edited.record.players[0].score >= 15);
});

t('catalog, house rules, and aliases register Between Two Castles', () => {
  assert.strictEqual(Social.GAMES_META.betweentwocastles.low, false);
  assert.strictEqual(Social.GAMES_META.betweentwocastles.name, 'Between Two Castles');
  assert.strictEqual(VC.normalizeGameKey('betweentwocastles'), 'betweentwocastles');
  assert.strictEqual(VC.normalizeGameKey('Between Two Castles'), 'betweentwocastles');
  assert.strictEqual(VC.normalizeGameKey('between-two-castles'), 'betweentwocastles');
  const schema = HR.getRuleSchema('betweentwocastles');
  assert.ok(Array.isArray(schema));
  assert.ok(schema.some((r) => r.key === 'includeSecrets' && r.defaultValue === true));
  assert.strictEqual(RT.GAMES.betweentwocastles.name, 'Between Two Castles');
  const vars = VC.getVariationsForGame('betweentwocastles');
  assert.ok(vars.some((v) => v.isDefault));
});

t('sanitizeScan scores a vision grid with the deterministic scorer', () => {
  const scan = BTC.sanitizeScan({
    confidence: 'high',
    tiles: [
      { row: 0, col: 0, category: 'throneRoom', name: 'Throne Room', wants: ['food', 'living'], spots: [{ row: 0, col: -1 }, { row: 0, col: 2 }] },
      { row: 0, col: 1, category: 'throneRoom', name: 'Throne Room', wants: ['food', 'living'], spots: [{ row: 0, col: -1 }, { row: 0, col: 2 }] },
      { row: 0, col: -1, category: 'food', name: 'Wine Room', wants: 'sleeping', axis: 'vertical', pointsEach: 2 },
      { row: 1, col: -1, category: 'sleeping', name: 'Solar' },
      { row: 0, col: 2, category: 'living', name: 'Map Room', wants: 'sleeping', pointsEach: 1 }
    ]
  });
  assert.strictEqual(scan.categories.food, 2);
  assert.strictEqual(scan.categories.throneRoom, 4);
  assert.strictEqual(scan.categories.sleeping, 1);
  assert.ok(scan.grid && scan.grid.tiles.length === 5);
});

t('sanitizeScan maps Gemini output onto the 15 scorepad keys and clamps junk', () => {
  const raw = {
    confidence: 'HIGH',
    categories: {
      food: 7.9,
      living: -3,
      utility: '4',
      outdoor: 120,
      activity: 2,
      corridor: 1,
      downstairs: 5,
      sleeping: 8,
      ballrooms: 3,
      towers: 4,
      fountains: 5,
      grandFoyers: 6,
      bonusCards: 2,
      royalAttendants: 3,
      throneRoom: 4,
      alcove: 99,
      Food: 1
    },
    rooms: [
      { name: 'Wine Room', category: 'food', points: 4, note: 'sleeping rooms above and below' },
      { name: 'Mystery', category: 'alcove', points: 9, note: 'unknown' },
      { name: '', category: 'living', points: -1, note: 12 }
    ],
    warnings: ['Throne Room glare', '', 4, 'Check the fountain']
  };
  const scan = BTC.sanitizeScan(raw);
  assert.strictEqual(scan.confidence, 'high');
  assert.deepStrictEqual(Object.keys(scan.categories), BTC.ALL_KEYS);
  assert.strictEqual(scan.categories.food, 7);
  assert.strictEqual(scan.categories.living, 0);
  assert.strictEqual(scan.categories.utility, 4);
  assert.strictEqual(scan.categories.outdoor, 99);
  assert.strictEqual(scan.categories.throneRoom, 4);
  assert.ok(!('alcove' in scan.categories));
  assert.strictEqual(scan.rooms.length, 2);
  assert.strictEqual(scan.rooms[0].category, 'food');
  assert.strictEqual(scan.rooms[0].points, 4);
  assert.strictEqual(scan.rooms[1].category, 'living');
  assert.strictEqual(scan.rooms[1].points, 0);
  assert.deepStrictEqual(scan.warnings, ['Throne Room glare', 'Check the fountain']);
  assert.strictEqual(scan.total, BTC.ALL_KEYS.reduce((s, k) => s + scan.categories[k], 0));
  const empty = BTC.sanitizeScan(null);
  assert.strictEqual(empty.confidence, 'low');
  BTC.ALL_KEYS.forEach((k) => assert.strictEqual(empty.categories[k], 0));
});

t('applyScan writes the active castle once and Undo restores the previous scores', () => {
  let s = game();
  s = must(BTC.setScore(s, 0, 'food', 2));
  s = must(BTC.setScore(s, 1, 'living', 5));
  const before = JSON.parse(JSON.stringify(s.castles[0].scores));
  const scan = BTC.sanitizeScan({
    confidence: 'medium',
    categories: { food: 7, living: 8, utility: 4, outdoor: 3, activity: 2, corridor: 1, downstairs: 5, sleeping: 8, ballrooms: 3, towers: 4, fountains: 5, grandFoyers: 6, bonusCards: 2, royalAttendants: 3, throneRoom: 4 }
  });
  s = must(BTC.applyScan(s, 0, scan.categories));
  assert.strictEqual(s.castles[0].scores.food, 7);
  assert.strictEqual(s.castles[0].scores.living, 8);
  assert.strictEqual(s.castles[0].scores.throneRoom, 4);
  assert.strictEqual(s.castles[1].scores.living, 5);
  assert.strictEqual(s.selectedCastle, 0);
  assert.ok(BTC.canUndo(s));
  const undone = must(BTC.undo(s));
  assert.deepStrictEqual(undone.castles[0].scores, before);
  assert.strictEqual(undone.castles[1].scores.living, 5);
  assert.ok(!BTC.applyScan(s, 9, scan.categories).ok);
});

t('applyScan skips Secrets rows when those rows are off the pad', () => {
  let s = game(['Rand', 'Audrey', 'Sam', 'Mia'], { includeSecrets: false });
  s = must(BTC.applyScan(s, 0, { food: 4, activity: 9, ballrooms: 8, grandFoyers: 7, throneRoom: 2 }));
  assert.strictEqual(s.castles[0].scores.food, 4);
  assert.strictEqual(s.castles[0].scores.throneRoom, 2);
  assert.strictEqual(s.castles[0].scores.activity, 0);
  assert.strictEqual(s.castles[0].scores.ballrooms, 0);
  assert.strictEqual(s.castles[0].scores.grandFoyers, 0);
});

t('markup, safe-area, and cache stay scoped to Between Two Castles', () => {
  const css = read('v3/betweentwocastles.css');
  const ui = read('v3/betweentwocastles.js');
  const markup = read('v3/betweentwocastles_markup.html');
  const shell = read('v3/shell.html');
  assert.match(css, /var\(--tt-sat, 0px\)/);
  assert.ok(!/--tt-sat-c/.test(css), 'Between Two Castles header must not use --tt-sat-c');
  assert.match(css, /b2castles-header-a/);
  assert.match(css, /pointer-events:\s*none/);
  assert.match(ui, /BetweenTwoCastlesEngineSync/);
  assert.match(markup, /id="btc-shell"/);
  assert.ok(!/id="btc-undo"/.test(markup) && !/id="btc-save"/.test(markup), 'scoring uses the shared dock, not a second Undo / Save Game bar');
  assert.ok(!/btc-modes/.test(markup), 'Players standings stay visible, so the Castles / Players toggle is omitted');
  assert.ok(!/tt-44-exempt/.test(ui), 'score rows are 44px tap targets, not exempt');
  assert.ok(!/id="btc-scan-btn"/.test(markup), 'Scan Castle lives in Extras, not on the castle card');
  assert.match(markup, /id="btc-scan-file"/);
  assert.match(markup, /accept="image\/\*"/);
  assert.match(markup, /capture="environment"/);
  assert.match(markup, /id="btc-scan-sheet"/);
  assert.match(markup, /id="btc-scan-tiles"/);
  assert.match(markup, /id="btc-scan-counts"/);
  assert.match(markup, /Review Scan/);
  assert.match(markup, /Apply to Scorepad/);
  assert.match(ui, /scan-castle/);
  assert.match(ui, /Authorization/);
  assert.match(ui, /0\.82/);
  assert.match(ui, /1280/);
  assert.match(css, /\.btc-row \{[\s\S]*?min-height:\s*44px/);
  assert.match(css, /\.btc-scan-row \{[\s\S]*?height:\s*auto;[\s\S]*?min-height:\s*52px;[\s\S]*?padding:\s*8px 0;/);
  assert.match(css, /\.btc-scan-row-note \{[\s\S]*?line-height:\s*1\.3;/);
  assert.match(css, /@media \(min-width: 700px\) \{[\s\S]*?\.btc-hero \{[\s\S]*?min-height:\s*calc\(104px \+ var\(--tt-sat, 0px\)\)/);
  assert.match(css, /@media \(min-width: 1024px\) \{[\s\S]*?\.btc-row \{ min-height: 44px; height: auto; \}/);
  assert.ok(css.indexOf('body.theme-betweentwocastles') === css.indexOf('body.theme-'));
  assert.ok(!/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u.test(css + ui + markup));
  assert.match(shell, /id="btc-shell"|__BTC_MARKUP__/);
  assert.match(read('sw.js'), /b2castles-header-a/);
  assert.match(read('sw.js'), /const CACHE_NAME = 'v105-play-menu-favorites-safearea-2026-12-25'/);
  assert.match(read('v3/build.py'), /^BUILD = 'v105-play-menu-favorites-safearea-2026-12-25'/m);
  assert.match(read('sw.js'), /const CACHE_NAME = 'v105-play-menu-favorites-safearea-2026-12-25'/);
  assert.match(read('v3/build.py'), /^BUILD = 'v105-play-menu-favorites-safearea-2026-12-25'/m);
});

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
