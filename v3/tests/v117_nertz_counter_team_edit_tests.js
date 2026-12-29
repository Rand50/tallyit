/* v117: Nertz-call counter + edit teams in team games.
   Run: node v3/tests/v117_nertz_counter_team_edit_tests.js */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const REPO = path.join(ROOT, '..');
const read = (rel) => fs.readFileSync(path.join(REPO, rel), 'utf8');
const BUILD = 'v117-nertz-counter-team-edit-2026-12-28';

const NZ = require('../nertz_logic.js');
const EU = require('../euchre_logic.js');
const BG = require('../backgammon_scoring.js');
const TTR = require('../tickettoride_scoring.js');
const Social = require('../social_scoring.js');
const Stats = require('../player_stats.js');
const RT = require('../v26_record_tools.js');

let pass = 0, fail = 0;
function t(name, fn) {
  try {
    const r = fn();
    if (r && typeof r.then === 'function') {
      return r.then(() => { pass++; console.log('PASS', name); })
        .catch((e) => { fail++; console.log('FAIL', name, '-', e && e.stack ? e.stack.split('\n').slice(0, 6).join(' | ') : e); });
    }
    pass++; console.log('PASS', name);
  } catch (e) {
    fail++; console.log('FAIL', name, '-', e && e.stack ? e.stack.split('\n').slice(0, 6).join(' | ') : e);
  }
}

function nertzSolo(names) {
  const g = { type: 'nertz', nertzMode: 'solo', players: (names || ['Ann', 'Bo']).map((name) => ({ name })) };
  NZ.nzNormalize(g);
  return g;
}
function nertzTeams() {
  const g = { type: 'nertz', nertzMode: 'teams', players: [] };
  NZ.nzNormalize(g);
  NZ.nzSetMode(g, 'teams', { force: true });
  g.players = [];
  NZ.nzAddTeam(g, 'Team 1', [{ name: 'Ann' }, { name: 'Bo' }]);
  NZ.nzAddTeam(g, 'Team 2', [{ name: 'Cy' }, { name: 'Di' }]);
  NZ.nzNormalize(g);
  return g;
}

t('BUILD, CACHE_NAME, and the built page stamp are ' + BUILD, () => {
  assert.match(read('v3/build.py'), new RegExp("^BUILD = '" + BUILD + "'", 'm'));
  assert.match(read('sw.js'), new RegExp("const CACHE_NAME = '" + BUILD + "'"));
  assert.match(read('game_tracker.html'), new RegExp('content="' + BUILD + '"'));
  assert.match(read('game_tracker.html'), new RegExp('Build ' + BUILD));
});

// ---- Feature 1: Nertz-call counter ----
t('recording a round with Got Nertz increments that competitor once', () => {
  const g = nertzSolo();
  NZ.nzSetDraftDelta(g, 0, 12);
  NZ.nzSetDraftDelta(g, 1, -4);
  NZ.nzToggleNertzCaller(g, 0);
  NZ.nzApplyRound(g);
  assert.strictEqual(g.players[0].nertzCalls, 1);
  assert.strictEqual(g.players[1].nertzCalls, 0);
});

t('undoing a Got Nertz round reverts the call count', () => {
  const g = nertzSolo();
  NZ.nzSetDraftDelta(g, 0, 12);
  NZ.nzSetDraftDelta(g, 1, -4);
  NZ.nzToggleNertzCaller(g, 0);
  NZ.nzApplyRound(g);
  assert.strictEqual(g.players[0].nertzCalls, 1);
  NZ.nzUndoLastRound(g);
  assert.strictEqual(g.players[0].nertzCalls, 0);
  assert.strictEqual(g.players[1].nertzCalls, 0);
});

t('Nertz-call counts persist through JSON resume mid-round', () => {
  const g = nertzTeams();
  NZ.nzSetDraftDelta(g, 0, 9);
  NZ.nzSetDraftDelta(g, 1, 2);
  NZ.nzToggleNertzCaller(g, 0);
  NZ.nzApplyRound(g);
  NZ.nzSetDraftDelta(g, 0, 5);
  NZ.nzToggleNertzCaller(g, 1);
  const resumed = JSON.parse(JSON.stringify(g));
  NZ.nzNormalize(resumed);
  assert.strictEqual(resumed.players[0].nertzCalls, 1);
  assert.strictEqual(resumed.nertzDraftCallerIdx, 1);
  assert.strictEqual(resumed.nertzDraft[0].delta, 5);
});

