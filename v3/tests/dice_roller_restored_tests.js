/* Restored Dice & Rolls tracker: header Dice button, 5 dice games, previous-rolls
   navigation, persistence to game.diceRolls, Extras cleanup.
   Run: node v3/tests/dice_roller_restored_tests.js */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const D = require('../dice_logic.js');
const X = require('../extras_menu.js');

const ROOT = path.join(__dirname, '..', '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('PASS', name); }
  catch (e) { fail++; console.log('FAIL', name, '-', e && e.message); }
}

const DICE_GAMES = ['catan', 'backgammon', 'yahtzee', 'liarsdice', 'other'];
const NON_DICE = [
  'flip7', '7wonders', 'carcassonne', 'ohhell', 'hearts', 'nertz', 'rummikub', 'qwirkle', 'spoons',
  'aeonsend', 'tickettoride', 'terraformingmars', 'euchre', 'wingspan', 'harmonies', 'cascadia',
  'azul', 'betweentwocities', 'betweentwocastles', 'wyrmspan', 'viticulture', 'libertalia'
];

function seqRng(values) {
  let i = 0;
  return () => values[i++ % values.length];
}

t('DiceLogic marks only the five dice games and defaults each to the right NdS', () => {
  DICE_GAMES.forEach((id) => assert.strictEqual(D.isDiceGame(id), true, id));
  NON_DICE.forEach((id) => assert.strictEqual(D.isDiceGame(id), false, id));
  assert.strictEqual(NON_DICE.length, 22);

  const catan = D.getDiceConfig({ type: 'catan' }, { catan: { dice: { count: 2, sides: 6, robberSum: 7 } } });
  assert.strictEqual(catan.count, 2);
  assert.strictEqual(catan.sides, 6);
  assert.strictEqual(catan.robberSum, 7);

  const bg = D.getDiceConfig({ type: 'backgammon' });
  assert.ok(bg);
  assert.strictEqual(bg.count, 2);
  assert.strictEqual(bg.sides, 6);
  assert.strictEqual(bg.label, '2d6');

  const yz = D.getDiceConfig({ type: 'yahtzee' });
  assert.ok(yz);
  assert.strictEqual(yz.count, 5);
  assert.strictEqual(yz.sides, 6);
  assert.strictEqual(yz.label, '5d6');

  const ld = D.getDiceConfig({ type: 'liarsdice' });
  assert.ok(ld);
  assert.strictEqual(ld.count, 5);
  assert.strictEqual(ld.sides, 6);

  const custom = D.getDiceConfig({ type: 'other' });
  assert.ok(custom);
  assert.strictEqual(custom.count, 1);
  assert.strictEqual(custom.sides, 6);
  assert.strictEqual(custom.label, 'd6');

  NON_DICE.forEach((id) => assert.strictEqual(D.getDiceConfig({ type: id }), null, id));
});

t('Liar\'s Dice count follows 3-6 starting dice and Custom follows the chosen die type', () => {
  const six = D.getDiceConfig({ type: 'liarsdice', version: '6 Dice', ld: { startingDice: 6 } });
  assert.strictEqual(six.count, 6);
  assert.strictEqual(six.label, '6d6');
  const three = D.getDiceConfig({ type: 'liarsdice', diceConfig: { count: 3, sides: 6, label: '3d6' } });
  assert.strictEqual(three.count, 3);

  ['d6', '2d6', 'd10', 'd20'].forEach((label) => {
    const cfg = D.customDiceConfig(label);
    assert.ok(cfg, label);
    assert.strictEqual(cfg.label, label);
  });
  assert.strictEqual(D.customDiceConfig('d10').sides, 10);
  assert.strictEqual(D.customDiceConfig('d20').sides, 20);
  assert.strictEqual(D.customDiceConfig('2d6').count, 2);
});

