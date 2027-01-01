/* v119 recap card: grey-box clip, Nertz parlor banner, Nertz-call badges,
   and team rosters on every team game.
   Run: node v3/tests/v119_recap_card_tests.js */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const BUILD = 'v126-nertz-signtoggle-2027-01-01';

const R = require('../share_recap.js');
const RT = require('../v26_record_tools.js');
global.TallyItRecordTools = RT;

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('PASS', name); }
  catch (e) { fail++; console.log('FAIL', name, '-', e && e.message); }
}

function nertzTeams(over) {
  return Object.assign({
    type: 'nertz',
    nertzMode: 'teams',
    gameName: 'Nertz',
    endTime: '2026-12-29T18:00:00.000Z',
    players: [
      { name: 'Team 1', score: 88, nertzCalls: 3, members: [{ name: 'Ann' }, { name: 'Bo' }] },
      { name: 'Team 2', score: 51, nertzCalls: 0, members: [{ name: 'Cy' }, { name: 'Di' }] },
      { name: 'Team 3', score: 22, nertzCalls: 1, members: [{ name: 'Ed' }, { name: 'Fay' }] }
    ]
  }, over || {});
}

t('BUILD, CACHE_NAME, and the built page stamp are ' + BUILD, () => {
  assert.match(read('v3/build.py'), new RegExp("^BUILD = '" + BUILD + "'", 'm'));
  assert.match(read('sw.js'), new RegExp("const CACHE_NAME = '" + BUILD + "'"));
  assert.match(read('game_tracker.html'), new RegExp('content="' + BUILD + '"'));
});

t('recap preview CSS clips the rounded card and drops the cream square fill', () => {
  const css = read('v3/share_recap.css');
  const preview = css.match(/\.v58-recap-preview\s*\{[^}]+\}/);
  assert.ok(preview, 'preview rule exists');
  assert.doesNotMatch(preview[0], /background:\s*#faf6ee/);
  assert.match(css, /\.v58-recap-frame\s*\{[^}]*overflow:\s*hidden/);
  assert.match(css, /\.v58-recap-frame\s*\{[^}]*border-radius:\s*18px/);
  assert.match(css, /\.v58-recap-frame\s*\{[^}]*clip-path:\s*inset\(0 round 18px\)/);
  assert.match(css, /\.v58-recap-preview\s*\{[^}]*clip-path:\s*inset\(0 round 18px\)/);
  const js = read('v3/share_recap.js');
  assert.match(js, /v58-recap-frame/);
});