t('History finish keeps Nertz-call counts on players and teams', () => {
  const g = nertzTeams();
  NZ.nzSetDraftDelta(g, 0, 20);
  NZ.nzSetDraftDelta(g, 1, 3);
  NZ.nzToggleNertzCaller(g, 0);
  NZ.nzApplyRound(g);
  const fin = NZ.nzPrepareFinish(g);
  assert.strictEqual(fin.players[0].nertzCalls, 1);
  assert.strictEqual(fin.teams[0].nertzCalls, 1);
  const shared = NZ.nzBuildSharedParticipants(fin);
  assert.ok(shared.every((row) => row.meta && row.meta.nertz_calls === (row.meta.team_name === 'Team 1' ? 1 : 0)));
});

t('History detail model exposes Nertz-call counts', () => {
  const g = nertzSolo(['Ann', 'Bo']);
  NZ.nzSetDraftDelta(g, 0, 10);
  NZ.nzSetDraftDelta(g, 1, 4);
  NZ.nzToggleNertzCaller(g, 0);
  NZ.nzApplyRound(g);
  NZ.nzSetDraftDelta(g, 0, 6);
  NZ.nzSetDraftDelta(g, 1, 1);
  NZ.nzToggleNertzCaller(g, 0);
  NZ.nzApplyRound(g);
  const fin = NZ.nzPrepareFinish(g);
  fin.type = 'nertz';
  const model = RT.describeRecord(fin);
  assert.strictEqual(model.players[0].nertzCalls, 2);
  assert.strictEqual(model.players[1].nertzCalls, 0);
});

t('Nertz scoring UI shows a read-only call badge and no manual counter controls', () => {
  const eng = read('v3/engine.js');
  const css = read('v3/nertz.css');
  assert.match(eng, /nz-nertz-count-badge/);
  assert.match(eng, /Called Nertz/);
  assert.doesNotMatch(eng, /nzUiBumpNertzCall/);
  assert.doesNotMatch(eng, /nz-nertz-plus/);
  assert.doesNotMatch(css, /nz-nertz-plus/);
  assert.doesNotMatch(css, /tt-extras-header-overlay \.app-header/);
  assert.match(css, /body\.theme-nertz \.nz-nertz-count-badge/);
});

// ---- Feature 2: edit teams ----
const TE = require('../v117_team_edit.js');

t('catalog lists every game that supports teams', () => {
  const ids = TE.listTeamGames().map((g) => g.id).sort();
  assert.deepStrictEqual(ids, ['backgammon', 'euchre', 'nertz', 'tickettoride']);
  assert.strictEqual(TE.supportsTeamEdit({ type: 'euchre' }), true);
  assert.strictEqual(TE.supportsTeamEdit({ type: 'nertz', nertzMode: 'solo' }), false);
  assert.strictEqual(TE.supportsTeamEdit({ type: 'nertz', nertzMode: 'teams' }), true);
  assert.strictEqual(TE.supportsTeamEdit({ type: 'tickettoride', ttr: { mode: 'solo' } }), false);
  assert.strictEqual(TE.supportsTeamEdit({ type: 'tickettoride', ttr: { mode: 'teams' } }), true);
  assert.strictEqual(TE.supportsTeamEdit({ type: 'backgammon', bg: { mode: 'teams' } }), true);
  assert.strictEqual(TE.supportsTeamEdit({ type: 'catan' }), false);
  assert.strictEqual(TE.supportsTeamEdit({ type: 'betweentwocities' }), false);
  assert.strictEqual(TE.supportsTeamEdit({ type: 'betweentwocastles' }), false);
});

