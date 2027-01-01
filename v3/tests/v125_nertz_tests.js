/* v125: multi-Nertz marks, legacy single-caller records, past-round Nertz edits.
   Run: node v3/tests/v125_nertz_tests.js */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const BUILD = 'v126-nertz-signtoggle-2027-01-01';

const NZ = require('../nertz_logic.js');
const RT = require('../v26_record_tools.js');
const Live = require('../live_table.js');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('PASS', name); }
  catch (e) { fail++; console.log('FAIL', name, '-', e && e.message); }
}

function solo(names) {
  const g = { type: 'nertz', nertzMode: 'solo', players: (names || ['Ann', 'Bo', 'Cy']).map((name) => ({ name })) };
  NZ.nzNormalize(g);
  return g;
}
function teams() {
  const g = { type: 'nertz', nertzMode: 'teams', players: [] };
  NZ.nzNormalize(g);
  NZ.nzSetMode(g, 'teams', { force: true });
  g.players = [];
  NZ.nzAddTeam(g, 'Team 1', [{ name: 'Ann' }, { name: 'Bo' }]);
  NZ.nzAddTeam(g, 'Team 2', [{ name: 'Cy' }, { name: 'Di' }]);
  NZ.nzAddTeam(g, 'Team 3', [{ name: 'Ed' }, { name: 'Fay' }]);
  NZ.nzNormalize(g);
  return g;
}
function callersOf(round) {
  if (Array.isArray(round.callerIdxs)) return round.callerIdxs.slice();
  if (round.detail && Array.isArray(round.detail.callerIdxs)) return round.detail.callerIdxs.slice();
  const entries = (round.detail && round.detail.entries) || [];
  const fromEntries = entries.filter((e) => e && e.calledNertz).map((e) => e.idx);
  if (fromEntries.length) return fromEntries;
  const one = round.callerIdx != null ? round.callerIdx : (round.detail && round.detail.callerIdx);
  return Number.isInteger(one) ? [one] : [];
}

t('BUILD, CACHE_NAME, and the built page stamp are ' + BUILD, () => {
  assert.match(read('v3/build.py'), new RegExp("^BUILD = '" + BUILD + "'", 'm'));
  assert.match(read('sw.js'), new RegExp("const CACHE_NAME = '" + BUILD + "'"));
  assert.match(read('game_tracker.html'), new RegExp('content="' + BUILD + '"'));
  assert.match(read('game_tracker.html'), new RegExp('Build ' + BUILD));
});

t('solo round can mark two players as Nertz and increments each call count', () => {
  const g = solo(['Ann', 'Bo', 'Cy']);
  NZ.nzSetDraftDelta(g, 0, 10);
  NZ.nzSetDraftDelta(g, 1, 4);
  NZ.nzSetDraftDelta(g, 2, -2);
  NZ.nzToggleNertzCaller(g, 0);
  NZ.nzToggleNertzCaller(g, 2);
  const sum = NZ.nzGetDraftSummary(g);
  assert.strictEqual(sum.rows[0].calledNertz, true);
  assert.strictEqual(sum.rows[1].calledNertz, false);
  assert.strictEqual(sum.rows[2].calledNertz, true);
  const round = NZ.nzApplyRound(g);
  assert.ok(round);
  assert.deepStrictEqual(g.players.map((p) => p.score), [10, 4, -2]);
  assert.deepStrictEqual(g.players.map((p) => p.nertzCalls), [1, 0, 1]);
  assert.deepStrictEqual(callersOf(round).sort((a, b) => a - b), [0, 2]);
  assert.strictEqual(round.detail.entries[0].calledNertz, true);
  assert.strictEqual(round.detail.entries[1].calledNertz, false);
  assert.strictEqual(round.detail.entries[2].calledNertz, true);
});

