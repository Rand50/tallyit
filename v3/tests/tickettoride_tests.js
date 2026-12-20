/* Run: node v3/tests/tickettoride_tests.js */
const assert = require('assert');
const TTR = require('../tickettoride_scoring.js');
const RT = require('../v26_record_tools.js');
const Social = require('../social_scoring.js');
const HR = require('../house_rules.js');
const VC = require('../variations_catalog.js');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('PASS', name); }
  catch (e) { fail++; console.log('FAIL', name, '-', e.message); }
}

function game(names, opts) {
  const r = TTR.createGame(names || ['Rand', 'Alex'], opts || {});
  assert.ok(r.ok, r.error);
  return r.state;
}
function must(r) {
  assert.ok(r && r.ok, r && r.error);
  return r.state;
}

t('createGame: USA Classic defaults, 2-5 players, 45 trains, routes 1-6', () => {
  const s = game(['Rand', 'Alex', 'Kim']);
  assert.strictEqual(TTR.GAME_KEY, 'tickettoride');
  assert.strictEqual(s.type, 'tickettoride');
  assert.strictEqual(s.players.length, 3);
  assert.deepStrictEqual(s.players.map((p) => p.score), [0, 0, 0]);
  assert.deepStrictEqual(s.players.map((p) => p.trains), [45, 45, 45]);
  assert.deepStrictEqual(s.players.map((p) => p.color), ['red', 'blue', 'green']);
  assert.strictEqual(s.rules.edition, 'usa');
  assert.strictEqual(s.rules.startingTrains, 45);
  assert.strictEqual(s.rules.route8, false);
  assert.strictEqual(s.rules.trainStations, false);
  assert.strictEqual(s.rules.bonus, 'longest');
  assert.strictEqual(s.finalRound, false);
  assert.ok(!s.over);
  const one = TTR.createGame(['Solo']);
  assert.ok(!one.ok);
  const six = TTR.createGame(['A', 'B', 'C', 'D', 'E', 'F']);
  assert.ok(!six.ok);
});

t('USA route scoring: 1-6 award 1/2/4/7/10/15 and spend that many trains', () => {
  let s = game();
  const table = [[1, 1], [2, 2], [3, 4], [4, 7], [5, 10], [6, 15]];
  let trains = 45;
  let score = 0;
  table.forEach(([len, pts]) => {
    s = must(TTR.claimRoute(s, 0, len));
    trains -= len;
    score += pts;
    assert.strictEqual(s.players[0].trains, trains);
    assert.strictEqual(s.players[0].routePoints, score);
    assert.strictEqual(s.players[0].score, score);
    assert.strictEqual(s.rounds[s.rounds.length - 1].detail.kind, 'route');
    assert.strictEqual(s.rounds[s.rounds.length - 1].detail.length, len);
    assert.strictEqual(s.rounds[s.rounds.length - 1].detail.points, pts);
  });
  const eight = TTR.claimRoute(s, 0, 8);
  assert.ok(!eight.ok);
});

t('Europe enables the 8-car route for +21 and starts 3 unused stations', () => {
  let s = game(['Rand', 'Alex'], { houseRules: { edition: 'europe' } });
  assert.strictEqual(s.rules.edition, 'europe');
  assert.strictEqual(s.rules.route8, true);
  assert.strictEqual(s.rules.trainStations, true);
  assert.strictEqual(s.players[0].unusedStations, 3);
  assert.strictEqual(s.players[0].score, 12);
  s = must(TTR.claimRoute(s, 0, 8));
  assert.strictEqual(s.players[0].trains, 37);
  assert.strictEqual(s.players[0].routePoints, 21);
  assert.strictEqual(s.players[0].score, 33);
});

t('Claiming a route cannot drive trains below zero', () => {
  let s = game(['Rand', 'Alex'], { houseRules: { startingTrains: 35 } });
  s = must(TTR.claimRoute(s, 0, 6));
  s = must(TTR.claimRoute(s, 0, 6));
  s = must(TTR.claimRoute(s, 0, 6));
  s = must(TTR.claimRoute(s, 0, 6));
  s = must(TTR.claimRoute(s, 0, 6));
  assert.strictEqual(s.players[0].trains, 5);
  const blocked = TTR.claimRoute(s, 0, 6);
  assert.ok(!blocked.ok);
  assert.strictEqual(s.players[0].trains, 5);
  s = must(TTR.claimRoute(s, 0, 5));
  assert.strictEqual(s.players[0].trains, 0);
});

