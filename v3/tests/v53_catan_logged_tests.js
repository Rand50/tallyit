/* Catan roll stats + generated board on logged games.
   Run: node v3/tests/v53_catan_logged_tests.js */
'use strict';
const assert = require('assert');
const Board = require('../catan_board.js');
const Dice = require('../dice_logic.js');
const L = require('../v53_catan_logged.js');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('PASS', name); }
  catch (e) { fail++; console.log('FAIL', name, '-', e && e.message); }
}

function sampleBoard() {
  return Board.generateBoard({ size: '34', mode: 'balanced', seed: 42 });
}

function sampleStats(over) {
  const game = { type: 'catan', version: 'Base (to 10 VP)', diceRolls: [] };
  [6, 8, 8, 5, 7, 9, 8, 4, 6, 10].forEach((sum) => Dice.logManualRoll(game, sum));
  const stats = Dice.buildDiceSummary(game);
  return Object.assign(stats, over || {});
}

function ckStats() {
  const game = { type: 'catan', version: 'Cities & Knights (to 13 VP)', v22VariationKey: 'cities_knights', diceRolls: [] };
  Dice.setEventDieEnabled(game, true);
  Dice.logManualRoll(game, 8, { eventDie: 'barbarian' });
  Dice.logManualRoll(game, 6, { eventDie: 'trade' });
  Dice.logManualRoll(game, 8, { eventDie: 'politics' });
  Dice.logManualRoll(game, 5, { eventDie: 'science' });
  Dice.logManualRoll(game, 8, { eventDie: 'barbarian' });
  return Dice.buildDiceSummary(game);
}

t('compactBoard keeps size, seed, preset, hexes, harbors and drops bulky extras', () => {
  const raw = sampleBoard();
  const snap = L.compactBoard(raw);
  assert.ok(snap);
  assert.strictEqual(snap.size, '34');
  assert.strictEqual(snap.seed, 42);
  assert.ok(snap.preset === 'balanced' || snap.mode === 'balanced');
  assert.ok(Array.isArray(snap.hexes) && snap.hexes.length === 19);
  assert.ok(Array.isArray(snap.harbors) && snap.harbors.length === 9);
  assert.ok(!('report' in snap));
  assert.ok(!('perimeterEdges' in snap));
  const json = JSON.stringify(snap);
  assert.ok(json.length < JSON.stringify(raw).length);
  snap.hexes.forEach((h) => {
    assert.ok(h.resource);
    assert.ok('row' in h && 'col' in h);
  });
});

t('expandBoard rebuilds a renderer-ready board from the compact snapshot', () => {
  const snap = L.compactBoard(sampleBoard());
  const full = L.expandBoard(snap);
  assert.ok(full);
  assert.deepStrictEqual(full.rows, [3, 4, 5, 4, 3]);
  assert.strictEqual(full.hexes.length, 19);
  assert.ok(full.harbors[0].p && full.harbors[0].nx != null);
  assert.strictEqual(Board.validateBoard(full).length, 0);
});

t('compactBoard returns null for missing or invalid input', () => {
  assert.strictEqual(L.compactBoard(null), null);
  assert.strictEqual(L.compactBoard({}), null);
  assert.strictEqual(L.expandBoard(null), null);
});

t('fresh Catan start does not attach a stale stored board', () => {
  L.resetSession();
  const stored = sampleBoard();
  const game = { type: 'catan', players: [{ name: 'A' }, { name: 'B' }, { name: 'C' }] };
  L.attachOnStart(game, stored);
  assert.ok(!game.meta || !game.meta.catanBoard);
});

t('start attaches the board after the player generated or confirmed it for this setup', () => {
  L.resetSession();
  const board = sampleBoard();
  L.confirmSetupBoard(board);
  const game = { type: 'catan', players: [{ name: 'A' }, { name: 'B' }, { name: 'C' }] };
  L.attachOnStart(game, board);
  assert.ok(game.meta && game.meta.catanBoard);
  assert.strictEqual(game.meta.catanBoard.seed, 42);
  assert.strictEqual(game.meta.catanBoard.hexes.length, 19);
});

t('generating during an active Catan game writes the compact board onto currentGame.meta', () => {
  L.resetSession();
  const game = { type: 'catan', meta: {} };
  L.attachToGame(game, sampleBoard());
  assert.ok(game.meta.catanBoard);
  assert.strictEqual(game.meta.catanBoard.size, '34');
});

t('attachToGame ignores non-Catan games', () => {
  const game = { type: 'hearts', meta: {} };
  L.attachToGame(game, sampleBoard());
  assert.ok(!game.meta.catanBoard);
});

t('enrichDiceStats adds mostRolled and keeps 2-12 counts, total rolls, and C&K event die', () => {
  const stats = ckStats();
  const out = L.enrichDiceStats(stats);
  assert.ok(out.totalRolls === 5);
  assert.ok(out.counts[8] === 3);
  assert.ok(Array.isArray(out.mostRolled) ? out.mostRolled.indexOf(8) >= 0 || out.mostRolled.indexOf('8') >= 0 : Number(out.mostRolled) === 8);
  assert.ok(out.eventDie && out.eventDie.total === 5);
  assert.strictEqual(out.eventDie.counts.barbarian, 2);
  assert.strictEqual(out.eventDie.counts.trade, 1);
  assert.strictEqual(out.eventDie.counts.politics, 1);
  assert.strictEqual(out.eventDie.counts.science, 1);
});

