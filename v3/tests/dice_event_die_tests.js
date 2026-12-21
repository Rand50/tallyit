/* Catan Cities & Knights Event Die: auto-enable, toggle persistence, 6-face
   mapping, roll logging / undo, and Event Die stats.
   Run: node v3/tests/dice_event_die_tests.js */
'use strict';
const assert = require('assert');
const D = require('../dice_logic.js');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('PASS', name); }
  catch (e) { fail++; console.log('FAIL', name, '-', e.message); }
}

function catan(over) {
  return Object.assign({ type: 'catan', version: 'Base (to 10 VP)', diceRolls: [] }, over || {});
}

function seqRng(values) {
  let i = 0;
  return () => {
    const v = values[i % values.length];
    i++;
    return v;
  };
}

t('C&K auto-enable: cities_knights variation turns Event Die on by default', () => {
  assert.strictEqual(D.isEventDieEnabled(catan({ v22VariationKey: 'cities_knights' })), true);
  assert.strictEqual(D.isEventDieEnabled(catan({ version: 'Cities & Knights (to 13 VP)' })), true);
  assert.strictEqual(D.defaultEventDieEnabled(catan({ variationKey: 'cities_knights' })), true);
});

t('C&K auto-off: base, seafarers, and five_six_player stay off by default', () => {
  assert.strictEqual(D.isEventDieEnabled(catan({ v22VariationKey: 'base' })), false);
  assert.strictEqual(D.isEventDieEnabled(catan({ version: 'Base (to 10 VP)' })), false);
  assert.strictEqual(D.isEventDieEnabled(catan({ v22VariationKey: 'seafarers', version: 'Seafarers (to 12 VP)' })), false);
  assert.strictEqual(D.isEventDieEnabled(catan({ v22VariationKey: 'five_six_player', version: '5-6 Player (to 10 VP)' })), false);
  assert.strictEqual(D.isEventDieEnabled({ type: 'other', diceRolls: [] }), false);
});

t('toggle persistence: explicit eventDieEnabled overrides the variation default', () => {
  const g = catan({ v22VariationKey: 'cities_knights' });
  assert.strictEqual(D.setEventDieEnabled(g, false), false);
  assert.strictEqual(g.eventDieEnabled, false);
  assert.strictEqual(D.isEventDieEnabled(g), false);
  assert.strictEqual(D.setEventDieEnabled(g, true), true);
  assert.strictEqual(D.isEventDieEnabled(g), true);

  const sea = catan({ v22VariationKey: 'seafarers', version: 'Seafarers (to 12 VP)' });
  D.setEventDieEnabled(sea, true);
  assert.strictEqual(D.isEventDieEnabled(sea), true);
});

t('6-face Event Die: faces 1-3 barbarian, 4 trade, 5 politics, 6 science', () => {
  assert.deepStrictEqual(D.EVENT_DIE_FACES, ['barbarian', 'barbarian', 'barbarian', 'trade', 'politics', 'science']);
  assert.strictEqual(D.eventDieFromFace(1), 'barbarian');
  assert.strictEqual(D.eventDieFromFace(2), 'barbarian');
  assert.strictEqual(D.eventDieFromFace(3), 'barbarian');
  assert.strictEqual(D.eventDieFromFace(4), 'trade');
  assert.strictEqual(D.eventDieFromFace(5), 'politics');
  assert.strictEqual(D.eventDieFromFace(6), 'science');
  const counts = { barbarian: 0, trade: 0, politics: 0, science: 0 };
  for (let face = 1; face <= 6; face++) counts[D.eventDieFromFace(face)]++;
  assert.deepStrictEqual(counts, { barbarian: 3, trade: 1, politics: 1, science: 1 });
});