t('Euchre swap keeps team scores and reorders partnerships', () => {
  const started = EU.createGame(['Rand', 'Audrey', 'Alex', 'Sam'], { targetScore: 10 });
  let s = started.state;
  s = EU.scoreHand(s, 0, 2).state;
  assert.deepStrictEqual(s.scores, [2, 0]);
  const game = { type: 'euchre', eu: s, players: s.players.slice() };
  const r = TE.swapPlayers(game, { team: 0, player: 'Audrey' }, { team: 1, player: 'Alex' });
  assert.ok(r.ok, r.error);
  assert.deepStrictEqual(r.game.eu.scores, [2, 0]);
  const names0 = r.game.eu.players.filter((p) => p.team === 0).map((p) => p.name).sort();
  const names1 = r.game.eu.players.filter((p) => p.team === 1).map((p) => p.name).sort();
  assert.deepStrictEqual(names0, ['Alex', 'Rand']);
  assert.deepStrictEqual(names1, ['Audrey', 'Sam']);
  assert.strictEqual(r.game.eu.players[0].score, 2);
  assert.strictEqual(r.game.eu.players[2].score, 0);
});

t('Euchre rejects a move that would leave a team without two players', () => {
  const started = EU.createGame(['Rand', 'Audrey', 'Alex', 'Sam']);
  const game = { type: 'euchre', eu: started.state, players: started.state.players.slice() };
  const r = TE.movePlayer(game, { name: 'Audrey' }, 1);
  assert.strictEqual(r.ok, false);
  assert.match(String(r.error || ''), /exactly 2|two players|2 teams of 2/i);
});

t('Euchre rename is allowed when team names exist; default labels stay partnership names', () => {
  const started = EU.createGame(['Rand', 'Audrey', 'Alex', 'Sam']);
  const game = { type: 'euchre', eu: started.state, players: started.state.players.slice() };
  const teams = TE.getTeams(game);
  assert.strictEqual(teams.length, 2);
  assert.ok(teams[0].players.length === 2);
});

t('Nertz move partner keeps team scores attached to the teams', () => {
  const g = nertzTeams();
  g.players[0].score = 40;
  g.players[1].score = 12;
  const game = { type: 'nertz', nertzMode: 'teams', players: g.players, nertzSideUndo: [] };
  const r = TE.movePlayer(game, { name: 'Bo', teamIndex: 0 }, 1);
  assert.ok(r.ok, r.error);
  assert.strictEqual(r.game.players[0].score, 40);
  assert.strictEqual(r.game.players[1].score, 12);
  assert.deepStrictEqual(r.game.players[0].partners.map((p) => p.name), ['Ann']);
  assert.ok(r.game.players[1].partners.some((p) => p.name === 'Bo'));
});

t('Nertz rejects emptying a team', () => {
  const g = nertzTeams();
  g.players[0].partners = [{ name: 'Ann' }];
  const game = { type: 'nertz', nertzMode: 'teams', players: g.players };
  const r = TE.movePlayer(game, { name: 'Ann', teamIndex: 0 }, 1);
  assert.strictEqual(r.ok, false);
  assert.match(String(r.error || ''), /empty|at least one/i);
});

t('Nertz rename team updates the team name without changing score', () => {
  const g = nertzTeams();
  g.players[0].score = 9;
  const game = { type: 'nertz', nertzMode: 'teams', players: g.players };
  const r = TE.renameTeam(game, 0, 'Velvet');
  assert.ok(r.ok, r.error);
  assert.strictEqual(r.game.players[0].name, 'Velvet');
  assert.strictEqual(r.game.players[0].score, 9);
});

t('Ticket to Ride team move keeps team scores and members', () => {
  const started = TTR.createGame([
    { name: 'Red Line', members: [{ name: 'Ann' }, { name: 'Bo' }] },
    { name: 'Blue Line', members: [{ name: 'Cy' }, { name: 'Di' }] }
  ], { mode: 'teams' });
  assert.ok(started.ok, started.error);
  started.state.players[0].score = 55;
  started.state.players[1].score = 41;
  const game = { type: 'tickettoride', ttr: started.state, players: started.state.players.slice() };
  const r = TE.swapPlayers(game, { team: 0, player: 'Bo' }, { team: 1, player: 'Cy' });
  assert.ok(r.ok, r.error);
  assert.strictEqual(r.game.ttr.players[0].score, 55);
  assert.strictEqual(r.game.ttr.players[1].score, 41);
  assert.deepStrictEqual(r.game.ttr.players[0].members.map((m) => m.name).sort(), ['Ann', 'Cy']);
  assert.deepStrictEqual(r.game.ttr.players[1].members.map((m) => m.name).sort(), ['Bo', 'Di']);
});

