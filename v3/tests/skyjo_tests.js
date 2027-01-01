/* Skyjo logic: card totals, went-out doubling, undo, finish, lowest wins. */
const assert = require('assert');
const S = require('../skyjo_logic.js');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('PASS', name); }
  catch (e) { fail++; console.log('FAIL', name, '-', e.stack.split('\n').slice(0, 2).join(' | ')); }
}

function game(names, opts) {
  const r = S.createGame(names || ['Rand', 'Maya', 'Jules', 'Priya'], opts || {});
  assert.ok(r.ok, r.error);
  return r.state;
}

function play(state, totals, wentOut) {
  let next = state;
  totals.forEach((n, i) => {
    const r = S.setDraftTotal(next, i, n);
    assert.ok(r.ok, r.error);
    next = r.state;
  });
  const w = S.setWentOut(next, wentOut);
  assert.ok(w.ok, w.error);
  const c = S.commitRound(w.state);
  assert.ok(c.ok, c.error);
  return c.state;
}

t('createGame needs 2 to 8 players and sets lowest-wins', () => {
  assert.strictEqual(S.createGame(['A']).ok, false);
  assert.strictEqual(S.createGame(['A','B','C','D','E','F','G','H','I']).ok, false);
  const g = game(['Rand', 'Maya']);
  assert.strictEqual(g.type, 'skyjo');
  assert.strictEqual(g.lowWins, true);
  assert.strictEqual(g.endScore, 100);
  assert.strictEqual(g.doubling, true);
  assert.deepStrictEqual(g.players.map((p) => p.score), [0, 0]);
});

t('createGame does not mutate the input roster', () => {
  const names = ['Rand', 'Maya'];
  const r = S.createGame(names);
  names[0] = 'Changed';
  assert.strictEqual(r.state.players[0].name, 'Rand');
});

t('went-out doubles when positive and not strictly lowest', () => {
  const g = play(game(), [8, 14, 22, -3], 1);
  assert.deepStrictEqual(g.players.map((p) => p.score), [8, 28, 22, -3]);
  assert.strictEqual(g.rounds[0].detail.doubled, true);
  assert.strictEqual(g.rounds[0].deltas[1], 28);
});

t('went-out does not double when strictly lowest', () => {
  const g = play(game(), [12, 5, 9, 11], 1);
  assert.deepStrictEqual(g.players.map((p) => p.score), [12, 5, 9, 11]);
  assert.strictEqual(g.rounds[0].detail.doubled, false);
});

t('tie for lowest is not strictly lowest, so a positive closer doubles', () => {
  const g = play(game(), [10, 10, 18, 20], 0);
  assert.strictEqual(g.players[0].score, 20);
  assert.strictEqual(g.rounds[0].detail.doubled, true);
});

t('zero and negative closer totals never double', () => {
  const zero = play(game(), [0, 4, 6, 8], 0);
  assert.strictEqual(zero.players[0].score, 0);
  assert.strictEqual(zero.rounds[0].detail.doubled, false);
  const neg = play(game(), [-4, 2, 6, 8], 0);
  assert.strictEqual(neg.players[0].score, -4);
  assert.strictEqual(neg.rounds[0].detail.doubled, false);
});

t('doubling house rule off leaves the closer total unchanged', () => {
  const g = play(game(['Rand', 'Maya'], { doubling: false }), [14, 8], 0);
  assert.deepStrictEqual(g.players.map((p) => p.score), [14, 8]);
  assert.strictEqual(g.rounds[0].detail.doubled, false);
});

t('preview shows the automatic x2 note before save', () => {
  let g = game();
  [8, 14, 22, -3].forEach((n, i) => { g = S.setDraftTotal(g, i, n).state; });
  g = S.setWentOut(g, 1).state;
  const p = S.previewRound(g);
  assert.strictEqual(p.doubled, true);
  assert.strictEqual(p.applied[1], 28);
  assert.strictEqual(p.raw[1], 14);
});

t('commit requires every total and a went-out player', () => {
  let g = game();
  g = S.setDraftTotal(g, 0, 8).state;
  assert.strictEqual(S.commitRound(g).ok, false);
  [8, 14, 22, -3].forEach((n, i) => { g = S.setDraftTotal(g, i, n).state; });
  assert.strictEqual(S.commitRound(g).ok, false);
});

t('undo restores the previous scores and draft', () => {
  const before = game();
  const after = play(before, [8, 14, 22, -3], 1);
  assert.strictEqual(S.canUndo(after), true);
  const u = S.undo(after);
  assert.ok(u.ok);
  assert.deepStrictEqual(u.state.players.map((p) => p.score), [0, 0, 0, 0]);
  assert.strictEqual(u.state.rounds.length, 0);
  assert.strictEqual(before.players[0].score, 0);
});

t('editRound recomputes doubling and later totals', () => {
  let g = play(game(), [8, 14, 22, -3], 1);
  g = play(g, [5, 6, 7, 8], 0);
  const edited = S.editRound(g, 0, { totals: [4, 3, 9, 10], wentOut: 1 });
  assert.ok(edited.ok, edited.error);
  assert.deepStrictEqual(edited.state.rounds[0].deltas, [4, 3, 9, 10]);
  assert.deepStrictEqual(edited.state.players.map((p) => p.score), [9, 9, 16, 18]);
});