t('Final Round callout starts when any player reaches 2 or fewer trains', () => {
  let s = game();
  for (let i = 0; i < 7; i++) s = must(TTR.claimRoute(s, 0, 6));
  assert.strictEqual(s.players[0].trains, 3);
  assert.strictEqual(s.finalRound, false);
  s = must(TTR.claimRoute(s, 0, 1));
  assert.strictEqual(s.players[0].trains, 2);
  assert.strictEqual(s.finalRound, true);
});

t('Destination Tickets add completed values and subtract failed values', () => {
  let s = game();
  s = must(TTR.recordTicket(s, 0, { completed: true, value: 12 }));
  assert.strictEqual(s.players[0].ticketsCompleted, 12);
  assert.strictEqual(s.players[0].score, 12);
  s = must(TTR.recordTicket(s, 0, { completed: false, value: 8 }));
  assert.strictEqual(s.players[0].ticketsFailed, 8);
  assert.strictEqual(s.players[0].score, 4);
  s = must(TTR.recordTicket(s, 1, { completed: true, value: 21 }));
  assert.strictEqual(s.players[1].score, 21);
  const bad = TTR.recordTicket(s, 0, { completed: true, value: 0 });
  assert.ok(!bad.ok);
  const last = s.rounds[s.rounds.length - 1];
  assert.strictEqual(last.detail.kind, 'ticket');
});

t('Europe unused stations score +4 each and stay in 0-3', () => {
  let s = game(['Rand', 'Alex'], { houseRules: { edition: 'europe' } });
  assert.strictEqual(s.players[0].score, 12);
  s = must(TTR.setStations(s, 0, 1));
  assert.strictEqual(s.players[0].unusedStations, 1);
  assert.strictEqual(s.players[0].score, 4);
  s = must(TTR.setStations(s, 0, 0));
  assert.strictEqual(s.players[0].score, 0);
  const over = TTR.setStations(s, 0, 4);
  assert.ok(!over.ok);
  const usa = game();
  const noStations = TTR.setStations(usa, 0, 2);
  assert.ok(!noStations.ok);
});

t('Longest Route +10 and Globetrotter +15 support ties', () => {
  let s = game(['Rand', 'Alex', 'Kim'], { houseRules: { bonus: 'both' } });
  s = must(TTR.toggleBonus(s, 0, 'longest'));
  s = must(TTR.toggleBonus(s, 1, 'longest'));
  assert.strictEqual(s.players[0].longestRoute, true);
  assert.strictEqual(s.players[1].longestRoute, true);
  assert.strictEqual(s.players[0].score, 10);
  assert.strictEqual(s.players[1].score, 10);
  s = must(TTR.toggleBonus(s, 2, 'globetrotter'));
  assert.strictEqual(s.players[2].score, 15);
  s = must(TTR.toggleBonus(s, 0, 'longest'));
  assert.strictEqual(s.players[0].longestRoute, false);
  assert.strictEqual(s.players[0].score, 0);
  const usa = game();
  const noGlobe = TTR.toggleBonus(usa, 0, 'globetrotter');
  assert.ok(!noGlobe.ok);
});

t('Live total is routes + completed tickets - failed tickets + stations + bonus', () => {
  let s = game(['Rand', 'Alex'], { houseRules: { edition: 'europe', bonus: 'both' } });
  s = must(TTR.claimRoute(s, 0, 6));
  s = must(TTR.recordTicket(s, 0, { completed: true, value: 10 }));
  s = must(TTR.recordTicket(s, 0, { completed: false, value: 5 }));
  s = must(TTR.setStations(s, 0, 2));
  s = must(TTR.toggleBonus(s, 0, 'longest'));
  s = must(TTR.toggleBonus(s, 0, 'globetrotter'));
  assert.strictEqual(s.players[0].score, 15 + 10 - 5 + 8 + 10 + 15);
});

