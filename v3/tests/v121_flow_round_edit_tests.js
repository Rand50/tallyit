/* v121: tap-to-edit past rounds, flow groups 1-6, build stamp.
   Run: node v3/tests/v121_flow_round_edit_tests.js */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const BUILD = 'v126-nertz-signtoggle-2027-01-01';

const OH = require('../ohhell_scoring.js');
const HT = require('../hearts_scoring.js');
const NZ = require('../nertz_logic.js');
const RK = require('../rummikub_logic.js');
const QW = require('../qwirkle_scoring.js');
const BG = require('../backgammon_scoring.js');
const EU = require('../euchre_logic.js');
const SP = require('../spoons_scoring.js');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('PASS', name); }
  catch (e) { fail++; console.log('FAIL', name, '-', e && e.message); }
}

t('BUILD, CACHE_NAME, and the built page stamp are ' + BUILD, () => {
  assert.match(read('v3/build.py'), new RegExp("^BUILD = '" + BUILD + "'", 'm'));
  assert.match(read('sw.js'), new RegExp("const CACHE_NAME = '" + BUILD + "'"));
  assert.match(read('game_tracker.html'), new RegExp('content="' + BUILD + '"'));
  assert.match(read('game_tracker.html'), new RegExp('Build ' + BUILD));
});

t('Oh Hell editRound recomputes totals, dealer, and win state', () => {
  const g = OH.initState(['Ann', 'Bo', 'Cy', 'Dee']);
  const r1 = [
    { bid: 3, tricksWon: 3 },
    { bid: 2, tricksWon: 2 },
    { bid: 2, tricksWon: 2 },
    { bid: 2, tricksWon: 3 }
  ];
  assert.ok(OH.scoreRound(g, r1).ok, 'round 1');
  const after1 = g.players.map((p) => p.score);
  const dealerAfter1 = g.currentDealerIndex;
  assert.ok(OH.scoreRound(g, [
    { bid: 2, tricksWon: 2 },
    { bid: 2, tricksWon: 2 },
    { bid: 2, tricksWon: 3 },
    { bid: 2, tricksWon: 2 }
  ]).ok, 'round 2');
  const edited = OH.editRound(g, 0, [
    { bid: 2, tricksWon: 2 },
    { bid: 3, tricksWon: 3 },
    { bid: 2, tricksWon: 2 },
    { bid: 2, tricksWon: 3 }
  ]);
  assert.ok(edited.ok, edited.error);
  assert.notDeepStrictEqual(g.players.map((p) => p.score), after1);
  assert.strictEqual(g.rounds.length, 2);
  assert.strictEqual(g.currentDealerIndex, OH.getDealerIndex(2, 4, g.initialDealer || 0));
  assert.notStrictEqual(dealerAfter1, undefined);
  const undo = OH.undoRoundEdit(g);
  assert.ok(undo && undo.ok !== false);
  assert.strictEqual(g.rounds[0].entries[0].bid, 3);
});

t('Oh Hell undo restores the pre-edit scores and dealer', () => {
  const g = OH.initState(['Ann', 'Bo', 'Cy', 'Dee']);
  assert.ok(OH.scoreRound(g, [
    { bid: 3, tricksWon: 3 },
    { bid: 2, tricksWon: 2 },
    { bid: 2, tricksWon: 2 },
    { bid: 2, tricksWon: 3 }
  ]).ok);
  const before = g.players.map((p) => p.score);
  const dealer = g.currentDealerIndex;
  assert.ok(OH.editRound(g, 0, [
    { bid: 2, tricksWon: 2 },
    { bid: 3, tricksWon: 3 },
    { bid: 2, tricksWon: 2 },
    { bid: 2, tricksWon: 3 }
  ]).ok);
  assert.ok(OH.undoRoundEdit(g).ok);
  assert.deepStrictEqual(g.players.map((p) => p.score), before);
  assert.strictEqual(g.currentDealerIndex, dealer);
});

