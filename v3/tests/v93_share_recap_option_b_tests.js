/* Option B Share Recap: winner spotlight, winning margin, ties, score units,
   2/4/7-player standings layouts, and lowest-score-wins games.
   Run: node v3/tests/v93_share_recap_option_b_tests.js */
'use strict';
const assert = require('assert');
const R = require('../share_recap.js');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('PASS', name); }
  catch (e) { fail++; console.log('FAIL', name, '-', e && e.message); }
}

function game(over) {
  return Object.assign({
    type: 'flip7',
    gameName: 'Flip 7',
    endTime: '2026-12-21T22:15:00.000Z',
    players: [
      { name: 'Audrey', score: 142 },
      { name: 'Kit', score: 125 },
      { name: 'Rand', score: 118 },
      { name: 'Maya', score: 97 }
    ]
  }, over || {});
}

t('spotlight names the winner in uppercase with a Winner eyebrow', () => {
  const spot = R.spotlightOf(R.normalizeRecap(game()));
  assert.strictEqual(spot.eyebrow, 'Winner');
  assert.strictEqual(spot.name, 'AUDREY');
  assert.strictEqual(spot.tied, false);
  assert.strictEqual(spot.score, 142);
  assert.strictEqual(spot.unit, 'POINTS');
});

t('winning margin is the gap to second place', () => {
  const rec = R.normalizeRecap(game());
  assert.strictEqual(rec.margin, 17);
  assert.strictEqual(R.spotlightOf(rec).marginLabel, 'Won by 17 points');
});

t('Catan spotlight uses VP and a VP margin', () => {
  const rec = R.normalizeRecap({
    type: 'catan',
    gameName: 'Catan',
    players: [
      { name: 'Audrey', score: 10 },
      { name: 'Kit', score: 8 },
      { name: 'Rand', score: 7 }
    ]
  });
  const spot = R.spotlightOf(rec);
  assert.strictEqual(spot.unit, 'VP');
  assert.strictEqual(spot.score, 10);
  assert.strictEqual(spot.marginLabel, 'Won by 2 VP');
});

t('ties show Tied for 1st and join the tied names', () => {
  const rec = R.normalizeRecap({
    type: 'catan',
    gameName: 'Catan',
    players: [
      { name: 'Audrey', score: 10 },
      { name: 'Kit', score: 10 },
      { name: 'Rand', score: 7 }
    ]
  });
  const spot = R.spotlightOf(rec);
  assert.strictEqual(rec.tied, true);
  assert.strictEqual(spot.tied, true);
  assert.strictEqual(spot.marginLabel, 'Tied for 1st');
  assert.ok(/AUDREY/.test(spot.name) && /KIT/.test(spot.name));
  assert.strictEqual(spot.score, 10);
});

t('Hearts lowest-score-wins ranks the lowest total first and measures the margin upward', () => {
  const rec = R.normalizeRecap({
    type: 'hearts',
    gameName: 'Hearts',
    players: [
      { name: 'Audrey', score: 42 },
      { name: 'Kit', score: 18 },
      { name: 'Rand', score: 31 }
    ]
  });
  assert.strictEqual(rec.lowWins, true);
  assert.strictEqual(rec.standings[0].name, 'Kit');
  assert.strictEqual(rec.winnerScore, 18);
  assert.strictEqual(rec.margin, 13);
  const spot = R.spotlightOf(rec);
  assert.strictEqual(spot.name, 'KIT');
  assert.strictEqual(spot.marginLabel, 'Won by 13 points');
  assert.strictEqual(spot.unit, 'POINTS');
});

t('2-player standings use a horizontal ranked column layout', () => {
  const rec = R.normalizeRecap(game({
    players: [{ name: 'Audrey', score: 120 }, { name: 'Kit', score: 98 }]
  }));
  const layout = R.standingsLayout(rec);
  assert.strictEqual(layout.mode, 'columns');
  assert.strictEqual(layout.columns, 2);
  assert.deepStrictEqual(layout.rows.map((r) => r.placeLabel), ['1st', '2nd']);
  assert.deepStrictEqual(layout.rows.map((r) => r.name), ['Audrey', 'Kit']);
});

t('4-player standings stay in four ranked columns', () => {
  const layout = R.standingsLayout(R.normalizeRecap(game()));
  assert.strictEqual(layout.mode, 'columns');
  assert.strictEqual(layout.columns, 4);
  assert.deepStrictEqual(layout.rows.map((r) => r.placeLabel), ['1st', '2nd', '3rd', '4th']);
  assert.strictEqual(layout.rows[0].score, 142);
});

t('7-player standings switch to a two-column ranked grid', () => {
  const players = [];
  for (let i = 0; i < 7; i++) players.push({ name: 'P' + (i + 1), score: 70 - i * 5 });
  const rec = R.normalizeRecap(game({ players: players }));
  const layout = R.standingsLayout(rec);
  assert.strictEqual(layout.mode, 'grid');
  assert.strictEqual(layout.columns, 2);
  assert.strictEqual(layout.rows.length, 7);
  assert.strictEqual(layout.rows[0].placeLabel, '1st');
  assert.strictEqual(layout.rows[6].placeLabel, '7th');
  assert.strictEqual(layout.rows[6].name, 'P7');
});

t('every catalog game has an original recap theme with banner colors and a motif', () => {
  const keys = [
    'flip7', '7wonders', 'carcassonne', 'catan', 'ohhell', 'hearts', 'nertz', 'rummikub',
    'qwirkle', 'spoons', 'aeonsend', 'backgammon', 'tickettoride', 'terraformingmars',
    'euchre', 'wingspan', 'harmonies', 'cascadia', 'azul', 'yahtzee', 'liarsdice',
    'betweentwocastles', 'betweentwocities', 'wyrmspan', 'viticulture', 'libertalia', 'skyjo', 'other'
  ];
  assert.strictEqual(keys.length, 28);
  keys.forEach((gk) => {
    const theme = R.themeOf(gk);
    assert.ok(theme, gk);
    assert.ok(/^#[0-9a-fA-F]{6}$/.test(theme.banner), gk + ' banner');
    assert.ok(/^#[0-9a-fA-F]{6}$/.test(theme.ink), gk + ' ink');
    assert.ok(theme.motif, gk + ' motif');
    assert.ok(R.contrastRatio(theme.ink, theme.banner) >= 4.5, gk + ' banner contrast ' + R.contrastRatio(theme.ink, theme.banner));
  });
  assert.strictEqual(R.themeOf('flip7').motif, 'cards');
  assert.strictEqual(R.themeOf('catan').motif, 'hexes');
  assert.strictEqual(R.themeOf('betweentwocastles').motif, 'arches');
  assert.strictEqual(R.themeOf('skyjo').motif, 'sky');
});

t('scoreUnit maps VP games and defaults the rest to POINTS', () => {
  assert.strictEqual(R.scoreUnit('catan'), 'VP');
  assert.strictEqual(R.scoreUnit('wingspan'), 'VP');
  assert.strictEqual(R.scoreUnit('viticulture'), 'VP');
  assert.strictEqual(R.scoreUnit('flip7'), 'POINTS');
  assert.strictEqual(R.scoreUnit('hearts'), 'POINTS');
  assert.strictEqual(R.scoreUnit('other'), 'POINTS');
});

console.log(fail ? fail + ' FAILED, ' + pass + ' passed' : 'ALL PASSED (' + pass + ')');
process.exit(fail ? 1 : 0);