t('every virtual and physical roll persists on game.diceRolls and feeds previous-rolls listing', () => {
  const g = { type: 'catan', diceRolls: [] };
  const catalog = { catan: { dice: { count: 2, sides: 6, robberSum: 7 } } };
  const digital = D.rollDice(g, { gamesCatalog: catalog, rng: seqRng([0.1, 0.8]) });
  const physical = D.logManualRoll(g, 7, { gamesCatalog: catalog });
  assert.ok(digital && physical);
  assert.strictEqual(g.diceRolls.length, 2);
  assert.strictEqual(g.diceRolls[0].source, 'digital');
  assert.strictEqual(g.diceRolls[1].source, 'manual');
  assert.strictEqual(g.diceRolls[1].sum, 7);

  const prev = D.listPreviousRolls(g);
  assert.strictEqual(prev.length, 2);
  assert.strictEqual(prev[0].n, 2);
  assert.strictEqual(prev[0].sum, 7);
  assert.strictEqual(prev[1].n, 1);
  assert.ok(Array.isArray(prev[1].dice));
  assert.strictEqual(prev[0].isSeven, true);

  D.undoLastRoll(g);
  assert.strictEqual(g.diceRolls.length, 1);
  D.clearRolls(g);
  assert.strictEqual(g.diceRolls.length, 0);
  assert.deepStrictEqual(D.listPreviousRolls(g), []);
});

t('Yahtzee, Liar\'s Dice, Backgammon, and Custom rolls also land on game.diceRolls', () => {
  const yz = { type: 'yahtzee', diceConfig: { count: 5, sides: 6, label: '5d6' }, diceRolls: [] };
  D.rollDice(yz, { rng: seqRng([0, 0.2, 0.4, 0.6, 0.9]) });
  D.logManualRoll(yz, [1, 2, 3, 4, 5]);
  assert.strictEqual(yz.diceRolls.length, 2);
  assert.strictEqual(D.listPreviousRolls(yz)[0].dice.join(','), '1,2,3,4,5');

  const ld = { type: 'liarsdice', diceConfig: { count: 6, sides: 6, label: '6d6' }, diceRolls: [] };
  const six = D.rollDice(ld, { rng: seqRng([0.1, 0.2, 0.3, 0.4, 0.5, 0.6]) });
  assert.strictEqual(six.dice.length, 6);
  assert.strictEqual(ld.diceRolls.length, 1);

  const bg = { type: 'backgammon', diceRolls: [] };
  D.rollDice(bg, { rng: seqRng([0.99, 0.99]) });
  assert.strictEqual(bg.diceRolls[0].sum, 12);
  assert.strictEqual(D.isDoubles(bg.diceRolls[0]), true);

  const custom = { type: 'other', diceConfig: D.customDiceConfig('d20'), diceRolls: [] };
  const d20 = D.rollDice(custom, { rng: () => 0.99 });
  assert.ok(d20.dice[0] >= 1 && d20.dice[0] <= 20);
  assert.strictEqual(custom.diceRolls.length, 1);
});

