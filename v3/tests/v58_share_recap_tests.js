/* Shareable Game Recap Card: data normalization, standings, ties, co-op,
   Catan dice summary, plain-text recap, and filename sanitization.
   Run: node v3/tests/v58_share_recap_tests.js */
'use strict';
const assert = require('assert');
const R = require('../share_recap.js');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('PASS', name); }
  catch (e) { fail++; console.log('FAIL', name, '-', e && e.message); }
}

function catanGame(over) {
  return Object.assign({
    id: 'g-catan-1',
    type: 'catan',
    gameName: 'Catan',
    version: 'Base (to 10 VP)',
    endTime: '2026-12-21T22:15:00.000Z',
    duration_seconds: 48 * 60,
    winner: 'Audrey',
    players: [
      { name: 'Audrey', score: 10 },
      { name: 'Kit', score: 8 },
      { name: 'Rand', score: 7 },
      { name: 'Maya', score: 5 }
    ],
    meta: {
      note: 'Longest Road swung twice on the last two rolls.',
      diceStats: {
        totalRolls: 38,
        counts: { 2: 1, 3: 2, 4: 3, 5: 4, 6: 6, 7: 5, 8: 7, 9: 4, 10: 3, 11: 2, 12: 1 },
        mostRolled: [8]
      }
    }
  }, over || {});
}

t('normalizeRecap reads game name, date, duration, note, and players', () => {
  const rec = R.normalizeRecap(catanGame());
  assert.strictEqual(rec.gameName, 'Catan');
  assert.strictEqual(rec.gameKey, 'catan');
  assert.ok(rec.dateLabel);
  assert.strictEqual(rec.durationLabel, '48m');
  assert.ok(rec.note.indexOf('Longest Road') === 0);
  assert.strictEqual(rec.players.length, 4);
  assert.strictEqual(rec.coop, null);
});

t('normalizeRecap accepts durationMs when duration_seconds is missing', () => {
  const rec = R.normalizeRecap(catanGame({ duration_seconds: undefined, durationMs: 48 * 60 * 1000, meta: {} }));
  assert.strictEqual(rec.durationLabel, '48m');
});

t('rankedStandings orders high-score games first to last', () => {
  const rows = R.rankedStandings(catanGame());
  assert.deepStrictEqual(rows.map((r) => r.name), ['Audrey', 'Kit', 'Rand', 'Maya']);
  assert.deepStrictEqual(rows.map((r) => r.place), [1, 2, 3, 4]);
  assert.strictEqual(rows[0].isWinner, true);
  assert.strictEqual(rows[1].isWinner, false);
});

t('rankedStandings puts the lowest score first when lowWins is set', () => {
  const rows = R.rankedStandings({
    type: 'hearts',
    gameName: 'Hearts',
    lowWins: true,
    players: [
      { name: 'Audrey', score: 42 },
      { name: 'Kit', score: 18 },
      { name: 'Rand', score: 31 }
    ]
  });
  assert.deepStrictEqual(rows.map((r) => r.name), ['Kit', 'Rand', 'Audrey']);
  assert.strictEqual(rows[0].place, 1);
  assert.strictEqual(rows[0].isWinner, true);
});

t('tied top scores share first place and both count as winners', () => {
  const rec = R.normalizeRecap({
    type: 'catan',
    gameName: 'Catan',
    players: [
      { name: 'Audrey', score: 10 },
      { name: 'Kit', score: 10 },
      { name: 'Rand', score: 7 }
    ]
  });
  assert.strictEqual(rec.tied, true);
  assert.deepStrictEqual(rec.winnerNames, ['Audrey', 'Kit']);
  assert.strictEqual(rec.standings[0].place, 1);
  assert.strictEqual(rec.standings[1].place, 1);
  assert.strictEqual(rec.standings[2].place, 3);
  assert.ok(/tied/i.test(rec.winnerLabel));
});

t('cooperative Aeon\'s End win reads as a team Victory, not a ranking', () => {
  const rec = R.normalizeRecap({
    type: 'aeonsend',
    gameName: "Aeon's End",
    players: [{ name: 'Audrey', score: 0 }, { name: 'Kit', score: 0 }],
    meta: {
      result: 'players',
      aeonsend: {
        nemesis: { name: 'Rageborne' },
        mages: [{ player: 'Audrey', name: 'Adelheim' }, { player: 'Kit', name: 'Brama' }]
      }
    }
  });
  assert.ok(rec.coop);
  assert.strictEqual(rec.coop.win, true);
  assert.strictEqual(rec.winnerLabel, 'Victory');
  assert.ok(/mages defeated Rageborne/i.test(rec.winnerNames.join(' ') + ' ' + rec.winnerDetail));
  assert.ok(rec.standings.length >= 2);
});

