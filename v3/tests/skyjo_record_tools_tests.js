/* Skyjo History record tools: describe, placements, edit, who may edit. */
const assert = require('assert');
const RT = require('../v26_record_tools.js');
const S = require('../skyjo_logic.js');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('PASS', name); }
  catch (e) { fail++; console.log('FAIL', name, '-', e.stack.split('\n').slice(0, 2).join(' | ')); }
}

function finished() {
  let g = S.createGame(['Rand', 'Maya', 'Jules'], { endScore: 20 }).state;
  const play = (totals, wentOut) => {
    totals.forEach((n, i) => { g = S.setDraftTotal(g, i, n).state; });
    g = S.setWentOut(g, wentOut).state;
    g = S.commitRound(g).state;
  };
  play([8, 14, 6], 2);
  play([12, 5, 9], 1);
  return S.finish(g).record;
}

t('describeRecord shows Skyjo rounds and lowest-wins placements', () => {
  const rec = finished();
  const d = RT.describeRecord(rec);
  assert.strictEqual(d.gameKey, 'skyjo');
  assert.strictEqual(d.mode, 'rounds');
  assert.strictEqual(d.rounds.length, 2);
  const places = d.players.slice().sort((a, b) => a.place - b.place);
  assert.strictEqual(places[0].name, 'Jules');
  assert.strictEqual(places[0].score <= places[1].score, true);
  assert.ok(d.winnerNames.length >= 1);
});

t('recomputeRecord replays an edited Skyjo round and keeps lowest wins', () => {
  const rec = finished();
  const out = RT.recomputeRecord(rec, { rounds: [{ index: 0, deltas: [8, 14, 6] }] });
  assert.ok(out.ok, (out.errors || []).join());
  const scores = out.record.players.map((p) => p.score);
  const best = Math.min.apply(null, scores);
  out.record.players.forEach((p) => assert.strictEqual(p.isWinner, p.score === best));
});

t('canEditRecord is owner-only for Skyjo', () => {
  const rec = finished();
  rec.created_by = 'user-1';
  rec.user_id = 'user-1';
  const owner = RT.canEditRecord(rec, { id: 'user-1' });
  const other = RT.canEditRecord(rec, { id: 'user-2' });
  assert.strictEqual(owner.canEdit, true);
  assert.strictEqual(other.canEdit, false);
});

if (fail) {
  console.log(fail + ' failed, ' + pass + ' passed');
  process.exit(1);
}
console.log(pass + ' passed');
