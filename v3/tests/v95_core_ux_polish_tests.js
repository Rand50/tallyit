/* v95 Core usage polish: last night's crew, non-destructive ×, + Name pills,
   install tip gating, update-ready pill, play-again recap action.
   Run: node v3/tests/v95_core_ux_polish_tests.js */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

let pass = 0, fail = 0;
const pending = [];
function t(name, fn) { pending.push([name, fn]); }

const UX = require('../core_ux.js');
const AU = require('../auto_update.js');

t('BUILD, CACHE_NAME, and the built page stamp are v117-nertz-counter-team-edit-2026-12-28', () => {
  assert.match(read('v3/build.py'), /^BUILD = 'v117-nertz-counter-team-edit-2026-12-28'/m);
  assert.match(read('sw.js'), /const CACHE_NAME = 'v117-nertz-counter-team-edit-2026-12-28'/);
  assert.match(read('game_tracker.html'), /content="v117-nertz-counter-team-edit-2026-12-28"/);
});

t('× removes a guest from this setup only and keeps the saved recent name', () => {
  const saved = ['Rand', 'Audrey', 'Mom', 'Dad'];
  const setup = ['Rand', 'Audrey', 'Mom', 'Dad'];
  const next = UX.removeFromSetup({ saved: saved, setup: setup, name: 'Mom' });
  assert.deepStrictEqual(next.saved, ['Rand', 'Audrey', 'Mom', 'Dad']);
  assert.deepStrictEqual(next.setup, ['Rand', 'Audrey', 'Dad']);
  assert.ok(next.saved.indexOf('Mom') >= 0, 'Mom stays in the saved list');
});

t('forgetSavedName is the separate tidy-up path that actually drops a saved name', () => {
  const next = UX.forgetSavedName({ saved: ['Rand', 'Typo', 'Audrey'], setup: ['Rand', 'Audrey'], name: 'Typo' });
  assert.deepStrictEqual(next.saved, ['Rand', 'Audrey']);
  assert.deepStrictEqual(next.setup, ['Rand', 'Audrey']);
});

t('engine × on a setup chip no longer splices the saved players list', () => {
  const eng = read('v3/engine.js');
  const fn = eng.slice(eng.indexOf('function removePlayer'), eng.indexOf('function removePlayer') + 280);
  assert.ok(/deselected\.add/.test(fn), 'removePlayer deselects for this setup');
  assert.ok(!/players\.splice/.test(fn), 'removePlayer must not splice saved names');
  assert.ok(/function forgetSavedPlayer/.test(eng), 'saved names can still be forgotten separately');
});

t("Last night's crew is the most recent logged game's players in order", () => {
  const history = [
    { type: 'flip7', endTime: '2026-12-24T22:00:00.000Z', players: [{ name: 'Rand' }, { name: 'Audrey' }, { name: 'Mom' }, { name: 'Dad' }] },
    { type: 'catan', endTime: '2026-12-20T20:00:00.000Z', players: [{ name: 'Kit' }, { name: 'Sam' }] }
  ];
  assert.deepStrictEqual(UX.lastNightCrew(history), ['Rand', 'Audrey', 'Mom', 'Dad']);
});

t("Last night's crew flattens team seats and keeps first-seen order", () => {
  const history = [{
    type: 'nertz',
    players: [
      { name: 'Aces', partners: [{ name: 'Rand' }, { name: 'Audrey' }] },
      { name: 'Kings', members: [{ name: 'Mom' }, { name: 'Dad' }] }
    ]
  }];
  assert.deepStrictEqual(UX.lastNightCrew(history), ['Rand', 'Audrey', 'Mom', 'Dad']);
});

t("Last night's crew chip is hidden with 0 logged games", () => {
  const view = UX.lastNightCrewView({ history: [], currentNames: [] });
  assert.strictEqual(view.show, false);
  assert.deepStrictEqual(view.names, []);
});

t("Last night's crew chip is hidden when every crew name is already in setup", () => {
  const history = [{ players: [{ name: 'Rand' }, { name: 'Audrey' }] }];
  const view = UX.lastNightCrewView({ history: history, currentNames: ['Audrey', 'Rand'] });
  assert.strictEqual(view.show, false);
});