t('teams round can mark two teams as Nertz without changing point totals', () => {
  const g = teams();
  NZ.nzSetDraftDelta(g, 0, 12);
  NZ.nzSetDraftDelta(g, 1, 7);
  NZ.nzSetDraftDelta(g, 2, 3);
  NZ.nzToggleNertzCaller(g, 0);
  NZ.nzToggleNertzCaller(g, 1);
  NZ.nzApplyRound(g);
  assert.deepStrictEqual(g.players.map((p) => p.score), [12, 7, 3]);
  assert.deepStrictEqual(g.players.map((p) => p.nertzCalls), [1, 1, 0]);
});

t('a round with no Nertz marks is allowed and leaves call counts unchanged', () => {
  const g = solo(['Ann', 'Bo']);
  NZ.nzSetDraftDelta(g, 0, 5);
  NZ.nzSetDraftDelta(g, 1, 1);
  NZ.nzApplyRound(g);
  assert.deepStrictEqual(g.players.map((p) => p.nertzCalls), [0, 0]);
  assert.deepStrictEqual(callersOf(g.rounds[0]), []);
});

t('toggling a second Nertz mark does not clear the first', () => {
  const g = solo(['Ann', 'Bo']);
  NZ.nzToggleNertzCaller(g, 0);
  NZ.nzToggleNertzCaller(g, 1);
  const sum = NZ.nzGetDraftSummary(g);
  assert.strictEqual(sum.rows[0].calledNertz, true);
  assert.strictEqual(sum.rows[1].calledNertz, true);
  NZ.nzToggleNertzCaller(g, 0);
  const after = NZ.nzGetDraftSummary(g);
  assert.strictEqual(after.rows[0].calledNertz, false);
  assert.strictEqual(after.rows[1].calledNertz, true);
});

t('legacy in-progress draft with a scalar nertzDraftCallerIdx still loads', () => {
  const g = solo(['Ann', 'Bo']);
  g.nertzDraftCallerIdx = 1;
  delete g.nertzDraftCallerIdxs;
  NZ.nzNormalize(g);
  const sum = NZ.nzGetDraftSummary(g);
  assert.strictEqual(sum.rows[0].calledNertz, false);
  assert.strictEqual(sum.rows[1].calledNertz, true);
});

t('legacy finished record with a single callerIdx still describes and loads', () => {
  const rec = {
    type: 'nertz',
    nertzMode: 'solo',
    players: [
      { name: 'Ann', score: 14, nertzCalls: 1 },
      { name: 'Bo', score: 6, nertzCalls: 0 }
    ],
    rounds: [{
      ts: 't',
      prev: [0, 0],
      deltas: [14, 6],
      callerIdx: 0,
      detail: {
        nertzMode: 'solo',
        callerIdx: 0,
        entries: [
          { idx: 0, name: 'Ann', delta: 14, net: 14, calledNertz: true },
          { idx: 1, name: 'Bo', delta: 6, net: 6, calledNertz: false }
        ]
      }
    }]
  };
  const model = RT.describeRecord(rec);
  assert.strictEqual(model.players[0].nertzCalls, 1);
  assert.strictEqual(model.players[1].nertzCalls, 0);
  const g = NZ.nzNormalize({
    type: 'nertz',
    nertzMode: 'solo',
    players: rec.players.map((p) => ({ name: p.name, score: p.score, nertzCalls: p.nertzCalls })),
    rounds: JSON.parse(JSON.stringify(rec.rounds))
  });
  assert.deepStrictEqual(callersOf(g.rounds[0]), [0]);
  const edited = NZ.editRound(g, 0, [
    { delta: 14, calledNertz: true },
    { delta: 6, calledNertz: true }
  ]);
  assert.ok(edited && edited.ok !== false, edited && edited.error);
  assert.deepStrictEqual(g.players.map((p) => p.nertzCalls), [1, 1]);
});