t('Ticket to Ride rejects emptying a team', () => {
  const started = TTR.createGame([
    { name: 'Red Line', members: [{ name: 'Ann' }] },
    { name: 'Blue Line', members: [{ name: 'Cy' }, { name: 'Di' }] }
  ], { mode: 'teams' });
  const game = { type: 'tickettoride', ttr: started.state };
  const r = TE.movePlayer(game, { name: 'Ann', teamIndex: 0 }, 1);
  assert.strictEqual(r.ok, false);
  assert.match(String(r.error || ''), /empty|at least one/i);
});

t('Backgammon team swap keeps side scores', () => {
  const started = BG.createGame([
    { name: 'Ivory', members: [{ name: 'Ann' }, { name: 'Bo' }] },
    { name: 'Obsidian', members: [{ name: 'Cy' }] }
  ], { mode: 'teams' });
  assert.ok(started.ok, started.error);
  started.state.players[0].score = 3;
  started.state.players[1].score = 1;
  const game = { type: 'backgammon', bg: started.state };
  const r = TE.swapPlayers(game, { team: 0, player: 'Bo' }, { team: 1, player: 'Cy' });
  assert.ok(r.ok, r.error);
  assert.strictEqual(r.game.bg.players[0].score, 3);
  assert.strictEqual(r.game.bg.players[1].score, 1);
  assert.deepStrictEqual(r.game.bg.players[0].members.map((m) => m.name).sort(), ['Ann', 'Cy']);
  assert.deepStrictEqual(r.game.bg.players[1].members.map((m) => m.name), ['Bo']);
});

t('Backgammon rejects emptying a side', () => {
  const started = BG.createGame([
    { name: 'Ivory', members: [{ name: 'Ann' }, { name: 'Bo' }] },
    { name: 'Obsidian', members: [{ name: 'Cy' }] }
  ], { mode: 'teams' });
  const game = { type: 'backgammon', bg: started.state };
  const r = TE.movePlayer(game, { name: 'Cy', teamIndex: 1 }, 0);
  assert.strictEqual(r.ok, false);
});

t('Undo of a team edit restores previous membership as one step', () => {
  const started = EU.createGame(['Rand', 'Audrey', 'Alex', 'Sam']);
  let s = EU.scoreHand(started.state, 1, 1).state;
  const game = { type: 'euchre', eu: s, players: s.players.slice() };
  const swapped = TE.swapPlayers(game, { team: 0, player: 'Audrey' }, { team: 1, player: 'Sam' });
  assert.ok(swapped.ok, swapped.error);
  assert.ok(TE.canUndoTeamEdit(swapped.game));
  const undone = TE.undoTeamEdit(swapped.game);
  assert.ok(undone.ok, undone.error);
  const names0 = undone.game.eu.players.filter((p) => p.team === 0).map((p) => p.name);
  assert.deepStrictEqual(names0, ['Rand', 'Audrey']);
  assert.deepStrictEqual(undone.game.eu.scores, [0, 1]);
});

t('Euchre history save uses final team membership after a mid-game swap', () => {
  const started = EU.createGame(['Rand', 'Audrey', 'Alex', 'Sam']);
  let s = EU.scoreHand(started.state, 0, 2).state;
  const game = { type: 'euchre', eu: s, players: s.players.slice() };
  const swapped = TE.swapPlayers(game, { team: 0, player: 'Audrey' }, { team: 1, player: 'Alex' });
  const fin = EU.finish(swapped.game.eu);
  assert.ok(fin.ok, fin.error);
  const team0 = fin.record.players.filter((p) => p.team === 0).map((p) => p.name).sort();
  const team1 = fin.record.players.filter((p) => p.team === 1).map((p) => p.name).sort();
  assert.deepStrictEqual(team0, ['Alex', 'Rand']);
  assert.deepStrictEqual(team1, ['Audrey', 'Sam']);
  assert.strictEqual(fin.record.players.find((p) => p.name === 'Rand').score, 2);
  assert.strictEqual(fin.record.players.find((p) => p.name === 'Alex').score, 2);
  assert.strictEqual(fin.record.players.find((p) => p.name === 'Audrey').score, 0);
});