t("Last night's crew chip shows names and Add all fills missing seats up to max", () => {
  const history = [{ players: [{ name: 'Rand' }, { name: 'Audrey' }, { name: 'Mom' }, { name: 'Dad' }] }];
  const view = UX.lastNightCrewView({ history: history, currentNames: ['Rand'] });
  assert.strictEqual(view.show, true);
  assert.strictEqual(view.label, "LAST NIGHT'S CREW · 1 TAP");
  assert.strictEqual(view.subtitle, 'Rand, Audrey, Mom, Dad');
  assert.strictEqual(view.action, 'Add all');
  const filled = UX.fillLastNightCrew({
    crew: view.names,
    currentNames: ['Rand'],
    maxPlayers: 3
  });
  assert.deepStrictEqual(filled, ['Rand', 'Audrey', 'Mom']);
});

t('+ Name pills list saved guests not currently in setup, and adding one hides that pill', () => {
  const pills = UX.recentNamePills({
    saved: ['Rand', 'Audrey', 'Mom', 'Dad'],
    currentNames: ['Rand', 'Audrey']
  });
  assert.deepStrictEqual(pills, ['Mom', 'Dad']);
  const after = UX.addRecentName({
    saved: ['Rand', 'Audrey', 'Mom', 'Dad'],
    setup: ['Rand', 'Audrey'],
    name: 'Mom',
    maxPlayers: 6
  });
  assert.deepStrictEqual(after.setup, ['Rand', 'Audrey', 'Mom']);
  assert.deepStrictEqual(UX.recentNamePills({ saved: after.saved, currentNames: after.setup }), ['Dad']);
});

t('+ Name add respects the game max player limit', () => {
  const after = UX.addRecentName({
    saved: ['A', 'B', 'C'],
    setup: ['A', 'B'],
    name: 'C',
    maxPlayers: 2
  });
  assert.deepStrictEqual(after.setup, ['A', 'B']);
  assert.strictEqual(after.blocked, true);
});

t('install tip stays hidden in standalone, with 0 games, or after dismiss', () => {
  assert.strictEqual(UX.shouldShowInstallTip({ standalone: true, gamesLogged: 2, dismissed: false }), false);
  assert.strictEqual(UX.shouldShowInstallTip({ displayModeStandalone: true, gamesLogged: 2, dismissed: false }), false);
  assert.strictEqual(UX.shouldShowInstallTip({ standalone: false, gamesLogged: 0, dismissed: false }), false);
  assert.strictEqual(UX.shouldShowInstallTip({ standalone: false, gamesLogged: 1, dismissed: true }), false);
  assert.strictEqual(UX.shouldShowInstallTip({ standalone: false, gamesLogged: 1, dismissed: false, view: 'view-new', setupStep: 'choose' }), true);
  assert.strictEqual(UX.shouldShowInstallTip({ standalone: false, gamesLogged: 1, dismissed: false, view: 'view-active' }), false);
});