t('Undo restores route, ticket, station, and bonus actions', () => {
  let s = game(['Rand', 'Alex'], { houseRules: { edition: 'europe' } });
  const start = JSON.stringify({ trains: s.players.map((p) => p.trains), scores: s.players.map((p) => p.score), rounds: s.rounds.length });
  s = must(TTR.claimRoute(s, 0, 4));
  s = must(TTR.recordTicket(s, 0, { completed: true, value: 9 }));
  s = must(TTR.setStations(s, 0, 1));
  s = must(TTR.toggleBonus(s, 0, 'longest'));
  assert.ok(s.players[0].score !== 12);
  s = must(TTR.undo(s));
  assert.strictEqual(s.players[0].longestRoute, false);
  s = must(TTR.undo(s));
  assert.strictEqual(s.players[0].unusedStations, 3);
  s = must(TTR.undo(s));
  assert.strictEqual(s.players[0].ticketsCompleted, 0);
  s = must(TTR.undo(s));
  assert.strictEqual(JSON.stringify({ trains: s.players.map((p) => p.trains), scores: s.players.map((p) => p.score), rounds: s.rounds.length }), start);
  assert.ok(!TTR.canUndo(s));
});

t('Nordic 40 and custom 35 starting trains apply to every seat', () => {
  const nordic = game(['Rand', 'Alex'], { houseRules: { startingTrains: 40 } });
  assert.deepStrictEqual(nordic.players.map((p) => p.trains), [40, 40]);
  const short = game(['Rand', 'Alex'], { houseRules: { startingTrains: 35, route8: true, trainStations: true, bonus: 'none' } });
  assert.strictEqual(short.rules.startingTrains, 35);
  assert.strictEqual(short.rules.route8, true);
  assert.strictEqual(short.rules.bonus, 'none');
  assert.strictEqual(short.players[0].unusedStations, 3);
});

t('finish emits a History record that record tools and leaderboards can read', () => {
  let s = game(['Rand', 'Alex'], { id: 'ttr1' });
  s = must(TTR.claimRoute(s, 0, 6));
  s = must(TTR.recordTicket(s, 0, { completed: true, value: 10 }));
  s = must(TTR.toggleBonus(s, 0, 'longest'));
  s = must(TTR.claimRoute(s, 1, 3));
  const fin = TTR.finish(s, { force: true });
  assert.ok(fin.ok, fin.error);
  const rec = fin.record;
  assert.strictEqual(rec.type, 'tickettoride');
  assert.strictEqual(rec.game_key, 'tickettoride');
  assert.strictEqual(rec.players[0].score, 35);
  assert.strictEqual(rec.winner, 'Rand');
  rec.rounds.forEach((r) => {
    assert.ok(Array.isArray(r.deltas) && r.deltas.length === 2);
  });
  const d = RT.describeRecord(rec);
  assert.strictEqual(d.gameKey, 'tickettoride');
  assert.deepStrictEqual(d.winnerNames, ['Rand']);
  const edited = RT.recomputeRecord(rec, { players: [{ index: 1, score: 1 }] });
  assert.ok(edited.ok, (edited.errors || []).join());
  const lb = Social.computeGroupLeaderboard([rec], [], { gameType: 'tickettoride' });
  const rows = Array.isArray(lb) ? lb : (lb.rows || lb.leaderboard || []);
  assert.ok(rows.find((r) => /rand/i.test(r.name || r.display_name || '')));
});

