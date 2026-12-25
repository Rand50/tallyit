// Option A Extras menu helpers: timer badge, dice bounds, counter state, per-game registry.
// Run: node v3/tests/extras_menu_tests.js
'use strict';
const assert = require('assert');
const X = require('../extras_menu.js');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('PASS', name); }
  catch (e) { fail++; console.log('FAIL', name, '-', e && e.message); }
}

t('timer badge pads MM:SS and hides when stopped or zero', () => {
  assert.strictEqual(X.formatBadge(0), '00:00');
  assert.strictEqual(X.formatBadge(14 * 1000), '00:14');
  assert.strictEqual(X.formatBadge((2 * 60 + 14) * 1000), '02:14');
  assert.strictEqual(X.formatBadge((12 * 60 + 5) * 1000), '12:05');
  assert.strictEqual(X.formatBadge((1 * 3600 + 5 * 60 + 22) * 1000), '1:05:22');
  assert.strictEqual(X.badgeVisible({ running: true, elapsedMs: 134000 }), true);
  assert.strictEqual(X.badgeVisible({ running: false, elapsedMs: 134000 }), false);
  assert.strictEqual(X.badgeVisible({ running: true, elapsedMs: 0 }), false);
  assert.strictEqual(X.badgeVisible({ running: false, elapsedMs: 0 }), false);
});

t('dice roller stays inside 1..sides for d6, d10, d20, and 2d6', () => {
  const seq = [0, 0.999, 0.5, 0.17, 0.83];
  let i = 0;
  const rng = () => seq[i++ % seq.length];
  for (let n = 0; n < 40; n++) {
    const d6 = X.rollDie(6, rng);
    const d10 = X.rollDie(10, rng);
    const d20 = X.rollDie(20, rng);
    assert.ok(d6 >= 1 && d6 <= 6, 'd6 ' + d6);
    assert.ok(d10 >= 1 && d10 <= 10, 'd10 ' + d10);
    assert.ok(d20 >= 1 && d20 <= 20, 'd20 ' + d20);
  }
  i = 0;
  const two = X.rollDice(2, 6, rng);
  assert.strictEqual(two.dice.length, 2);
  assert.ok(two.dice.every((v) => v >= 1 && v <= 6));
  assert.strictEqual(two.sum, two.dice[0] + two.dice[1]);
  assert.strictEqual(X.rollDie(6, () => 0), 1);
  assert.strictEqual(X.rollDie(6, () => 0.999999), 6);
  assert.strictEqual(X.rollDie(20, () => 0), 1);
  assert.strictEqual(X.rollDie(20, () => 0.999999), 20);
});

t('counter increments, decrements, never goes below zero, and resets', () => {
  let c = X.emptyCounter();
  assert.strictEqual(c.value, 0);
  c = X.bumpCounter(c, 1);
  c = X.bumpCounter(c, 1);
  assert.strictEqual(c.value, 2);
  c = X.bumpCounter(c, -1);
  assert.strictEqual(c.value, 1);
  c = X.bumpCounter(c, -5);
  assert.strictEqual(c.value, 0);
  c = X.bumpCounter(c, 4);
  c = X.resetCounter();
  assert.strictEqual(c.value, 0);
});

t('counter persists per session and survives a menu close/reopen', () => {
  X.setStorage(X.memoryStorage());
  X.putCounter('sess-a', X.bumpCounter(X.emptyCounter(), 3));
  X.putCounter('sess-b', X.bumpCounter(X.emptyCounter(), 1));
  assert.strictEqual(X.getCounter('sess-a').value, 3);
  assert.strictEqual(X.getCounter('sess-b').value, 1);
  assert.strictEqual(X.getCounter('sess-a').value, 3);
  X.clearCounter('sess-a');
  assert.strictEqual(X.getCounter('sess-a').value, 0);
  assert.strictEqual(X.getCounter('sess-b').value, 1);
});

t('per-game extras registry exposes Scan Castle only for Between Two Castles', () => {
  const btc = X.getGameExtras('betweentwocastles');
  assert.ok(Array.isArray(btc) && btc.length >= 1);
  assert.strictEqual(btc[0].id, 'scan-castle');
  assert.match(btc[0].label, /Scan Castle/);
  assert.match(String(btc[0].hint || ''), /Photo/);
  const none = ['flip7', 'wingspan', 'terraformingmars', 'aeonsend', 'other', ''];
  none.forEach((id) => {
    const tools = X.getGameExtras(id);
    assert.ok(Array.isArray(tools), id);
    assert.strictEqual(tools.length, 0, id + ' should have no optional game tools');
  });
  assert.strictEqual(X.gameDisplayName('betweentwocastles'), 'Between Two Castles');
  assert.strictEqual(X.gameDisplayName('wingspan'), 'Wingspan');
});

const ALL_GAMES = [
  'flip7', '7wonders', 'carcassonne', 'catan', 'ohhell', 'hearts', 'nertz', 'rummikub', 'qwirkle', 'spoons',
  'aeonsend', 'backgammon', 'tickettoride', 'terraformingmars', 'euchre', 'wingspan', 'harmonies', 'cascadia',
  'azul', 'yahtzee', 'liarsdice', 'betweentwocities', 'betweentwocastles', 'wyrmspan', 'viticulture', 'libertalia', 'other'
];