t('editing Nertz marks on a past round recomputes call counts and undo restores them', () => {
  const g = solo(['Ann', 'Bo', 'Cy']);
  NZ.nzSetDraftDelta(g, 0, 10); NZ.nzSetDraftDelta(g, 1, 2); NZ.nzSetDraftDelta(g, 2, 1);
  NZ.nzToggleNertzCaller(g, 0);
  NZ.nzApplyRound(g);
  NZ.nzSetDraftDelta(g, 0, 3); NZ.nzSetDraftDelta(g, 1, 8); NZ.nzSetDraftDelta(g, 2, 4);
  NZ.nzToggleNertzCaller(g, 1);
  NZ.nzApplyRound(g);
  assert.deepStrictEqual(g.players.map((p) => p.score), [13, 10, 5]);
  assert.deepStrictEqual(g.players.map((p) => p.nertzCalls), [1, 1, 0]);

  const r = NZ.editRound(g, 0, [
    { delta: 10, calledNertz: true },
    { delta: 2, calledNertz: true },
    { delta: 1, calledNertz: false }
  ]);
  assert.ok(r && r.ok !== false, r && r.error);
  assert.deepStrictEqual(g.players.map((p) => p.score), [13, 10, 5]);
  assert.deepStrictEqual(g.players.map((p) => p.nertzCalls), [1, 2, 0]);
  assert.deepStrictEqual(callersOf(g.rounds[0]).sort((a, b) => a - b), [0, 1]);

  const undo = NZ.undoRoundEdit(g);
  assert.ok(undo && undo.ok !== false);
  assert.deepStrictEqual(g.players.map((p) => p.score), [13, 10, 5]);
  assert.deepStrictEqual(g.players.map((p) => p.nertzCalls), [1, 1, 0]);
  assert.deepStrictEqual(callersOf(g.rounds[0]), [0]);
});

t('past-round edit can clear every Nertz mark and recompute totals', () => {
  const g = solo(['Ann', 'Bo']);
  NZ.nzSetDraftDelta(g, 0, 9); NZ.nzSetDraftDelta(g, 1, 4);
  NZ.nzToggleNertzCaller(g, 0);
  NZ.nzApplyRound(g);
  const r = NZ.editRound(g, 0, [
    { delta: 11, calledNertz: false },
    { delta: 4, calledNertz: false }
  ]);
  assert.ok(r && r.ok !== false, r && r.error);
  assert.deepStrictEqual(g.players.map((p) => p.score), [11, 4]);
  assert.deepStrictEqual(g.players.map((p) => p.nertzCalls), [0, 0]);
});

t('History record tools can change Nertz marks on a saved round and recompute counts', () => {
  const g = teams();
  NZ.nzSetDraftDelta(g, 0, 20); NZ.nzSetDraftDelta(g, 1, 8); NZ.nzSetDraftDelta(g, 2, 2);
  NZ.nzToggleNertzCaller(g, 0);
  NZ.nzApplyRound(g);
  const fin = NZ.nzPrepareFinish(g);
  fin.type = 'nertz';
  const out = RT.recomputeRecord(fin, {
    rounds: [{
      index: 0,
      nertz: [true, true, false]
    }]
  });
  assert.ok(out.ok, (out.errors || []).join());
  assert.deepStrictEqual(out.record.players.map((p) => p.nertzCalls), [1, 1, 0]);
  assert.deepStrictEqual(out.record.players.map((p) => p.score), [20, 8, 2]);
  const model = RT.describeRecord(out.record);
  assert.strictEqual(model.players[0].nertzCalls, 1);
  assert.strictEqual(model.players[1].nertzCalls, 1);
});

