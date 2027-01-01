/* v120 optional fixes: S1–S2, S5–S14, recap AA gold, CI glob, build stamp.
   Run: node v3/tests/v120_optional_fixes_tests.js */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const BUILD = 'v126-nertz-signtoggle-2027-01-01';

const UX = require('../core_ux.js');
const R = require('../share_recap.js');
const HR = require('../house_rules.js');
const VC = require('../variations_catalog.js');
const BTC = require('../betweentwocastles_logic.js');
const S = require('../setup_seating.js');
const EU = require('../euchre_logic.js');
const RT = require('../v26_record_tools.js');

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

t('S2 dock says Finish; Euchre win bar and target-win banner say Finish and save', () => {
  const dock = read('v3/v262_controls_markup.html');
  assert.match(dock, /<span class="v262-lbl">Finish<\/span>/);
  assert.doesNotMatch(dock, /<span class="v262-lbl">Finish and save<\/span>/);
  assert.doesNotMatch(dock, /<span class="v262-lbl">Log<\/span>/);
  assert.match(dock, /aria-label="Finish and save this game to History"/);
  assert.match(read('v3/euchre_markup.html'), /id="eu-btn-log">Finish and save</);
  assert.match(read('v3/v114_p0_scoring.js'), /id="v114-win-log">Finish and save</);
  assert.match(read('v3/aeonsend_ui.js'), /Tap Finish below/);
  assert.match(read('v3/backgammon.js'), /Finish the game from the dock/);
  assert.match(read('docs/DESIGN_GUIDE.md'), /Undo \| Pause \| Finish \| Delete/);
});