const EXPECTED = {
  catan: { dice: ['d6', '2d6'], diceDefault: '2d6', counter: true, counterLabel: 'Roll Counter', tools: ['catan-board'] },
  backgammon: { dice: ['d6', '2d6'], diceDefault: '2d6', counter: true, counterLabel: 'Roll Counter', tools: [] },
  yahtzee: { dice: ['d6', '5d6'], diceDefault: '5d6', counter: true, counterLabel: 'Roll Counter', tools: [] },
  liarsdice: { dice: ['d6', '5d6'], diceDefault: '5d6', counter: true, counterLabel: 'Roll Counter', tools: [] },
  other: { dice: ['d6', 'd10', 'd20', '2d6'], diceDefault: 'd6', counter: true, counterLabel: 'Roll Counter', tools: [] },
  betweentwocastles: { dice: [], diceDefault: null, counter: false, counterLabel: null, tools: ['scan-castle'] }
};

t('all 28 games expose Timer and only the extras that apply to that game', () => {
  assert.deepStrictEqual(X.listGameIds().slice().sort(), ALL_GAMES.slice().sort());
  assert.strictEqual(ALL_GAMES.length, X.listGameIds().length);
  ALL_GAMES.forEach((id) => {
    const cfg = X.getExtrasConfig(id);
    const want = EXPECTED[id] || { dice: [], diceDefault: null, counter: false, counterLabel: null, tools: [] };
    assert.strictEqual(cfg.timer, true, id + ' timer');
    assert.deepStrictEqual((cfg.dice && cfg.dice.options || []).map((o) => o.label), want.dice, id + ' dice');
    assert.strictEqual(cfg.dice ? cfg.dice.defaultLabel : null, want.diceDefault, id + ' dice default');
    assert.strictEqual(!!cfg.counter, want.counter, id + ' counter');
    assert.strictEqual(cfg.counterLabel || null, want.counterLabel, id + ' counter label');
    assert.deepStrictEqual((cfg.tools || []).map((t) => t.id), want.tools, id + ' tools');
    if (!want.dice.length) {
      assert.strictEqual(cfg.dice, null, id + ' must not get Dice Roller');
      assert.strictEqual(cfg.counter, false, id + ' must not get Roll Counter');
    } else {
      assert.strictEqual(cfg.counter, true, id + ' dice games get Roll Counter');
    }
  });
  ['betweentwocities', 'betweentwocastles', 'wingspan', 'wyrmspan', 'flip7', 'tickettoride', 'carcassonne', '7wonders', 'azul', 'cascadia', 'harmonies', 'euchre', 'terraformingmars', 'viticulture', 'libertalia', 'aeonsend'].forEach((id) => {
    assert.strictEqual(X.getExtrasConfig(id).dice, null, id + ' is not a dice game');
    assert.strictEqual(X.getExtrasConfig(id).counter, false, id + ' should not get Counter');
  });
  ['catan', 'backgammon', 'yahtzee', 'liarsdice', 'other'].forEach((id) => {
    const cfg = X.getExtrasConfig(id);
    assert.ok(cfg.dice, id + ' has Dice Roller');
    assert.strictEqual(cfg.counter, true, id + ' has Roll Counter');
    assert.strictEqual(cfg.counterLabel, 'Roll Counter');
  });
});

t('rolling a die increments the persisted roll counter', () => {
  X.setStorage(X.memoryStorage());
  const sid = 'catan-roll';
  assert.strictEqual(X.getCounter(sid).value, 0);
  X.putCounter(sid, X.bumpCounter(X.getCounter(sid), 1));
  assert.strictEqual(X.getCounter(sid).value, 1);
  X.putCounter(sid, X.bumpCounter(X.getCounter(sid), 1));
  assert.strictEqual(X.getCounter(sid).value, 2);
});

t('Extras menu dice active state beats game header button CSS', () => {
  const fs = require('fs');
  const path = require('path');
  const css = fs.readFileSync(path.join(__dirname, '..', 'extras_menu.css'), 'utf8');
  assert.match(css, /body \.app-header \.tt-extras-menu \.tt-ex-die\.is-on \{[\s\S]*background:\s*#1e3a8a/);
  const yahtzee = fs.readFileSync(path.join(__dirname, '..', 'yahtzee.css'), 'utf8');
  assert.match(yahtzee, /body\.theme-yahtzee \.app-header button/);
  assert.strictEqual(X.getExtrasConfig('yahtzee').dice.defaultLabel, '5d6');
});

t('5d6 rolls five values in 1..6 and reports the sum', () => {
  const roll = X.rollDice(5, 6, () => 0.5);
  assert.strictEqual(roll.dice.length, 5);
  assert.ok(roll.dice.every((v) => v >= 1 && v <= 6));
  assert.strictEqual(roll.sum, roll.dice.reduce((a, b) => a + b, 0));
});

console.log(fail ? fail + ' FAILED' : 'ALL PASSED', '(' + pass + ' passed)');
process.exit(fail ? 1 : 0);
