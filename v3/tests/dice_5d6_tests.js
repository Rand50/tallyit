/* DiceLogic 5d6 (Yahtzee): config, virtual rolls, physical face logs, face
   distribution, and compact diceStats. 2d6 Catan/Backgammon stay unchanged.
   Run: node v3/tests/dice_5d6_tests.js */
'use strict';
const assert = require('assert');
const D = require('../dice_logic.js');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('PASS', name); }
  catch (e) { fail++; console.log('FAIL', name, '-', e.message); }
}

function seqRng(values) {
  let i = 0;
  return () => {
    const v = values[i % values.length];
    i++;
    return v;
  };
}

function yahtzee(over) {
  return Object.assign({
    type: 'yahtzee',
    diceConfig: { count: 5, sides: 6, label: '5d6' },
    diceRolls: []
  }, over || {});
}

t('5d6 config: Yahtzee diceConfig normalizes to count 5, sides 6, sums 5-30, no robber', () => {
  const cfg = D.getDiceConfig(yahtzee());
  assert.ok(cfg);
  assert.strictEqual(cfg.count, 5);
  assert.strictEqual(cfg.sides, 6);
  assert.strictEqual(cfg.minSum, 5);
  assert.strictEqual(cfg.maxSum, 30);
  assert.strictEqual(cfg.robberSum, null);
  assert.strictEqual(cfg.label, '5d6');
});

t('5d6 config: Catan catalog stays 2d6 with robber 7', () => {
  const cfg = D.getDiceConfig({ type: 'catan' }, { catan: { dice: { count: 2, sides: 6, robberSum: 7 } } });
  assert.strictEqual(cfg.count, 2);
  assert.strictEqual(cfg.sides, 6);
  assert.strictEqual(cfg.robberSum, 7);
  assert.strictEqual(cfg.label, '2d6');
});

t('5d6 virtual roll: five faces in 1-6, sum matches, source digital', () => {
  const g = yahtzee();
  const entry = D.rollDice(g, { rng: seqRng([0, 0.2, 0.4, 0.6, 0.99]) });
  assert.ok(entry);
  assert.strictEqual(entry.dice.length, 5);
  entry.dice.forEach((n) => assert.ok(n >= 1 && n <= 6));
  assert.strictEqual(entry.sum, entry.dice.reduce((a, b) => a + b, 0));
  assert.strictEqual(entry.source, 'digital');
  assert.strictEqual(g.diceRolls.length, 1);
});

t('5d6 physical log: five faces accepted; wrong length or face rejected', () => {
  const g = yahtzee();
  const ok = D.logManualRoll(g, [1, 2, 3, 4, 5]);
  assert.ok(ok);
  assert.deepStrictEqual(ok.dice, [1, 2, 3, 4, 5]);
  assert.strictEqual(ok.sum, 15);
  assert.strictEqual(ok.source, 'manual');
  assert.strictEqual(D.logManualRoll(g, [1, 2, 3, 4]), null);
  assert.strictEqual(D.logManualRoll(g, [1, 2, 3, 4, 7]), null);
  assert.strictEqual(D.logManualRoll(g, 15).sum, 15);
  assert.strictEqual(D.logManualRoll(g, 4), null);
  assert.strictEqual(D.logManualRoll(g, 31), null);
});

t('5d6 distribution: sum rows 5-30 and per-face 1-6 counts from explicit dice', () => {
  const g = yahtzee();
  D.logManualRoll(g, [6, 6, 6, 6, 6]);
  D.logManualRoll(g, [1, 2, 3, 4, 5]);
  D.rollDice(g, { rng: seqRng([0.99, 0.99, 0.99, 0.99, 0.99]) });
  const dist = D.getDistribution(g);
  assert.strictEqual(dist.totalRolls, 3);
  assert.strictEqual(dist.rows.length, 26);
  assert.strictEqual(dist.rows[0].sum, 5);
  assert.strictEqual(dist.rows[25].sum, 30);
  assert.strictEqual(dist.counts[30], 2);
  assert.strictEqual(dist.counts[15], 1);
  assert.ok(dist.faceCounts);
  assert.strictEqual(dist.faceCounts[6], 10);
  assert.strictEqual(dist.faceCounts[1], 1);
  assert.strictEqual(dist.faceCounts[2], 1);
  assert.strictEqual(dist.faceTotal, 15);
});

t('5d6 summary: buildDiceSummary stores 5d6 config, counts, and faceCounts', () => {
  const g = yahtzee();
  D.logManualRoll(g, [2, 2, 2, 2, 2]);
  D.logManualRoll(g, [3, 3, 3, 3, 3]);
  const sum = D.buildDiceSummary(g);
  assert.ok(sum);
  assert.strictEqual(sum.config.label, '5d6');
  assert.strictEqual(sum.config.count, 5);
  assert.strictEqual(sum.totalRolls, 2);
  assert.strictEqual(sum.manualCount, 2);
  assert.strictEqual(sum.counts[10], 1);
  assert.strictEqual(sum.counts[15], 1);
  assert.ok(sum.faceCounts);
  assert.strictEqual(sum.faceCounts[2], 5);
  assert.strictEqual(sum.faceCounts[3], 5);
  assert.strictEqual(sum.faceTotal, 10);
});

t('2d6 physical sum log still works without a dice array', () => {
  const g = { type: 'catan', diceRolls: [] };
  const catalog = { catan: { dice: { count: 2, sides: 6, robberSum: 7 } } };
  const entry = D.logManualRoll(g, 8, { gamesCatalog: catalog });
  assert.ok(entry);
  assert.strictEqual(entry.sum, 8);
  assert.strictEqual(entry.dice, null);
  const dist = D.getDistribution(g, { gamesCatalog: catalog });
  assert.strictEqual(dist.rows.length, 11);
  assert.strictEqual(dist.counts[8], 1);
});

t('enrichDiceStats keeps 5d6 counts and faceCounts instead of clipping to 2-12', () => {
  const L = require('../v53_catan_logged.js');
  const g = yahtzee();
  D.logManualRoll(g, [6, 6, 6, 6, 6]);
  D.logManualRoll(g, [1, 2, 3, 4, 5]);
  const enriched = L.enrichDiceStats(D.buildDiceSummary(g));
  assert.ok(enriched);
  assert.strictEqual(enriched.counts[30], 1);
  assert.strictEqual(enriched.counts[15], 1);
  assert.strictEqual(enriched.counts[2], undefined);
  assert.ok(enriched.faceCounts);
  assert.strictEqual(enriched.faceCounts[6], 5);
  assert.ok(enriched.mostRolled.indexOf(15) >= 0 || enriched.mostRolled.indexOf(30) >= 0);
});

t('2d6 summary omits empty faceCounts when rolls have no dice arrays', () => {
  const g = { type: 'backgammon', diceConfig: { count: 2, sides: 6, label: '2d6' }, diceRolls: [] };
  D.logManualRoll(g, 7);
  const sum = D.buildDiceSummary(g);
  assert.ok(sum);
  assert.strictEqual(sum.config.label, '2d6');
  assert.ok(!sum.faceCounts || sum.faceTotal === 0);
});

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