t('header Dice button sits immediately before Extras and opens the Dice & Rolls modal', () => {
  const engine = read('v3/engine.js');
  const extras = read('v3/extras_menu.js');
  const diceCss = read('v3/dice.css');
  const markup = read('v3/dice_markup.html');
  assert.match(engine, /btn-dice/);
  assert.match(engine, /openDiceModal/);
  const place = engine.match(/function ensureHeaderDiceButton[\s\S]*?function syncDiceTrigger/);
  assert.ok(place, 'ensureHeaderDiceButton is defined');
  assert.match(place[0], /btn-dice/);
  assert.match(place[0], /tt-extras-wrap/);
  assert.match(place[0], /insertBefore\(btn, before\)/);
  assert.match(engine, /openDiceModal\(\)/);
  assert.match(diceCss, /#btn-dice/);
  assert.match(diceCss, /padding:\s*0\s+8px|padding:\s*0\s+0\.5rem/);
  assert.match(markup, /id="dice-modal"/);
  assert.match(markup, /Dice &amp; Rolls/);
  assert.ok(!/Dice Roller/.test(extras.match(/function renderMenu[\s\S]*function onMenuClick/)[0]));
  assert.ok(!/Roll Counter/.test(extras.match(/function renderMenu[\s\S]*function onMenuClick/)[0]));
  DICE_GAMES.forEach((id) => {
    const cfg = X.getExtrasConfig(id);
    assert.strictEqual(cfg.dice, null, id + ' Extras must not host Dice Roller');
    assert.strictEqual(cfg.counter, false, id + ' Extras must not host Roll Counter');
    assert.strictEqual(cfg.timer, true, id + ' still has Timer');
  });
  assert.ok(X.getGameExtras('catan').some((t) => t.id === 'catan-board'));
  NON_DICE.forEach((id) => {
    assert.strictEqual(X.getExtrasConfig(id).dice, null, id);
  });
});

t('Yahtzee and Backgammon in-page Roll Dice buttons are removed; Catan title slot stays hidden', () => {
  const yzMarkup = read('v3/yahtzee_markup.html');
  const yzUi = read('v3/yahtzee.js');
  const bgMarkup = read('v3/backgammon_markup.html');
  const bgUi = read('v3/backgammon.js');
  const catanCss = read('v3/catan.css');
  assert.ok(!/id="yz-roll"/.test(yzMarkup), 'Yahtzee in-page Roll Dice must be gone');
  assert.ok(!/id="yz-roll"/.test(yzUi));
  assert.ok(!/id="bg-roll"/.test(bgMarkup), 'Backgammon in-page Roll Dice must be gone');
  assert.ok(!/\$\('bg-roll'\)/.test(bgUi));
  assert.match(catanCss, /body\.theme-catan #dice-open-btn/);
  assert.match(catanCss, /body\.theme-catan #catan-dice-slot \{ display: none !important; \}|body\.theme-catan #catan-dice-slot/);
});

t('Dice modal markup covers per-game dice, Previous Rolls navigator, Undo, and Reset', () => {
  const markup = read('v3/dice_markup.html');
  const engine = read('v3/engine.js');
  const css = read('v3/dice.css');
  assert.match(markup, /id="die-wrap-6"/);
  assert.match(markup, /id="dice-type-picker"/);
  assert.match(markup, /id="dice-count-picker"/);
  assert.match(markup, /id="dice-num-stage"/);
  assert.match(markup, /Previous Rolls/);
  assert.match(markup, /id="dice-prev-older"/);
  assert.match(markup, /id="dice-prev-newer"/);
  assert.match(markup, /id="dice-prev-list"/);
  assert.match(markup, /id="dice-undo-btn"/);
  assert.match(markup, /id="dice-reset-btn"/);
  assert.match(markup, /id="dice-event-toggle"/);
  assert.match(markup, /data-sum="7"/);
  assert.match(engine, /listPreviousRolls|dice-prev-list/);
  assert.match(engine, /selectDiceRoll|diceBrowse/);
  assert.match(engine, /liarsdice/);
  assert.match(engine, /customDiceConfig|dice-type-picker/);
  assert.match(css, /\.dice-prev-nav|\.dice-prev-list/);
  assert.match(css, /\.dice-num-die/);
  assert.match(css, /\.dice-stage\.is-six-dice/);
  assert.match(read('v3/ios_kb_clearance.js'), /#dice-modal/);
  assert.match(read('v3/v28_sweep.css'), /--tt-sat-c/);
});

t('WebKit settled dice paint the rolled face, and header/sheet contrast tokens are readable', () => {
  const css = read('v3/dice.css');
  const extras = read('v3/extras_menu.css');
  const engine = read('v3/engine.js');
  assert.match(engine, /probeDice3dSupport/);
  assert.match(engine, /dice-3d-flat/);
  assert.match(engine, /AppleWebKit/);
  assert.match(css, /html\.dice-3d-flat \.die-cube:not\(\.is-rolling\)\[data-face="4"\] \.die-face\.f4/);
  assert.match(css, /diceTumbleFlat/);
  assert.match(css, /--dm-muted:\s*#b7bcc6/);
  assert.match(css, /--dm-crimson:\s*#f28b8b/);
  assert.match(css, /\.dice-sec-hint \{[\s\S]*opacity:\s*1/);
  assert.match(css, /#1A1816/);
  assert.match(extras, /#btn-dice svg/);
  assert.match(extras, /#1A1816/);
});

t('engine enables dice only for the five dice games on the active scoring screen', () => {
  const engine = read('v3/engine.js');
  assert.match(engine, /isDiceGame|DICE_GAMES|catan.*backgammon.*yahtzee.*liarsdice.*other/);
  assert.match(engine, /function diceEnabled/);
  assert.match(engine, /btn-dice/);
  DICE_GAMES.forEach((id) => {
    assert.ok(engine.indexOf("'" + id + "'") >= 0 || engine.indexOf('"' + id + '"') >= 0, id);
  });
});

console.log(fail ? fail + ' FAILED' : 'ALL PASSED', '(' + pass + ' passed)');
process.exit(fail ? 1 : 0);