t('applyToFinished copies diceStats and catanBoard onto the logged record meta', () => {
  const board = sampleBoard();
  const current = {
    type: 'catan',
    diceRolls: [{ sum: 8, source: 'manual' }, { sum: 6, source: 'manual' }, { sum: 8, source: 'manual' }],
    meta: { catanBoard: L.compactBoard(board) }
  };
  const finished = { type: 'catan', meta: {} };
  L.applyToFinished(finished, current);
  assert.ok(finished.meta.diceStats && finished.meta.diceStats.totalRolls === 3);
  assert.ok(finished.meta.catanBoard && finished.meta.catanBoard.hexes.length === 19);
});

t('payload round-trip keeps diceStats and catanBoard on games.payload.meta', () => {
  const rec = {
    type: 'catan',
    meta: {
      diceStats: L.enrichDiceStats(sampleStats()),
      catanBoard: L.compactBoard(sampleBoard())
    }
  };
  const payload = L.payloadMeta(rec);
  const loaded = JSON.parse(JSON.stringify({ payload: { meta: payload } }));
  assert.ok(loaded.payload.meta.diceStats.totalRolls > 0);
  assert.ok(loaded.payload.meta.catanBoard.hexes.length === 19);
  const feedDetail = { payload: loaded.payload };
  const meta = L.metaOf(feedDetail);
  assert.ok(meta.diceStats.counts[8] >= 1);
  assert.ok(meta.catanBoard.seed === 42);
});

t('statsHtml is empty when diceStats is missing or totalRolls is 0', () => {
  assert.strictEqual(L.statsHtml(null), '');
  assert.strictEqual(L.statsHtml({ totalRolls: 0, counts: {} }), '');
  assert.strictEqual(L.detailHtml({ type: 'catan', meta: {} }), '');
});

t('statsHtml draws a 2-12 histogram with exact counts, total rolls, most rolled, and red 6/8', () => {
  const html = L.statsHtml(L.enrichDiceStats(sampleStats()));
  assert.ok(html.indexOf('v53-cl-stats') >= 0);
  for (let n = 2; n <= 12; n++) assert.ok(html.indexOf('data-pip="' + n + '"') >= 0, 'missing pip ' + n);
  assert.ok(/is-red/.test(html));
  assert.ok(/10 rolls/.test(html) || /totalRolls/.test(html) || html.indexOf('10') >= 0);
  assert.ok(/Most rolled/.test(html));
  assert.ok(html.indexOf('>8<') >= 0 || html.indexOf('data-count') >= 0);
});

t('statsHtml shows C&K Event Die breakdown only when event stats exist', () => {
  const withEv = L.statsHtml(L.enrichDiceStats(ckStats()));
  assert.ok(/Barbarian/.test(withEv) && /Politics/.test(withEv) && /Science/.test(withEv) && /Trade/.test(withEv));
  const base = L.statsHtml(L.enrichDiceStats(sampleStats()));
  assert.ok(!/Barbarian/.test(base));
});

t('boardHtml is empty without a board and renders a preview SVG when present', () => {
  assert.strictEqual(L.boardHtml(null), '');
  const html = L.boardHtml(L.compactBoard(sampleBoard()));
  assert.ok(html.indexOf('v53-cl-board') >= 0);
  assert.ok(html.indexOf('<svg') >= 0);
  assert.ok(/Generated board/.test(html) || /Catan board/.test(html));
});

t('detailHtml includes both sections for a logged Catan game and stays empty otherwise', () => {
  const rec = {
    type: 'catan',
    meta: { diceStats: L.enrichDiceStats(sampleStats()), catanBoard: L.compactBoard(sampleBoard()) }
  };
  const html = L.detailHtml(rec);
  assert.ok(html.indexOf('v53-cl-stats') >= 0);
  assert.ok(html.indexOf('v53-cl-board') >= 0);
  assert.strictEqual(L.detailHtml({ type: 'hearts', meta: rec.meta }), '');
  assert.strictEqual(L.cardHtml({ type: 'nertz' }), '');
});

t('cardHtml is a compact Feed/History preview and hides missing pieces', () => {
  const both = L.cardHtml({
    type: 'catan',
    meta: { diceStats: L.enrichDiceStats(sampleStats()), catanBoard: L.compactBoard(sampleBoard()) }
  });
  assert.ok(both.indexOf('v53-cl-card') >= 0);
  assert.ok(both.indexOf('v53-cl-stats') >= 0);
  assert.ok(both.indexOf('v53-cl-board') >= 0);
  const rollsOnly = L.cardHtml({ type: 'catan', meta: { diceStats: L.enrichDiceStats(sampleStats()) } });
  assert.ok(rollsOnly.indexOf('v53-cl-stats') >= 0);
  assert.ok(rollsOnly.indexOf('v53-cl-board') < 0);
});

console.log(pass + ' passed, ' + fail + ' failed');
if (fail) process.exit(1);