t('S2 save sheet and save-game copy say Finish and save, not Log', () => {
  assert.match(read('v3/v28_sweep.js'), /Finish and save ' \+ gameName\(g\) \+ '\?'/);
  assert.doesNotMatch(read('v3/v28_sweep.js'), /Log ' \+ gameName\(g\) \+ ' to History\?'/);
  assert.match(read('v3/v21_flow_markup.html'), /Finish and save this game\?/);
  assert.match(read('v3/ftu_simplicity.js'), /save this game/);
  assert.doesNotMatch(read('v3/ftu_simplicity.js'), /log this game/);
  assert.doesNotMatch(read('v3/v21_flow_markup.html'), /log this game/);
  assert.match(read('v3/v30_notes.js'), /Saved, but not posted/);
  assert.doesNotMatch(read('v3/v30_notes.js'), /Logged, but not posted/);
  assert.match(read('v3/share_recap.js'), /Game saved/);
  assert.match(read('v3/player_stats.js'), /Save your first game/);
  assert.match(read('v3/v30_notes.css'), /\.v30-ls \.v21-log-zero-warn[\s\S]*color:\s*var\(--ls-ink/);
  assert.match(read('v3/v28_sweep.css'), /#v262-ctl \.v262-log \{ flex: 1\.15 1 0 !important; padding: 0 6px !important; gap: 4px !important; \}/);
  assert.doesNotMatch(read('v3/v28_sweep.css'), /v262-log \.v262-ico[\s\S]*display:\s*none/);
});

t('S5 Rummikub Points Up is labeled Lowest wins', () => {
  const markup = read('v3/rummikub_markup.html');
  assert.match(markup, /Points Up/);
  assert.match(markup, /Lowest wins/);
  assert.match(read('v3/rummikub.css'), /rk-low-note/);
  assert.match(read('v3/engine.js'), /Lowest wins/);
});

t('S6 landing and sign-in say signing in is needed to play and save', () => {
  const line = 'Sign in to start a game and keep your scores';
  assert.match(read('v3/site/index.html'), new RegExp(line));
  assert.match(read('index.html'), new RegExp(line));
  assert.match(read('v3/shell.html'), new RegExp(line));
  assert.match(read('auth.html'), new RegExp(line));
  assert.match(read('game_tracker.html'), new RegExp(line));
  assert.doesNotMatch(read('v3/shell.html'), /guest mode|Continue as guest/i);
  assert.doesNotMatch(read('auth.html'), /guest mode|Continue as guest/i);
  const landing = read('v3/site/index.html');
  const ctaAt = landing.indexOf('id="ps-open"');
  const lineAt = landing.indexOf(line);
  assert.ok(ctaAt > 0 && lineAt > ctaAt, 'landing line sits under the main CTA');
  const signin = read('v3/shell.html');
  const googleAt = signin.indexOf('id="btn-google-signin"');
  const needAt = signin.indexOf(line);
  assert.ok(googleAt > 0 && needAt > googleAt, 'sign-in line sits under the Google CTA');
});

t('S7 empty Play search offers Score it with Custom beside Request this game', () => {
  const markup = read('v3/v22_features_markup.html');
  assert.match(markup, /Score it with Custom/);
  assert.match(markup, /Request this game/);
  assert.match(read('v3/v22_glue.js'), /v22ScoreSearchedWithCustom|Score it with Custom/);
  assert.match(read('v3/v22_glue.js'), /selectGame\(['"]other['"]\)|selectGameNow\(['"]other['"]\)/);
  assert.match(read('v3/shell.html'), /id="setup-custom-name"/);
  assert.match(read('v3/v22_glue.js'), /setup-custom-name/);
  assert.match(read('v3/engine.js'), /setup-custom-name|customGameName|gameName/);
});

t("S8 Last crew replaces Last night's crew", () => {
  const view = UX.lastNightCrewView({
    history: [{ players: [{ name: 'Rand' }, { name: 'Audrey' }] }],
    currentNames: ['Rand']
  });
  assert.strictEqual(view.label, 'LAST CREW · 1 TAP');
  assert.doesNotMatch(read('v3/core_ux.js'), /LAST NIGHT'S CREW/);
  assert.doesNotMatch(read('v3/core_ux.js'), /Last night's crew/);
});

t('S10 Carcassonne Setup drops unused version and house-rule options', () => {
  const engine = read('v3/engine.js');
  assert.match(engine, /id: 'carcassonne'[\s\S]*?versions: \['Classic/);
  assert.doesNotMatch(engine, /Older edition \(small cities\)/);
  assert.doesNotMatch(engine, /With Inns & Cathedrals/);
  assert.doesNotMatch(engine, /With other expansions/);
  assert.deepStrictEqual(HR.getRuleSchema('carcassonne'), []);
  assert.deepStrictEqual(VC.getVariationsForGame('carcassonne'), []);
  assert.strictEqual(VC.normalizeGameKey('carcassonne'), 'carcassonne');
  const rec = RT.describeRecord({
    type: 'carcassonne',
    version: 'With Inns & Cathedrals',
    houseRules: { smallCityTwoPts: true, innsAndCathedrals: true, farmerFourPts: true, lowWins: false },
    players: [{ name: 'A', score: 20 }, { name: 'B', score: 15 }]
  });
  assert.strictEqual(rec.gameKey, 'carcassonne');
  assert.strictEqual(rec.players.length, 2);
  assert.deepStrictEqual(rec.players.map((p) => p.score), [20, 15]);
});

t('S11 History list markup can show team member names under the team label', () => {
  const list = read('v3/v27_history_list.js');
  assert.match(list, /v27-hl-members/);
  assert.match(list, /members/);
  const css = read('v3/v27_history_list.css');
  assert.match(css, /\.v27-hl-members/);
  assert.match(css, /overflow-wrap:\s*anywhere|text-overflow:\s*ellipsis/);
  const detail = read('v3/v26_history_detail.js');
  assert.match(detail, /v26-hist-members/);
  assert.match(detail, /join\(' \\u00b7 '\)|join\(' · '\)/);
  assert.match(detail, /team_id|teamKey|meta\.team/);
  const ttr = RT.describeRecord({
    type: 'tickettoride',
    meta: { mode: 'teams' },
    players: [
      { name: 'Red Line', score: 40, members: [{ name: 'Rand' }, { name: 'Kim' }] },
      { name: 'Blue Line', score: 22, members: [{ name: 'Alex' }, { name: 'Sam' }] }
    ]
  });
  assert.strictEqual(ttr.players[0].members.length, 2);
  const expanded = RT.describeRecord({
    type: 'nertz',
    meta: { mode: 'teams' },
    players: [
      { name: 'Rand', score: 40, meta: { team_id: 't1', team_name: 'Team 1', nertz_mode: 'teams' } },
      { name: 'Ned', score: 40, meta: { team_id: 't1', team_name: 'Team 1', nertz_mode: 'teams' } },
      { name: 'Fay', score: 25, meta: { team_id: 't2', team_name: 'Team 2', nertz_mode: 'teams' } },
      { name: 'Sam', score: 25, meta: { team_id: 't2', team_name: 'Team 2', nertz_mode: 'teams' } }
    ]
  });
  assert.ok(expanded.players[0].teamId || expanded.players[0].team_id || (expanded.players[0].meta && expanded.players[0].meta.team_id));
});

t('S12 Euchre New Game keeps the same players and teams', () => {
  const started = EU.createGame(['Rand', 'Audrey', 'Alex', 'Sam'], { targetScore: 10 });
  assert.ok(started.ok);
  const scored = EU.scoreHand(started.state, 0, 2);
  assert.ok(scored.ok);
  assert.strictEqual(typeof EU.newGameSameCrew, 'function');
  const next = EU.newGameSameCrew(scored.state);
  assert.ok(next.ok, next.error);
  assert.deepStrictEqual(next.state.players.map((p) => p.name), ['Rand', 'Audrey', 'Alex', 'Sam']);
  assert.deepStrictEqual(next.state.players.map((p) => p.team), [0, 0, 1, 1]);
  assert.deepStrictEqual(next.state.scores, [0, 0]);
  assert.strictEqual(next.state.hand, 1);
  assert.strictEqual(next.state.targetScore, 10);
  assert.match(read('v3/euchre.js'), /newGameSameCrew/);
});

t('S13 Between Two Castles uses Castle numbers in Setup and the game', () => {
  const two = BTC.createGame(['Rand', 'Audrey']);
  assert.ok(two.ok);
  two.state.castles.forEach((c) => {
    assert.match(c.label, /Castle \d/);
    assert.doesNotMatch(c.label, /Castle [AB]/);
  });
  const preview = S.previewTeams('betweentwocastles', ['Rand', 'Audrey']);
  preview.items.forEach((item) => {
    assert.match(item, /Castle \d/);
    assert.doesNotMatch(item, /Castle [AB]/);
  });
});

t('S13 Yahtzee, Azul, Cascadia, Liar\'s Dice, and Between Two Cities show the game name', () => {
  assert.match(read('v3/yahtzee_markup.html'), /yz-game-name[^>]*>Yahtzee</);
  assert.match(read('v3/azul_markup.html'), /az-game-name[^>]*>Azul</);
  assert.match(read('v3/cascadia_markup.html'), /ca-game-name[^>]*>Cascadia</);
  assert.match(read('v3/liars_dice_markup.html'), /liars-dice-game-name[^>]*>Liar(?:'|&#39;)s Dice</);
  assert.match(read('v3/betweentwocities_markup.html'), /b2c-game-name[^>]*>Between Two Cities</);
  const azul = read('v3/azul_markup.html');
  const heroAt = azul.indexOf('az-hero');
  const nameAt = azul.indexOf('az-game-name');
  const bodyAt = azul.indexOf('az-body');
  assert.ok(heroAt >= 0 && nameAt > heroAt && nameAt < bodyAt, 'Azul name sits in the header under the wordmark');
});

t('S14 Request-a-game placeholders are catalog-absent popular games', () => {
  const html = read('v3/v20_features_markup.html');
  assert.match(html, /placeholder="e\.g\. Splendor, Dominion, Codenames"/);
  assert.doesNotMatch(html, /placeholder="e\.g\. Azul, Wingspan/);
  const catalog = read('v3/engine.js');
  ['Splendor', 'Dominion', 'Codenames'].forEach((name) => {
    assert.doesNotMatch(catalog, new RegExp("name: '" + name + "'"));
  });
});

t('S1 Catan Upgrade to city swaps a settlement for a city and adds 1 VP', () => {
  assert.match(read('v3/engine.js'), /Upgrade to city/);
  assert.match(read('v3/engine.js'), /catanUpgradeCity|upgradeCity/);
  assert.match(read('v3/catan.css'), /upgrade/);
});

t('S9 Azul and Cascadia keep one player picker', () => {
  assert.doesNotMatch(read('v3/azul_markup.html'), /id="az-tabs"/);
  assert.doesNotMatch(read('v3/cascadia_markup.html'), /id="ca-tabs"/);
  assert.match(read('v3/azul_markup.html'), /id="az-standings"/);
  assert.match(read('v3/cascadia_markup.html'), /id="ca-standings"/);
  assert.doesNotMatch(read('v3/azul.js'), /renderTabs\(/);
  assert.doesNotMatch(read('v3/cascadia.js'), /renderTabs\(/);
});

t('Recap winning scores for Euchre, Ticket to Ride, and Custom meet AA on cream', () => {
  ['euchre', 'tickettoride', 'other'].forEach((gk) => {
    const score = R.themeOf(gk).score;
    assert.notStrictEqual(score, '#f5b800');
    assert.ok(R.contrastRatio(score, '#faf6ee') >= 4.5, gk + ' ' + score);
  });
  assert.strictEqual(R.themeOf('nertz').score, '#f5b800');
  assert.strictEqual(R.themeOf('flip7').score, '#1d4ed8');
});

t('CI unit job runs tests/*.test.js, tests/*_tests.js, safeupdate_scan.js, and v3/tests/*.js', () => {
  const ci = read('.github/workflows/ci.yml');
  assert.match(ci, /tests\/\*\.test\.js/);
  assert.match(ci, /tests\/\*_tests\.js/);
  assert.match(ci, /tests\/safeupdate_scan\.js/);
  assert.match(ci, /v3\/tests\/\*\.js/);
});

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