t('game ends when anyone reaches the end score; lowest total wins', () => {
  let g = game(['Rand', 'Maya'], { endScore: 20 });
  g = play(g, [12, 9], 1);
  assert.strictEqual(S.isGameOver(g), false);
  g = play(g, [11, 4], 1);
  assert.strictEqual(S.isGameOver(g), true);
  const fin = S.finish(g);
  assert.ok(fin.ok, fin.error);
  assert.strictEqual(fin.record.lowWins, true);
  assert.strictEqual(fin.record.winner, 'Maya');
  assert.deepStrictEqual(fin.record.players.map((p) => [p.name, p.score, p.isWinner]), [
    ['Rand', 23, false],
    ['Maya', 13, true]
  ]);
});

t('tied lowest scores share the win', () => {
  let g = game(['Rand', 'Maya'], { endScore: 10 });
  g = play(g, [12, 6], 1);
  g = play(g, [0, 6], 0);
  const fin = S.finish(g);
  assert.deepStrictEqual(fin.record.players.map((p) => p.score), [12, 12]);
  assert.strictEqual(fin.record.winner, 'Rand, Maya');
  assert.ok(fin.record.players.every((p) => p.isWinner));
});

t('standings rank lowest first', () => {
  const g = play(game(), [8, 14, 22, -3], 1);
  const rows = S.standings(g);
  assert.deepStrictEqual(rows.map((r) => r.name), ['Priya', 'Rand', 'Jules', 'Maya']);
  assert.strictEqual(rows[0].place, 1);
});

t('history record keeps rounds, lowWins, and house rules', () => {
  const g = play(game(['Rand', 'Maya'], { endScore: 50, doubling: true }), [6, 11], 0);
  const rec = S.toHistoryRecord(g);
  assert.strictEqual(rec.type, 'skyjo');
  assert.strictEqual(rec.lowWins, true);
  assert.strictEqual(rec.endScore, 50);
  assert.strictEqual(rec.rounds.length, 1);
  assert.strictEqual(rec.rounds[0].detail.wentOut, 0);
});

t('play tile wrapper keeps a 420x520 viewBox', () => {
  const fs = require('fs');
  const path = require('path');
  const svg = fs.readFileSync(path.join(__dirname, '../assets/games/skyjo.svg'), 'utf8');
  assert.match(svg, /viewBox="0 0 420 520"/);
  assert.match(svg, /width="420" height="420"/);
});

t('box art stays on the Play tile; setup and history use original sky art', () => {
  const fs = require('fs');
  const path = require('path');
  const read = (rel) => fs.readFileSync(path.join(__dirname, '../..', rel), 'utf8');
  const engine = read('v3/engine.js');
  assert.match(engine, /id: 'skyjo'[\s\S]*img: 'assets\/games\/skyjo\.svg'/);
  assert.match(engine, /setupImg: 'assets\/skyjo\/skyjo-setup-thumb\.svg'/);
  assert.match(engine, /art: 'assets\/skyjo\/skyjo-setup-thumb\.svg'/);
  assert.match(read('v3/player_stats.js'), /skyjo: 'assets\/skyjo\/skyjo-setup-thumb\.svg'/);
  assert.ok(fs.existsSync(path.join(__dirname, '../assets/skyjo/skyjo-setup-thumb.svg')));
  const thumb = fs.readFileSync(path.join(__dirname, '../assets/skyjo/skyjo-setup-thumb.svg'), 'utf8');
  assert.ok(!/SKYJO|Alexander|box-art|games\/skyjo/.test(thumb));
  assert.match(read('sw.js'), /skyjo-setup-thumb\.svg/);
  assert.match(read('v3/skyjo_markup.html'), /skyjo-balloons\.svg/);
  assert.match(read('v3/skyjo.css'), /object-fit: cover/);
  assert.match(read('v3/skyjo.css'), /\.sj-target/);
  assert.match(read('v3/skyjo.css'), /grid-template-columns: minmax\(0, 1\.15fr\)/);
  assert.match(read('v3/skyjo.js'), /roundsSaved > 0/);
  assert.match(read('v3/share_recap.js'), /motif: 'sky'/);
  assert.match(read('v3/live_table.js'), /gameId === 'skyjo' \? 'SKYJO'/);
  assert.match(read('v3/skyjo.css'), /--ls-acc: #1E6FA8/);
  assert.match(read('v3/skyjo.css'), /\.sj-edit-field input/);
});

t('mutators leave the previous state untouched', () => {
  const g = game();
  const next = S.setDraftTotal(g, 0, 9).state;
  assert.strictEqual(g.draft.totals[0], null);
  assert.strictEqual(next.draft.totals[0], 9);
});

if (fail) {
  console.log(fail + ' failed, ' + pass + ' passed');
  process.exit(1);
}
console.log(pass + ' passed');