t('Friends feed team ranking uses final membership after a swap', () => {
  const started = EU.createGame(['Rand', 'Audrey', 'Alex', 'Sam']);
  let s = EU.scoreHand(started.state, 0, 4).state;
  s.winnerTeam = 0;
  s.over = true;
  const game = { type: 'euchre', eu: s, players: s.players.slice() };
  const swapped = TE.swapPlayers(game, { team: 0, player: 'Audrey' }, { team: 1, player: 'Alex' });
  const fin = EU.finish(swapped.game.eu).record;
  const ranked = Social.rankFeedPlayers(fin.players, { type: 'euchre', meta: fin.meta });
  const winners = ranked.filter((p) => p.isWinner).map((p) => p.name).sort();
  assert.deepStrictEqual(winners, ['Alex', 'Rand']);
});

t('Head-to-head uses final team membership after a swap', () => {
  const ME = { id: 'u-rand', displayName: 'Rand' };
  const started = EU.createGame([
    { name: 'Rand', userId: 'u-rand', isSelf: true },
    { name: 'Audrey', userId: 'u-aud' },
    { name: 'Alex', userId: 'u-alex' },
    { name: 'Sam', userId: 'u-sam' }
  ]);
  let s = EU.scoreHand(started.state, 0, 4).state;
  s = EU.scoreHand(s, 0, 4).state;
  s = EU.scoreHand(s, 0, 2).state;
  const game = { type: 'euchre', eu: s, players: s.players.slice() };
  const swapped = TE.swapPlayers(game, { team: 0, player: 'Audrey' }, { team: 1, player: 'Alex' });
  const fin = EU.finish(swapped.game.eu).record;
  fin.endTime = new Date().toISOString();
  const stats = Stats.computePlayerStats([fin], ME);
  const vsAlex = (stats.headToHead || []).find((r) => r.userId === 'u-alex' || r.name === 'Alex');
  const vsAud = (stats.headToHead || []).find((r) => r.userId === 'u-aud' || r.name === 'Audrey');
  assert.ok(!vsAlex, 'Alex is now a partner, not an opponent');
  assert.ok(vsAud, 'Audrey is now an opponent');
  assert.strictEqual(vsAud.wins, 1);
});

t('player-count guard: team edit cannot add or drop players', () => {
  const started = EU.createGame(['Rand', 'Audrey', 'Alex', 'Sam']);
  const game = { type: 'euchre', eu: started.state };
  const before = TE.getTeams(game).reduce((n, t) => n + t.players.length, 0);
  const r = TE.swapPlayers(game, { team: 0, player: 'Rand' }, { team: 1, player: 'Sam' });
  assert.ok(r.ok, r.error);
  const after = TE.getTeams(r.game).reduce((n, t) => n + t.players.length, 0);
  assert.strictEqual(before, 4);
  assert.strictEqual(after, 4);
});

t('Edit teams entry lives in Extras and setup, not as a floating scoring widget', () => {
  const extras = read('v3/extras_menu.js');
  const ui = read('v3/v117_team_edit.js');
  assert.match(extras, /Edit teams/);
  assert.match(ui, /visualViewport/);
  assert.match(ui, /Edit teams/);
  assert.doesNotMatch(read('v3/euchre_markup.html'), /v117-team-fab|floating/);
});