t('Hearts editRound recomputes totals, pass, and target win', () => {
  const g = HT.initState(['Ann', 'Bo', 'Cy', 'Dee'], { target: 20 });
  const hand = (hearts, queen) => hearts.map((h, i) => ({ hearts: h, queenOfSpades: queen === i }));
  assert.ok(HT.scoreHand(g, hand([4, 3, 3, 3], 0)).ok);
  assert.ok(HT.scoreHand(g, hand([0, 5, 4, 4], 1)).ok);
  const before = g.players.map((p) => p.score);
  const edited = HT.editRound(g, 0, hand([0, 4, 4, 5], 2));
  assert.ok(edited.ok, edited.error);
  assert.notDeepStrictEqual(g.players.map((p) => p.score), before);
  assert.strictEqual(g.nextPass.key, HT.getPassDirection(2, 4).key);
  assert.ok(HT.undoRoundEdit(g).ok);
  assert.deepStrictEqual(g.players.map((p) => p.score), before);
});

t('Hearts edit can cross and uncross the target win', () => {
  const g = HT.initState(['Ann', 'Bo', 'Cy', 'Dee'], { target: 50 });
  const hand = (hearts, queen) => hearts.map((h, i) => ({ hearts: h, queenOfSpades: queen === i }));
  assert.ok(HT.scoreHand(g, hand([4, 3, 3, 3], 0)).ok);
  assert.ok(HT.scoreHand(g, hand([0, 5, 4, 4], 1)).ok);
  assert.strictEqual(!!g.isGameOver, false);
  const crossed = HT.editRound(g, 0, hand([13, 0, 0, 0], 0));
  assert.ok(crossed.ok, crossed.error);
  const crossedAgain = HT.editRound(g, 1, hand([0, 13, 0, 0], 1));
  assert.ok(crossedAgain.ok, crossedAgain.error);
  assert.ok(g.isGameOver || g.players.some((p) => p.score >= 50));
  assert.ok(HT.undoRoundEdit(g).ok);
  assert.strictEqual(!!g.isGameOver, false);
});

t('Nertz, Rummikub, Qwirkle, Backgammon, Euchre, Spoons expose editRound', () => {
  assert.strictEqual(typeof NZ.editRound, 'function');
  assert.strictEqual(typeof RK.editRound, 'function');
  assert.strictEqual(typeof QW.editRound, 'function');
  assert.strictEqual(typeof BG.editRound, 'function');
  assert.strictEqual(typeof EU.editRound, 'function');
  assert.strictEqual(typeof SP.editRound, 'function');
});