t('Nertz recap banner uses the scoring-header parlor artwork, not box art', () => {
  const js = read('v3/share_recap.js');
  assert.match(js, /drawNertzParlorBanner/);
  assert.match(js, /#071222/);
  assert.match(js, /nz-damask|damask/);
  assert.doesNotMatch(js, /nertz\.png/);
  assert.doesNotMatch(js, /assets\/games/);
  const theme = R.themeOf('nertz');
  assert.strictEqual(theme.motif, 'parlor');
  assert.strictEqual(R.themeOf('flip7').motif, 'cards');
  assert.ok(R.contrastRatio('#faf6ee', '#071222') >= 4.5);
});

t('Nertz parlor background covers the whole card and clips to the card bounds', () => {
  const js = read('v3/share_recap.js');
  const fn = js.slice(js.indexOf('function drawNertzParlorBanner'), js.indexOf('function rosterText'));
  assert.match(fn, /ctx\.save\(\);\s*ctx\.beginPath\(\);\s*ctx\.rect\(0,\s*0,\s*CARD_W,\s*CARD_H\);\s*ctx\.clip\(\);/);
  assert.match(fn, /fillRect\(0,\s*0,\s*CARD_W,\s*CARD_H\)/);
  assert.match(js, /nertzBodyWash|rgba\(7,\s*18,\s*34/);
});

t('Nertz recap body uses ivory and gold on navy, and gold scores pass AA', () => {
  const js = read('v3/share_recap.js');
  assert.match(js, /NZ_IVORY\s*=\s*'#faf3e1'/);
  assert.match(js, /NZ_GOLD\s*=\s*'#e6c677'/);
  assert.ok(R.contrastRatio('#e6c677', '#071222') >= 4.5);
  assert.ok(R.contrastRatio('#faf3e1', '#071222') >= 4.5);
  assert.ok(R.contrastRatio('#d8cba8', '#071222') >= 4.5);
  assert.strictEqual(R.themeOf('flip7').score, '#1d4ed8');
  assert.strictEqual(R.themeOf('euchre').score, '#8a5a12');
});

t('Nertz Game logged sheet uses the parlor backdrop and gold/ivory controls', () => {
  const css = read('v3/share_recap.css');
  const js = read('v3/share_recap.js');
  assert.match(js, /data-game/);
  assert.match(css, /\.v58-recap-sheet\[data-game="nertz"\]/);
  assert.match(css, /#071222/);
  assert.match(css, /#e6c677/);
  assert.match(css, /#faf3e1/);
  assert.ok(R.contrastRatio('#faf3e1', '#071222') >= 4.5);
  assert.ok(R.contrastRatio('#0f1b2d', '#e6c677') >= 4.5);
});

t('Nertz Teams column stack keeps at least 14px between the call badge and the score', () => {
  const js = read('v3/share_recap.js');
  const cols = js.slice(js.indexOf("if (layout.mode === 'columns')"), js.indexOf('const colW = innerW / 2;'));
  const nertzAt = cols.indexOf("if (r.gameKey === 'nertz')");
  assert.ok(nertzAt >= 0, 'column layout gates the new stack on nertz');
  const elseAt = cols.indexOf('} else {', nertzAt);
  const nertzBranch = cols.slice(nertzAt, elseAt);
  assert.match(nertzBranch, /badgeScoreGap\s*=\s*14/);
  assert.doesNotMatch(nertzBranch, /Math\.min\(bodyTop \+ bodyH - 8, afterName \+ 42\)/);
});

t('non-Nertz column recaps keep the 082098a mid layout and score clamp', () => {
  const js = read('v3/share_recap.js');
  const cols = js.slice(js.indexOf("if (layout.mode === 'columns')"), js.indexOf('const colW = innerW / 2;'));
  assert.match(cols, /r\.gameKey === 'nertz'/);
  assert.match(cols, /const mid = bodyTop \+ bodyH \/ 2/);
  assert.match(cols, /mid - 42/);
  assert.match(cols, /mid - 8 \+ li \* 28/);
  assert.match(cols, /Math\.min\(bodyTop \+ bodyH - 8, afterName \+ 42\)/);
  const nertzAt = cols.indexOf("if (r.gameKey === 'nertz')");
  const elseAt = cols.indexOf('} else {', nertzAt);
  assert.ok(nertzAt >= 0 && elseAt > nertzAt, 'nertz stack is branched');
  const other = cols.slice(elseAt);
  assert.match(other, /const mid = bodyTop \+ bodyH \/ 2/);
  assert.doesNotMatch(other, /badgeScoreGap/);
  assert.doesNotMatch(other, /stackH/);
});

t('Nertz recap keeps call counts on standings and hides a zero count', () => {
  const rec = R.normalizeRecap(nertzTeams());
  assert.strictEqual(rec.standings[0].nertzCalls, 3);
  assert.strictEqual(rec.standings[1].nertzCalls, 0);
  assert.strictEqual(rec.standings[2].nertzCalls, 1);
  const layout = R.standingsLayout(rec);
  assert.strictEqual(layout.rows[0].nertzCalls, 3);
  assert.strictEqual(layout.rows[1].nertzCalls, 0);
  const spot = R.spotlightOf(rec);
  assert.strictEqual(spot.nertzCalls, 3);
  const solo = R.normalizeRecap({
    type: 'nertz',
    gameName: 'Nertz',
    players: [
      { name: 'Ann', score: 40, nertzCalls: 2 },
      { name: 'Bo', score: 18, nertzCalls: 0 }
    ]
  });
  assert.strictEqual(R.spotlightOf(solo).nertzCalls, 2);
  assert.strictEqual(solo.standings[1].nertzCalls, 0);
});

t('Nertz Teams recap lists partner names under each team', () => {
  const rec = R.normalizeRecap(nertzTeams());
  assert.deepStrictEqual(rec.standings[0].roster, ['Ann', 'Bo']);
  assert.deepStrictEqual(rec.standings[1].roster, ['Cy', 'Di']);
  const spot = R.spotlightOf(rec);
  assert.strictEqual(spot.name, 'TEAM 1');
  assert.deepStrictEqual(spot.roster, ['Ann', 'Bo']);
  const layout = R.standingsLayout(rec);
  assert.strictEqual(layout.mode, 'columns');
  assert.deepStrictEqual(layout.rows[2].roster, ['Ed', 'Fay']);
});

t('Euchre recap groups partnerships and shows both player names under the team', () => {
  const rec = R.normalizeRecap({
    type: 'euchre',
    gameName: 'Euchre',
    players: [
      { name: 'Ann', score: 10, team: 0 },
      { name: 'Bo', score: 10, team: 0 },
      { name: 'Cy', score: 6, team: 1 },
      { name: 'Di', score: 6, team: 1 }
    ]
  });
  assert.strictEqual(rec.standings.length, 2);
  assert.strictEqual(rec.standings[0].name, 'Team 1');
  assert.deepStrictEqual(rec.standings[0].roster, ['Ann', 'Bo']);
  assert.strictEqual(rec.standings[1].name, 'Team 2');
  assert.deepStrictEqual(rec.standings[1].roster, ['Cy', 'Di']);
  assert.strictEqual(rec.standings[0].score, 10);
  const spot = R.spotlightOf(rec);
  assert.strictEqual(spot.name, 'TEAM 1');
  assert.deepStrictEqual(spot.roster, ['Ann', 'Bo']);
});

t('Ticket to Ride Teams and Backgammon Teams recaps keep member names', () => {
  const ttr = R.normalizeRecap({
    type: 'tickettoride',
    gameName: 'Ticket to Ride',
    players: [
      { name: 'Red Line', score: 92, members: [{ name: 'Rand' }, { name: 'Kim' }] },
      { name: 'Blue Line', score: 70, members: [{ name: 'Alex' }, { name: 'Sam' }] }
    ]
  });
  assert.deepStrictEqual(ttr.standings[0].roster, ['Rand', 'Kim']);
  assert.deepStrictEqual(R.spotlightOf(ttr).roster, ['Rand', 'Kim']);

  const bg = R.normalizeRecap({
    type: 'backgammon',
    gameName: 'Backgammon',
    players: [
      { name: 'Ivory', score: 5, members: [{ name: 'Ann' }, { name: 'Bo' }] },
      { name: 'Obsidian', score: 2, members: [{ name: 'Cy' }, { name: 'Di' }] }
    ]
  });
  assert.deepStrictEqual(bg.standings[0].roster, ['Ann', 'Bo']);
  assert.deepStrictEqual(bg.standings[1].roster, ['Cy', 'Di']);
});

t('five-team recap uses the grid layout and keeps every roster', () => {
  const players = [];
  for (let i = 0; i < 5; i++) {
    players.push({
      name: 'Team ' + (i + 1),
      score: 50 - i * 5,
      members: [{ name: 'P' + (i * 2 + 1) }, { name: 'P' + (i * 2 + 2) }]
    });
  }
  const rec = R.normalizeRecap({ type: 'nertz', nertzMode: 'teams', gameName: 'Nertz', players: players });
  const layout = R.standingsLayout(rec);
  assert.strictEqual(layout.mode, 'grid');
  assert.strictEqual(layout.rows.length, 5);
  layout.rows.forEach((row, i) => {
    assert.ok(Array.isArray(row.roster) && row.roster.length === 2, 'roster ' + i);
  });
});

t('non-team Flip 7 recap standings stay player names with no roster line', () => {
  const rec = R.normalizeRecap({
    type: 'flip7',
    gameName: 'Flip 7',
    players: [
      { name: 'Audrey', score: 142 },
      { name: 'Kit', score: 125 },
      { name: 'Rand', score: 118 }
    ]
  });
  assert.deepStrictEqual(rec.standings.map((r) => r.name), ['Audrey', 'Kit', 'Rand']);
  rec.standings.forEach((row) => {
    assert.ok(!row.roster || row.roster.length === 0);
  });
  const spot = R.spotlightOf(rec);
  assert.strictEqual(spot.name, 'AUDREY');
  assert.ok(!spot.roster || spot.roster.length === 0);
});

t('long team and player names stay available for wrap or ellipsis', () => {
  const rec = R.normalizeRecap({
    type: 'tickettoride',
    gameName: 'Ticket to Ride',
    players: [
      {
        name: 'The Extraordinarily Long Crimson Pacific Line',
        score: 80,
        members: [
          { name: 'Alexandria Montgomery-Wellington' },
          { name: 'Bartholomew Fitzgerald-Hughes' }
        ]
      },
      { name: 'Blue Line', score: 40, members: [{ name: 'Cy' }, { name: 'Di' }] }
    ]
  });
  assert.ok(rec.standings[0].name.length > 24);
  assert.ok(rec.standings[0].roster[0].length > 20);
  const js = read('v3/share_recap.js');
  assert.match(js, /wrapLines/);
  assert.match(js, /fitText/);
});

console.log(fail ? fail + ' FAILED, ' + pass + ' passed' : 'ALL PASSED (' + pass + ')');
process.exit(fail ? 1 : 0);