t('roll logging: C&K digital roll stores [white, red], redDie, eventDie, eventFace', () => {
  const g = catan({ v22VariationKey: 'cities_knights' });
  // rng 0 -> face 1; 0.5 -> face 4. Sequence: white=1, red=4, event face=4 (trade)
  const entry = D.rollDice(g, { rng: seqRng([0, 0.5, 0.5]) });
  assert.ok(entry);
  assert.deepStrictEqual(entry.dice, [1, 4]);
  assert.strictEqual(entry.whiteDie, 1);
  assert.strictEqual(entry.redDie, 4);
  assert.strictEqual(entry.sum, 5);
  assert.strictEqual(entry.eventFace, 4);
  assert.strictEqual(entry.eventDie, 'trade');
  assert.strictEqual(entry.source, 'digital');
  assert.strictEqual(g.diceRolls.length, 1);
});

t('roll logging: base Catan digital roll does not attach Event Die fields', () => {
  const g = catan({ v22VariationKey: 'base' });
  const entry = D.rollDice(g, { rng: seqRng([0.2, 0.8]) });
  assert.deepStrictEqual(entry.dice.length, 2);
  assert.strictEqual(entry.eventDie, undefined);
  assert.strictEqual(entry.redDie, undefined);
});

t('roll logging: manual sum can attach an optional event face', () => {
  const g = catan({ v22VariationKey: 'seafarers' });
  D.setEventDieEnabled(g, true);
  const plain = D.logManualRoll(g, 8);
  assert.strictEqual(plain.sum, 8);
  assert.strictEqual(plain.eventDie, undefined);
  const withEvent = D.logManualRoll(g, 9, { eventDie: 'science' });
  assert.strictEqual(withEvent.sum, 9);
  assert.strictEqual(withEvent.eventDie, 'science');
  assert.strictEqual(withEvent.eventFace, 6);
  const withDice = D.logManualRoll(g, [2, 5], { eventDie: 'barbarian' });
  assert.deepStrictEqual(withDice.dice, [2, 5]);
  assert.strictEqual(withDice.redDie, 5);
  assert.strictEqual(withDice.eventDie, 'barbarian');
});

t('undo: popping a C&K roll removes eventDie with the entry', () => {
  const g = catan({ version: 'Cities & Knights (to 13 VP)' });
  D.rollDice(g, { rng: seqRng([0, 0, 0]) }); // barbarian
  D.rollDice(g, { rng: seqRng([0.9, 0.9, 0.9]) }); // science-ish
  assert.strictEqual(g.diceRolls.length, 2);
  const undone = D.undoLastRoll(g);
  assert.ok(undone.eventDie);
  assert.strictEqual(g.diceRolls.length, 1);
  assert.ok(g.diceRolls[0].eventDie);
});

t('Event Die stats summary counts barbarian / trade / politics / science', () => {
  const g = catan({ v22VariationKey: 'cities_knights' });
  D.logManualRoll(g, 6, { eventDie: 'barbarian' });
  D.logManualRoll(g, 8, { eventDie: 'barbarian' });
  D.logManualRoll(g, 5, { eventDie: 'trade' });
  D.logManualRoll(g, 9, { eventDie: 'politics' });
  D.logManualRoll(g, 10, { eventDie: 'science' });
  D.logManualRoll(g, 7); // no event face
  const dist = D.getDistribution(g);
  assert.strictEqual(dist.eventDie.total, 5);
  assert.deepStrictEqual(dist.eventDie.counts, { barbarian: 2, trade: 1, politics: 1, science: 1 });
  const summary = D.buildDiceSummary(g);
  assert.ok(summary.eventDie);
  assert.strictEqual(summary.eventDie.total, 5);
  assert.deepStrictEqual(summary.eventDie.counts, { barbarian: 2, trade: 1, politics: 1, science: 1 });
});

t('Event Die stats omitted when no event faces were logged', () => {
  const g = catan({ v22VariationKey: 'base' });
  D.logManualRoll(g, 8);
  const dist = D.getDistribution(g);
  assert.ok(!dist.eventDie || dist.eventDie.total === 0);
  const summary = D.buildDiceSummary(g);
  assert.ok(!summary.eventDie);
});

if (fail) {
  console.log('\n' + fail + ' failed, ' + pass + ' passed');
  process.exit(1);
}
console.log('\n' + pass + ' passed');