t('legacy History record with scalar callerIdx still recomputes after a Nertz mark edit', () => {
  const rec = {
    type: 'nertz',
    nertzMode: 'solo',
    players: [
      { name: 'Ann', score: 10, nertzCalls: 1 },
      { name: 'Bo', score: 3, nertzCalls: 0 }
    ],
    rounds: [{
      ts: 't', prev: [0, 0], deltas: [10, 3], callerIdx: 0,
      detail: { callerIdx: 0, entries: [
        { idx: 0, name: 'Ann', delta: 10, net: 10, calledNertz: true },
        { idx: 1, name: 'Bo', delta: 3, net: 3, calledNertz: false }
      ] }
    }]
  };
  const out = RT.recomputeRecord(rec, { rounds: [{ index: 0, nertz: [false, true] }] });
  assert.ok(out.ok, (out.errors || []).join());
  assert.deepStrictEqual(out.record.players.map((p) => p.nertzCalls), [0, 1]);
  assert.strictEqual(out.record.rounds[0].callerIdx == null || out.record.rounds[0].callerIdx === 1 || (Array.isArray(out.record.rounds[0].callerIdxs) && out.record.rounds[0].callerIdxs.includes(1)), true);
});

t('finish, recap, and Live Table snapshot keep multi-Nertz call counts', () => {
  const g = teams();
  NZ.nzSetDraftDelta(g, 0, 30); NZ.nzSetDraftDelta(g, 1, 11); NZ.nzSetDraftDelta(g, 2, 4);
  NZ.nzToggleNertzCaller(g, 0);
  NZ.nzToggleNertzCaller(g, 2);
  NZ.nzApplyRound(g);
  const fin = NZ.nzPrepareFinish(g);
  fin.type = 'nertz';
  assert.deepStrictEqual(fin.players.map((p) => p.nertzCalls), [1, 0, 1]);
  assert.deepStrictEqual(fin.teams.map((t) => t.nertzCalls), [1, 0, 1]);
  const model = RT.describeRecord(fin);
  assert.deepStrictEqual(model.players.map((p) => p.nertzCalls), [1, 0, 1]);
  const snap = Live.buildSnapshot(fin, (rec) => RT.describeRecord(rec));
  assert.ok(snap && Array.isArray(snap.players));
  assert.strictEqual(snap.gameType, 'nertz');
});

t('Nertz UI toggles Got Nertz per selected competitor and past-round sheet stays multi-select', () => {
  const eng = read('v3/engine.js');
  const sheet = read('v3/v121_round_edit.js');
  assert.match(eng, /nertzDraftCallerIdxs|calledNertz/);
  assert.match(sheet, /v121-nz-nertz-/);
  assert.match(read('v3/v117_team_edit.js'), /scrollTop|scrollY|visualViewport/);
  assert.match(read('v3/v117_team_edit.js'), /gameType\(game\) === 'nertz'|nertzTeamEditor/);
  assert.match(eng, /scrollTop|scrollY/);
});

t('past-round Nertz sheet pre-checks current marks and uses themed pill toggles', () => {
  const js = read('v3/v121_round_edit.js');
  const css = read('v3/v121_round_edit.css');
  assert.match(js, /aria-pressed/);
  assert.match(js, /v121-nz-pill/);
  assert.match(js, /nzRoundCallerIdxs|calledNertz/);
  assert.match(css, /data-game="nertz"[\s\S]*Cinzel|Cinzel[\s\S]*data-game="nertz"/);
  assert.match(css, /v121-nz-pill/);
  assert.match(css, /min-height:\s*44px/);
  assert.match(css, /::-webkit-inner-spin-button/);
  assert.match(css, /appearance:\s*textfield|-moz-appearance:\s*textfield/);
});

t('Got Nertz active label uses dark ink on gold and does not fade through gold-on-gold', () => {
  const css = read('v3/nertz.css');
  assert.match(css, /nz-got-nertz\.is-active[\s\S]{0,180}color:\s*#071222/);
  assert.doesNotMatch(css, /nz-got-nertz[\s\S]{0,220}transition:[^;]*color/);
});

console.log(fail ? fail + ' FAILED' : 'ALL PASSED', '(' + pass + ' passed)');
process.exit(fail ? 1 : 0);