t('install tip copy is iOS steps or an Android install action, with no box art', () => {
  const ios = UX.installTipCopy({ ios: true, canPrompt: false });
  assert.strictEqual(ios.title, 'Keep TallyIt on your Home Screen');
  assert.deepStrictEqual(ios.steps, [
    'Tap Share at the bottom of Safari',
    'Choose Add to Home Screen',
    'Tap Add'
  ]);
  assert.strictEqual(ios.installLabel, '');
  const android = UX.installTipCopy({ ios: false, canPrompt: true });
  assert.ok(android.footnote && /Android Chrome/.test(android.footnote));
  const src = read('v3/install_tip.js') + read('v3/core_ux.js');
  assert.ok(!/box-art|flip7\.jpg|nertz\.png|assets\/games/.test(src));
  assert.ok(/tt-install-tip-title/.test(read('v3/install_tip.js')));
  assert.ok(/#f6f1e7/.test(read('v3/install_tip.js')));
});

t('update pill shows when auto-reload is deferred mid-game, in setup, or by the guard', () => {
  assert.strictEqual(AU.shouldShowUpdatePill({ pending: true, reason: 'game-in-play', dismissed: false }), true);
  assert.strictEqual(AU.shouldShowUpdatePill({ pending: true, reason: 'game-setup', dismissed: false }), true);
  assert.strictEqual(AU.shouldShowUpdatePill({ pending: true, reason: 'guard', dismissed: false }), true);
  assert.strictEqual(AU.shouldShowUpdatePill({ pending: true, reason: 'idle', dismissed: false }), true);
  assert.strictEqual(AU.shouldShowUpdatePill({ pending: true, reason: 'awaiting-user', dismissed: false }), true);
  assert.strictEqual(AU.shouldShowUpdatePill({ pending: false, reason: 'game-in-play', dismissed: false }), false);
  assert.strictEqual(AU.shouldShowUpdatePill({ pending: true, reason: 'game-in-play', dismissed: true }), false);
  assert.strictEqual(AU.updatePillLabel(), 'New version ready');
  assert.strictEqual(AU.updatePillRefreshLabel(), 'Refresh');
});

t('controller: mid-game defers and reports a pill-worthy pending state; applyNow reloads', async () => {
  const clock = { t: 1000000 };
  const store = { m: {}, getItem(k) { return k in this.m ? this.m[k] : null; }, setItem(k, v) { this.m[k] = String(v); } };
  const log = { reloads: 0, changes: [] };
  const snap = {
    visible: true, online: true, ready: true, view: 'view-active', setupStep: '', overlay: false,
    editing: false, unsavedText: false, authUrl: false, pendingSync: 0, parkedGames: 0, sinceInteractionMs: 60000
  };
  const c = AU.createController({
    now: () => clock.t, snapshot: () => snap, reload: () => { log.reloads++; }, storage: store,
    pageBuild: 'old', hadController: true, askWorkerBuild: async () => 'new', updateRegistration: async () => {},
    setInterval: () => 1, clearInterval: () => {}, onChange: (s) => log.changes.push(s)
  });
  await c.check(true);
  assert.strictEqual(log.reloads, 0);
  assert.strictEqual(c.state.pending, true);
  assert.strictEqual(AU.shouldShowUpdatePill({ pending: c.state.pending, reason: c.state.reason, dismissed: false }), true);
  assert.strictEqual(c.applyNow(), 'reloaded');
  assert.strictEqual(log.reloads, 1);
});

t('Game logged recap sheet includes Play again with this crew and keeps 22px poster spacing', () => {
  const js = read('v3/share_recap.js');
  const css = read('v3/share_recap.css');
  assert.ok(/Play again with this crew/.test(js));
  assert.ok(/data-v58="play-again"/.test(js));
  assert.ok(/TallyItRematch/.test(js));
  assert.match(css, /\.v58-recap-actions\s*\{[^}]*margin-top:\s*22px/);
  assert.ok(/is-logged/.test(js));
});

t('Game Setup markup has a last-night crew host and recent-name pills host', () => {
  const shell = read('v3/shell.html');
  assert.ok(/id="setup-last-night"/.test(shell));
  assert.ok(/id="setup-recent-pills"/.test(shell));
  const chipsAt = shell.indexOf('id="player-chips"');
  const crewAt = shell.indexOf('id="setup-last-night"');
  const pillsAt = shell.indexOf('id="setup-recent-pills"');
  const addAt = shell.indexOf('id="new-player-name"');
  assert.ok(chipsAt > 0 && crewAt > chipsAt, 'crew card sits below seated chips');
  assert.ok(pillsAt > crewAt, 'recent pills sit below the crew card');
  assert.ok(addAt > pillsAt, 'Add a player stays below recent pills');
});

t('fresh Game Setup unseats saved guests so crew and + Name pills can show', () => {
  const plan = UX.freshSetupGuests({ saved: ['Rand', 'Audrey', 'Mom', 'Dad'], selfName: 'Rand' });
  assert.deepStrictEqual(plan.seatedGuests, []);
  assert.deepStrictEqual(plan.unseatedGuests, ['Audrey', 'Mom', 'Dad']);
  const eng = read('v3/engine.js');
  assert.ok(/function unseatGuestsForFreshSetup/.test(eng));
  assert.ok(/unseatGuestsForFreshSetup\(\)/.test(eng));
});

t('setup extras CSS uses the approved teal crew card and dashed recent pills', () => {
  const css = read('v3/core_ux.js');
  assert.ok(/LAST NIGHT'S CREW/.test(css) || /LAST NIGHT/.test(read('v3/core_ux.js')));
  assert.ok(/#e6f3f0/.test(css));
  assert.ok(/#1d6f67/.test(css));
  assert.ok(/dashed/.test(css));
  assert.ok(/RECENT PLAYERS/.test(css) || /tt-recent-label/.test(css));
  assert.ok(/#setup-screen\{padding-bottom:\s*8px\}/.test(css));
});

(async () => {
  for (const [name, fn] of pending) {
    try { await fn(); pass++; console.log('PASS', name); }
    catch (e) { fail++; console.log('FAIL', name, '-', e && e.message); }
  }
  console.log(fail ? fail + ' FAILED, ' + pass + ' passed' : 'ALL PASSED (' + pass + ')');
  process.exit(fail ? 1 : 0);
})();