t('team mode scores teams, keeps members, and credits every teammate', () => {
  const started = TTR.createGame([
    { name: 'Red Line', members: [{ name: 'Rand', userId: 'u1' }, { name: 'Kim' }] },
    { name: 'Blue Line', members: [{ name: 'Alex' }, { name: 'Sam' }] }
  ], { mode: 'teams' });
  assert.ok(started.ok, started.error);
  let s = started.state;
  assert.strictEqual(s.mode, 'teams');
  assert.deepStrictEqual(s.players.map((p) => p.name), ['Red Line', 'Blue Line']);
  assert.deepStrictEqual(s.players.map((p) => p.color), ['red', 'blue']);
  s = must(TTR.claimRoute(s, 0, 5));
  s = must(TTR.recordTicket(s, 0, { completed: true, value: 11 }));
  s = must(TTR.toggleBonus(s, 0, 'longest'));
  assert.strictEqual(s.players[0].score, 31);
  const fin = TTR.finish(s, { force: true });
  assert.ok(fin.ok, fin.error);
  assert.strictEqual(fin.record.meta.mode, 'teams');
  assert.strictEqual(fin.record.winner, 'Red Line (Rand & Kim)');
  assert.deepStrictEqual(fin.record.players[0].members.map((m) => m.name), ['Rand', 'Kim']);
  assert.strictEqual(fin.record.players[0].members[0].userId, 'u1');
  const d = RT.describeRecord(fin.record);
  assert.strictEqual(d.gameKey, 'tickettoride');
  assert.ok(d.players[0].members && d.players[0].members.length === 2);
  const lb = Social.computeGroupLeaderboard([fin.record], [], { gameType: 'tickettoride' });
  const rows = Array.isArray(lb) ? lb : (lb.rows || lb.leaderboard || []);
  const kim = rows.find((r) => /kim/i.test(r.name || r.display_name || ''));
  assert.ok(kim, 'Kim credited on the team win');
  assert.strictEqual(kim.wins, 1);
});

t('team mode needs 2-3 teams with at least one player each', () => {
  const one = TTR.createGame([
    { name: 'Red Line', members: [{ name: 'Rand' }, { name: 'Kim' }] }
  ], { mode: 'teams' });
  assert.ok(!one.ok);
  const empty = TTR.createGame([
    { name: 'Red Line', members: [{ name: 'Rand' }] },
    { name: 'Blue Line', members: [] }
  ], { mode: 'teams' });
  assert.ok(!empty.ok);
  const three = TTR.createGame([
    { name: 'Red Line', members: [{ name: 'Rand' }] },
    { name: 'Blue Line', members: [{ name: 'Alex' }] },
    { name: 'Green Line', members: [{ name: 'Kim' }] }
  ], { mode: 'teams' });
  assert.ok(three.ok, three.error);
  const four = TTR.createGame([
    { name: 'A', members: [{ name: 'A1' }] },
    { name: 'B', members: [{ name: 'B1' }] },
    { name: 'C', members: [{ name: 'C1' }] },
    { name: 'D', members: [{ name: 'D1' }] }
  ], { mode: 'teams' });
  assert.ok(!four.ok);
});

t('catalog registration: house rules, variations, social meta, record tools', () => {
  assert.strictEqual(Social.GAMES_META.tickettoride.low, false);
  assert.strictEqual(Social.GAMES_META.tickettoride.name, 'Ticket to Ride');
  assert.strictEqual(VC.normalizeGameKey('tickettoride'), 'tickettoride');
  assert.strictEqual(VC.normalizeGameKey('ticket to ride'), 'tickettoride');
  const schema = HR.getRuleSchema('tickettoride');
  const keys = schema.map((f) => f.key).sort();
  assert.deepStrictEqual(keys, ['bonus', 'route8', 'startingTrains', 'trainStations']);
  const defs = HR.getDefaultRules('tickettoride');
  assert.strictEqual(defs.startingTrains, 45);
  assert.strictEqual(defs.route8, false);
  assert.strictEqual(defs.trainStations, false);
  assert.strictEqual(defs.bonus, 'longest');
  assert.strictEqual(RT.GAMES.tickettoride.name, 'Ticket to Ride');
  const vars = VC.getVariationsForGame('tickettoride');
  assert.ok(vars.find((v) => v.key === 'usa_classic' && v.isDefault));
  assert.ok(vars.find((v) => v.key === 'europe'));
});

t('immutable updates: original state is not mutated', () => {
  const s0 = game();
  const snap = JSON.stringify(s0);
  TTR.claimRoute(s0, 0, 3);
  TTR.recordTicket(s0, 1, { completed: false, value: 7 });
  assert.strictEqual(JSON.stringify(s0), snap);
});

t('standings rank the higher Ticket to Ride score first', () => {
  let s = game();
  s = must(TTR.claimRoute(s, 1, 6));
  const st = TTR.standings(s);
  assert.deepStrictEqual(st.map((r) => [r.name, r.score, r.place]), [['Alex', 15, 1], ['Rand', 0, 2]]);
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