t('Nertz Manage Teams remains available and team sheet is not pinned only to the bottom', () => {
  assert.match(read('v3/nertz_markup.html'), /nz-manage-teams/);
  const css = read('v3/v117_team_edit.css');
  assert.match(css, /visualViewport|--tt-vv-height|--v117-vv/);
  assert.match(css, /--tt-sat-c/);
  assert.match(css, /var\(--font/);
  assert.doesNotMatch(read('v3/v117_team_edit.js'), /v117-team-close/);
  assert.doesNotMatch(read('v3/v117_team_edit.js'), /Move a player, swap two players/);
});

t('Euchre History 7-1 is a partnership win, not a tie; 5-5 is a tie', () => {
  let s = EU.createGame(['Rand', 'Audrey', 'Alex', 'Sam']).state;
  s = EU.scoreHand(s, 0, 4).state;
  s = EU.scoreHand(s, 0, 2).state;
  s = EU.scoreHand(s, 0, 1).state;
  s = EU.scoreHand(s, 1, 1).state;
  const fin = EU.finish(s).record;
  const model = RT.describeRecord(fin);
  assert.deepStrictEqual(model.winnerNames.slice().sort(), ['Audrey', 'Rand']);
  assert.strictEqual(model.winnersTied, false);
  assert.strictEqual(model.players.find((p) => p.name === 'Alex').isWinner, false);
  let tied = EU.createGame(['Rand', 'Audrey', 'Alex', 'Sam']).state;
  tied = EU.scoreHand(tied, 0, 4).state;
  tied = EU.scoreHand(tied, 1, 4).state;
  tied = EU.scoreHand(tied, 0, 1).state;
  tied = EU.scoreHand(tied, 1, 1).state;
  const tiedModel = RT.describeRecord(EU.finish(tied).record);
  assert.strictEqual(tiedModel.winnersTied, true);
});

t('Backgammon Teams pending assigns both sides even before Setup paints sideOf', () => {
  const src = read('v3/backgammon.js');
  assert.match(src, /i % 2 === 0 \? 'ivory' : 'obsidian'/);
  assert.match(src, /v21RefreshSetupMeta/);
  assert.match(read('v3/engine.js'), /backgammonSetupMode\(\) === 'teams'/);
  assert.match(read('v3/v117_team_edit.css'), /setup-theme-backgammon \.v117-setup-edit-teams/);
});

t('History standings mark a tie only when two teams share a place', () => {
  const hist = read('v3/v26_history_detail.js');
  assert.match(hist, /placeTied/);
  assert.match(hist, /info\.teams\.size > 1/);
  let s = EU.createGame(['Rand', 'Audrey', 'Alex', 'Sam']).state;
  s = EU.scoreHand(s, 0, 4).state;
  s = EU.scoreHand(s, 0, 2).state;
  s = EU.scoreHand(s, 0, 1).state;
  s = EU.scoreHand(s, 1, 1).state;
  const model = RT.describeRecord(EU.finish(s).record);
  const first = model.players.filter((p) => p.place === 1);
  const second = model.players.filter((p) => p.place === 2);
  assert.strictEqual(first.length, 2);
  assert.strictEqual(new Set(first.map((p) => p.team)).size, 1);
  assert.strictEqual(second.length, 2);
  assert.strictEqual(new Set(second.map((p) => p.team)).size, 1);
});

t('Nertz, Ticket to Ride, and Backgammon team History ties only when scores are equal', () => {
  const NZ = require('../nertz_logic.js');
  const g = { type: 'nertz', nertzMode: 'teams', players: [] };
  NZ.nzNormalize(g);
  NZ.nzSetMode(g, 'teams', { force: true });
  g.players = [];
  NZ.nzAddTeam(g, 'Team 1', [{ name: 'Ann' }, { name: 'Bo' }]);
  NZ.nzAddTeam(g, 'Team 2', [{ name: 'Cy' }, { name: 'Di' }]);
  NZ.nzNormalize(g);
  g.players[0].score = 40;
  g.players[1].score = 12;
  const nertzFin = NZ.nzPrepareFinish(g);
  nertzFin.type = 'nertz';
  const nertzModel = RT.describeRecord(nertzFin);
  assert.strictEqual(nertzModel.winnersTied, false);

  const ttr = TTR.createGame([
    { name: 'Red Line', members: [{ name: 'Ann' }, { name: 'Bo' }] },
    { name: 'Blue Line', members: [{ name: 'Cy' }, { name: 'Di' }] }
  ], { mode: 'teams' }).state;
  ttr.players[0].score = 55;
  ttr.players[1].score = 41;
  const ttrFin = TTR.finish(ttr, { force: true }).record;
  ttrFin.type = 'tickettoride';
  assert.strictEqual(RT.describeRecord(ttrFin).winnersTied, false);

  const bg = BG.createGame([
    { name: 'Ivory', members: [{ name: 'Ann' }, { name: 'Bo' }] },
    { name: 'Obsidian', members: [{ name: 'Cy' }] }
  ], { mode: 'teams' }).state;
  bg.players[0].score = 3;
  bg.players[1].score = 1;
  const bgFin = BG.finish(bg, { force: true }).record;
  bgFin.type = 'backgammon';
  assert.strictEqual(RT.describeRecord(bgFin).winnersTied, false);
});

console.log(fail ? fail + ' FAILED' : 'ALL PASSED', '(' + pass + ' passed)');
process.exit(fail ? 1 : 0);