t('Rummikub, Qwirkle, Backgammon, Euchre, and Spoons edits undo cleanly', () => {
  const rk = RK.rkNormalize({ type: 'rummikub', players: [{ name: 'Ann', score: 0 }, { name: 'Bo', score: 0 }], rkScoringMode: 'classic' });
  RK.rkSetDraftDelta(rk, 0, 10); RK.rkSetDraftDelta(rk, 1, -10); RK.rkApplyRound(rk);
  const before = rk.players.map((p) => p.score);
  assert.ok(RK.editRound(rk, 0, [{ delta: 4 }, { delta: -4 }]).ok);
  assert.deepStrictEqual(rk.players.map((p) => p.score), [4, -4]);
  assert.ok(RK.undoRoundEdit(rk).ok);
  assert.deepStrictEqual(rk.players.map((p) => p.score), before);

  const qw = QW.initState(['Ann', 'Bo']);
  assert.ok(QW.scoreTurn(qw, 0, 8).ok);
  const qwBefore = qw.players.map((p) => p.score);
  assert.ok(QW.editRound(qw, 0, { points: 12 }).ok);
  assert.strictEqual(qw.players[0].score, 12);
  assert.ok(QW.undoRoundEdit(qw).ok);
  assert.deepStrictEqual(qw.players.map((p) => p.score), qwBefore);

  let bg = BG.createGame(['Ann', 'Bo'], { target: 5 }).state;
  let rec = BG.recordWin(bg, 0, 'single');
  assert.ok(rec.ok, rec.error);
  bg = rec.state;
  const bgScore = bg.players.map((p) => p.score);
  const editedBg = BG.editRound(bg, 0, { winnerIndex: 1, winType: 'gammon' });
  assert.ok(editedBg.ok, editedBg.error);
  const undoneBg = BG.undoRoundEdit(editedBg.state);
  assert.ok(undoneBg.ok, undoneBg.error);
  assert.deepStrictEqual(undoneBg.state.players.map((p) => p.score), bgScore);

  let eu = EU.createGame(['Ann', 'Bo', 'Cy', 'Dee']).state;
  const euRec = EU.scoreHand(eu, 0, 1);
  assert.ok(euRec.ok, euRec.error);
  eu = euRec.state;
  const euScores = eu.scores.slice();
  const euEdit = EU.editRound(eu, 0, { scoringTeam: 1, points: 2 });
  assert.ok(euEdit.ok, euEdit.error);
  const euUndo = EU.undoRoundEdit(euEdit.state);
  assert.ok(euUndo.ok);
  assert.deepStrictEqual(euUndo.state.scores, euScores);

  let sp = SP.initState(['Ann', 'Bo', 'Cy']);
  sp = SP.eliminate(sp, 0);
  const next = SP.editRound(sp, 0, 1);
  assert.strictEqual(next.eliminations[0].playerIndex, 1);
  const restored = SP.undoRoundEdit(next);
  assert.strictEqual(restored.eliminations[0].playerIndex, 0);
});

t('Nertz editRound recomputes running totals and nertzCalls', () => {
  const g = NZ.nzNormalize({ type: 'nertz', players: [{ name: 'Ann', score: 0 }, { name: 'Bo', score: 0 }], nertzMode: 'solo' });
  NZ.nzSetDraftDelta(g, 0, 10); NZ.nzSetDraftDelta(g, 1, -4);
  NZ.nzApplyRound(g);
  NZ.nzSetDraftDelta(g, 0, 3); NZ.nzSetDraftDelta(g, 1, 8);
  NZ.nzApplyRound(g);
  const r = NZ.editRound(g, 0, [{ delta: 2, calledNertz: true }, { delta: -1, calledNertz: false }]);
  assert.ok(r && r.ok !== false, r && r.error);
  assert.deepStrictEqual(g.players.map((p) => p.score), [5, 7]);
  assert.strictEqual(g.players[0].nertzCalls, 1);
});