t('cooperative Aeon\'s End loss reads as Defeat', () => {
  const rec = R.normalizeRecap({
    type: 'aeonsend',
    gameName: "Aeon's End",
    players: [{ name: 'Audrey', score: 0 }],
    meta: {
      result: 'nemesis',
      aeonsend: { nemesis: { name: 'Rageborne' }, mages: [{ player: 'Audrey', name: 'Adelheim' }] }
    }
  });
  assert.strictEqual(rec.coop.win, false);
  assert.strictEqual(rec.winnerLabel, 'Defeat');
});

t('diceSummary reports total rolls, most rolled, and 6/8 highlight flags', () => {
  const sum = R.diceSummary(catanGame().meta.diceStats);
  assert.ok(sum);
  assert.strictEqual(sum.totalRolls, 38);
  assert.deepStrictEqual(sum.mostRolled, [8]);
  assert.strictEqual(sum.counts[8], 7);
  assert.strictEqual(sum.bars.length, 11);
  assert.strictEqual(sum.bars[0].pip, 2);
  assert.strictEqual(sum.bars[10].pip, 12);
  assert.strictEqual(sum.bars.find((b) => b.pip === 6).hot, true);
  assert.strictEqual(sum.bars.find((b) => b.pip === 8).hot, true);
  assert.strictEqual(sum.bars.find((b) => b.pip === 7).hot, false);
});

t('diceSummary returns null when rolls are missing', () => {
  assert.strictEqual(R.diceSummary(null), null);
  assert.strictEqual(R.diceSummary({ totalRolls: 0, counts: {} }), null);
});

t('normalizeRecap attaches dice summary only when meta.diceStats exists', () => {
  assert.ok(R.normalizeRecap(catanGame()).dice);
  assert.strictEqual(R.normalizeRecap(catanGame({ meta: { note: 'No dice tonight.' } })).dice, null);
});

t('formatSummary writes a plain-text recap with standings and tallyit.fun', () => {
  const text = R.formatSummary(R.normalizeRecap(catanGame()));
  assert.ok(text.indexOf('Catan') >= 0);
  assert.ok(text.indexOf('Audrey') >= 0);
  assert.ok(/1\.\s+Audrey/.test(text) || /1st/.test(text));
  assert.ok(text.indexOf('Kit') >= 0);
  assert.ok(text.indexOf('tallyit.fun') >= 0);
  assert.ok(!/[\u{1F300}-\u{1FAFF}]/u.test(text));
});

t('formatSummary names both winners on a tie', () => {
  const text = R.formatSummary(R.normalizeRecap({
    type: 'flip7',
    gameName: 'Flip 7',
    players: [{ name: 'Audrey', score: 120 }, { name: 'Kit', score: 120 }]
  }));
  assert.ok(text.indexOf('Audrey') >= 0 && text.indexOf('Kit') >= 0);
  assert.ok(/tie/i.test(text));
});

t('sanitizeFilename builds tallyit-<game>-<date>.png and strips unsafe characters', () => {
  assert.strictEqual(R.sanitizeFilename('Catan', '2026-12-21'), 'tallyit-catan-2026-12-21.png');
  assert.strictEqual(R.sanitizeFilename("Aeon's End", '2026-12-21'), 'tallyit-aeons-end-2026-12-21.png');
  assert.strictEqual(R.sanitizeFilename('Ticket to Ride!', 'Dec 21, 2026'), 'tallyit-ticket-to-ride-2026-12-21.png');
  const fromRec = R.filenameFor(R.normalizeRecap(catanGame()));
  assert.ok(/^tallyit-catan-\d{4}-\d{2}-\d{2}\.png$/.test(fromRec));
});

t('noteSnippet keeps a short note and trims a long one to two lines of copy', () => {
  assert.strictEqual(R.noteSnippet('Short table note.'), 'Short table note.');
  const long = 'A'.repeat(220);
  const snip = R.noteSnippet(long);
  assert.ok(snip.length < long.length);
  assert.ok(snip.length <= 160);
});

t('rankedStandings keeps eight players without dropping a row', () => {
  const players = [];
  for (let i = 0; i < 8; i++) players.push({ name: 'P' + (i + 1), score: 20 - i });
  const rows = R.rankedStandings({ type: 'catan', players: players });
  assert.strictEqual(rows.length, 8);
  assert.strictEqual(rows[7].place, 8);
});

t('variation pill is omitted for a plain Standard label', () => {
  const rec = R.normalizeRecap(catanGame({ version: 'Standard', v22VariationName: 'Standard' }));
  assert.strictEqual(rec.variation, '');
  const rec2 = R.normalizeRecap(catanGame({ v22VariationName: 'Cities & Knights' }));
  assert.strictEqual(rec2.variation, 'Cities & Knights');
});

console.log(fail ? fail + ' FAILED, ' + pass + ' passed' : 'ALL PASSED (' + pass + ')');
process.exit(fail ? 1 : 0);