t('round-edit sheet tracks visualViewport and is not bottom-pinned', () => {
  const js = read('v3/v121_round_edit.js');
  const css = read('v3/v121_round_edit.css');
  assert.match(js, /visualViewport/);
  assert.match(js, /bottom:\s*['"]auto['"]|style\.bottom\s*=\s*['"]auto['"]/);
  assert.match(js, /role=.dialog.|setAttribute\('role',\s*'dialog'\)/);
  assert.match(js, /aria-modal/);
  assert.match(css, /align-items:\s*flex-start/);
  assert.doesNotMatch(css, /align-items:\s*flex-end/);
  assert.match(read('v3/build.py'), /v121_round_edit/);
  assert.match(read('game_tracker.html'), /v121-round-edit/);
});

t('history rows in play are tappable for edit', () => {
  const eng = read('v3/engine.js');
  assert.match(eng, /TallyItRoundEdit|v121RoundEdit|openRoundEdit/);
  assert.match(eng, /oh-history-item/);
  assert.match(eng, /ht-history-item/);
  assert.match(read('v3/ohhell_markup.html') + eng, /oh-history-item/);
  assert.match(read('v3/v121_round_edit.js'), /sp-row\.is-out/);
  assert.match(read('v3/euchre.js'), /eu-recent-hand/);
  assert.match(read('v3/spoons.js'), /dataset\.round/);
  assert.match(eng, /reg\('spoons'[\s\S]{0,280}_v121EditPending/);
  assert.match(eng, /reg\('backgammon'[\s\S]{0,220}_v121EditPending/);
  assert.match(eng, /reg\('euchre'[\s\S]{0,220}_v121EditPending/);
  assert.doesNotMatch(read('v3/v121_round_edit.js'), /_v121EditUndo\s*=\s*true/);
  assert.match(read('v3/v121_round_edit.js'), /_v121EditPending\s*=\s*true/);
});

t('Oh Hell and Hearts values are tap-to-type', () => {
  const eng = read('v3/engine.js');
  assert.match(eng, /oh-step-val[^>]*(button|onclick|tap)/);
  assert.match(eng, /OhHellUI\.(typeBid|typeVal|editVal|tapType)/);
  assert.match(eng, /HeartsUI\.(typeHearts|typeVal|editVal|tapType)/);
  assert.match(eng, /ht-step-val/);
});

t('Custom preselects seat 1 and advances after Add', () => {
  const eng = read('v3/engine.js');
  assert.match(eng, /scoringPlayer = \(\(scoredIdx == null \? 0 : scoredIdx\) \+ 1\) % currentGame.players.length/);
  assert.match(eng, /currentGame.type === 'other'\) scoringPlayer = 0/);
});

t('Flip 7 auto-advances after confirm and keeps a 500ms lock', () => {
  const eng = read('v3/engine.js');
  assert.match(eng, /f7ConfirmLockUntil/);
  assert.match(eng, /f7ConfirmLockUntil = Date\.now\(\) \+ 500/);
  assert.match(eng, /f7ConfirmTap/);
  assert.match(eng, /f7Select\(/);
});

t('Nertz still auto-advances, confirms blanks, and keeps the 500ms lock', () => {
  const eng = read('v3/engine.js');
  assert.match(eng, /nzConfirmLockUntil = Date\.now\(\) \+ 500/);
  assert.match(eng, /Record a blank score as 0/);
  assert.match(eng, /g\.nzSel = next/);
});

t('Qwirkle single chip commits on one tap and keeps Add Turn', () => {
  const eng = read('v3/engine.js');
  assert.match(eng, /addPoints\(n\)[\s\S]{0,400}addTurn/);
  assert.match(read('v3/qwirkle_markup.html'), /id="qw-btn-add"/);
});

t('visible tap-to-type hints on Azul, Cascadia, Wyrmspan, 7 Wonders, and Terraforming Mars', () => {
  assert.match(read('v3/azul_markup.html'), /Tap any number to type|Tap a dashed number to type/);
  assert.match(read('v3/cascadia_markup.html'), /Tap any number to type|Tap a dashed number to type/);
  assert.match(read('v3/wyrmspan_markup.html'), /Tap any number to type|Tap a dashed number to type/);
  assert.match(read('v3/seven_wonders_markup.html'), /Tap any number to type|Tap a dashed number to type/);
  assert.match(read('v3/terraformingmars_markup.html') + read('v3/terraformingmars.js'), /tap to type/i);
  assert.match(read('v3/azul.css'), /border-bottom:\s*1\.5px dashed|border-bottom: 1\.5px dashed/);
  assert.match(read('v3/cascadia.css'), /dashed/);
});

t('no header backing plate was added', () => {
  const css = read('v3/v121_round_edit.css') + read('v3/v118_look_a11y.css');
  assert.doesNotMatch(css, /tt-hdr-scrolled/);
  assert.doesNotMatch(read('v3/v121_round_edit.css'), /app-header-actions/);
});

t('dock Undo after an edit reverts the edit and keeps later rounds', () => {
  const oh = OH.initState(['Ann', 'Bo', 'Cy', 'Dee']);
  assert.ok(OH.scoreRound(oh, [
    { bid: 3, tricksWon: 3 }, { bid: 2, tricksWon: 2 }, { bid: 2, tricksWon: 2 }, { bid: 2, tricksWon: 3 }
  ]).ok);
  assert.ok(OH.scoreRound(oh, [
    { bid: 2, tricksWon: 2 }, { bid: 2, tricksWon: 2 }, { bid: 2, tricksWon: 3 }, { bid: 2, tricksWon: 2 }
  ]).ok);
  assert.ok(OH.scoreRound(oh, [
    { bid: 1, tricksWon: 2 }, { bid: 2, tricksWon: 2 }, { bid: 2, tricksWon: 2 }, { bid: 2, tricksWon: 2 }
  ]).ok);
  const ohBeforeEdit = oh.players.map((p) => p.score);
  const ohRounds = oh.rounds.length;
  assert.ok(OH.editRound(oh, 0, [
    { bid: 2, tricksWon: 2 }, { bid: 3, tricksWon: 3 }, { bid: 2, tricksWon: 2 }, { bid: 2, tricksWon: 3 }
  ]).ok);
  assert.strictEqual(typeof oh._v121EditUndo, 'object');
  assert.notDeepStrictEqual(oh.players.map((p) => p.score), ohBeforeEdit);
  assert.ok(OH.undoRoundEdit(oh).ok);
  assert.strictEqual(oh.rounds.length, ohRounds);
  assert.deepStrictEqual(oh.players.map((p) => p.score), ohBeforeEdit);

  const ht = HT.initState(['Ann', 'Bo', 'Cy', 'Dee'], { target: 100 });
  const hand = (hearts, queen) => hearts.map((h, i) => ({ hearts: h, queenOfSpades: queen === i }));
  assert.ok(HT.scoreHand(ht, hand([4, 3, 3, 3], 0)).ok);
  assert.ok(HT.scoreHand(ht, hand([0, 5, 4, 4], 1)).ok);
  assert.ok(HT.scoreHand(ht, hand([3, 3, 3, 4], 2)).ok);
  const htBefore = ht.players.map((p) => p.score);
  const htHands = ht.hands.length;
  assert.ok(HT.editRound(ht, 0, hand([1, 4, 4, 4], 0)).ok);
  assert.strictEqual(typeof ht._v121EditUndo, 'object');
  assert.ok(HT.undoRoundEdit(ht).ok);
  assert.strictEqual(ht.hands.length, htHands);
  assert.deepStrictEqual(ht.players.map((p) => p.score), htBefore);

  const nz = NZ.nzNormalize({ type: 'nertz', players: [{ name: 'Ann', score: 0 }, { name: 'Bo', score: 0 }], nertzMode: 'solo' });
  NZ.nzSetDraftDelta(nz, 0, 10); NZ.nzSetDraftDelta(nz, 1, 4); NZ.nzApplyRound(nz);
  NZ.nzSetDraftDelta(nz, 0, 3); NZ.nzSetDraftDelta(nz, 1, 8); NZ.nzApplyRound(nz);
  NZ.nzSetDraftDelta(nz, 0, 2); NZ.nzSetDraftDelta(nz, 1, 1); NZ.nzApplyRound(nz);
  const nzBefore = nz.players.map((p) => p.score);
  assert.ok(NZ.editRound(nz, 0, [{ delta: 1 }, { delta: 1 }]).ok);
  assert.strictEqual(typeof nz._v121EditUndo, 'object');
  assert.ok(NZ.undoRoundEdit(nz).ok);
  assert.strictEqual(nz.rounds.length, 3);
  assert.deepStrictEqual(nz.players.map((p) => p.score), nzBefore);

  const rk = RK.rkNormalize({ type: 'rummikub', players: [{ name: 'Ann', score: 0 }, { name: 'Bo', score: 0 }], rkScoringMode: 'classic' });
  RK.rkSetDraftDelta(rk, 0, 10); RK.rkSetDraftDelta(rk, 1, -10); RK.rkApplyRound(rk);
  RK.rkSetDraftDelta(rk, 0, 4); RK.rkSetDraftDelta(rk, 1, -4); RK.rkApplyRound(rk);
  RK.rkSetDraftDelta(rk, 0, 2); RK.rkSetDraftDelta(rk, 1, -2); RK.rkApplyRound(rk);
  const rkBefore = rk.players.map((p) => p.score);
  assert.ok(RK.editRound(rk, 0, [{ delta: 1 }, { delta: -1 }]).ok);
  assert.strictEqual(typeof rk._v121EditUndo, 'object');
  assert.ok(RK.undoRoundEdit(rk).ok);
  assert.strictEqual(rk.rounds.length, 3);
  assert.deepStrictEqual(rk.players.map((p) => p.score), rkBefore);
});

t('Backgammon edit keeps the live doubled cube', () => {
  let bg = BG.createGame(['Audrey', 'Rand'], { target: 7, doublingCube: true }).state;
  let rec = BG.recordWin(bg, 0, 'single');
  assert.ok(rec.ok, rec.error);
  bg = rec.state;
  rec = BG.offerDouble(bg, 0);
  assert.ok(rec.ok, rec.error);
  rec = BG.takeDouble(rec.state);
  assert.ok(rec.ok, rec.error);
  bg = rec.state;
  assert.strictEqual(bg.cube.value, 2);
  assert.strictEqual(bg.cube.owner, 1);
  const edited = BG.editRound(bg, 0, { winnerIndex: 1, winType: 'single' });
  assert.ok(edited.ok, edited.error);
  assert.strictEqual(edited.state.cube.value, 2);
  assert.strictEqual(edited.state.cube.owner, 1);
  assert.strictEqual(edited.state.cube.offered, null);
});

t('edit sheet selects are themed and wide enough for names', () => {
  const css = read('v3/v121_round_edit.css');
  assert.match(css, /appearance:\s*none/);
  assert.match(css, /-webkit-appearance:\s*none/);
  assert.match(css, /min-width:\s*148px\s*!important/);
  assert.match(css, /background-color:\s*var\(--v121-field/);
});

t('v121 scoring controls stay in normal flow and decorative art is restored', () => {
  assert.doesNotMatch(read('v3/ohhell.css'), /oh-cta-wrap[\s\S]{0,180}position:\s*fixed/);
  assert.doesNotMatch(read('v3/hearts.css'), /ht-cta-wrap[\s\S]{0,180}position:\s*fixed/);
  assert.doesNotMatch(read('v3/qwirkle.css'), /qw-cta-wrap[\s\S]{0,180}position:\s*fixed/);
  assert.doesNotMatch(read('v3/nertz.css'), /#nz-confirm[\s\S]{0,120}position:\s*fixed/);
  assert.doesNotMatch(read('v3/ohhell.css'), /oh-ornament-rule,\s*body\.theme-ohhell \.oh-title-pip \{ display: none/);
  assert.doesNotMatch(read('v3/hearts.css'), /ht-card-emblem[\s\S]{0,80}display:\s*none/);
  assert.doesNotMatch(read('v3/nertz.css'), /nz-fan-wrap \{ display: none/);
  assert.doesNotMatch(read('v3/qwirkle.css'), /qw-tile-strip \{ display: none/);
  assert.match(read('v3/engine.js'), /simple-pts[\s\S]{0,80}focus/);
});

t('DECISIONS.md records v121', () => {
  assert.match(read('docs/DECISIONS.md'), /v121/);
  assert.match(read('docs/DECISIONS.md'), /flow-round-edit|tap a past round|round edit/i);
});

console.log(fail ? `\n${fail} failed, ${pass} passed` : `\n${pass} passed`);
process.exit(fail ? 1 : 0);
