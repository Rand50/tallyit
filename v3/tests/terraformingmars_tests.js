/* Run: node v3/tests/terraformingmars_tests.js */
const assert = require('assert');
const TM = require('../terraformingmars_logic.js');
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
  const r = TM.createGame(names || ['Rand', 'Alex'], opts || {});
  assert.ok(r.ok, r.error);
  return r.state;
}
function must(r) {
  assert.ok(r && r.ok, r && r.error);
  return r.state;
}

t('createGame: 2-5 players start TR 20, Tharsis default, distinct cubes', () => {
  const s = game(['Rand', 'Alex', 'Kim']);
  assert.strictEqual(TM.GAME_KEY, 'terraformingmars');
  assert.strictEqual(s.type, 'terraformingmars');
  assert.strictEqual(s.players.length, 3);
  assert.deepStrictEqual(s.players.map((p) => p.tr), [20, 20, 20]);
  assert.deepStrictEqual(s.players.map((p) => p.color), ['red', 'blue', 'green']);
  assert.strictEqual(s.map, 'tharsis');
  assert.strictEqual(s.solo, false);
  assert.ok(!s.over);
  const six = TM.createGame(['A', 'B', 'C', 'D', 'E', 'F']);
  assert.ok(!six.ok);
  const zero = TM.createGame([]);
  assert.ok(!zero.ok);
});

t('Solo starts TR at 14 and has no Milestones or Awards', () => {
  const s = game(['Rand']);
  assert.strictEqual(s.solo, true);
  assert.strictEqual(s.players.length, 1);
  assert.strictEqual(s.players[0].tr, 14);
  assert.strictEqual(TM.milestonesEnabled(s), false);
  assert.strictEqual(TM.awardsEnabled(s), false);
  const claim = TM.claimMilestone(s, 0, 'terraformer');
  assert.ok(!claim.ok);
  const fund = TM.fundAward(s, 'landlord');
  assert.ok(!fund.ok);
});

t('map data: Tharsis, Hellas, Elysium milestone and award names', () => {
  assert.deepStrictEqual(TM.MAPS.tharsis.milestones.map((m) => m.name),
    ['Terraformer', 'Mayor', 'Gardener', 'Builder', 'Planner']);
  assert.deepStrictEqual(TM.MAPS.tharsis.awards.map((a) => a.name),
    ['Landlord', 'Banker', 'Scientist', 'Thermalist', 'Miner']);
  assert.deepStrictEqual(TM.MAPS.hellas.milestones.map((m) => m.name),
    ['Diversifier', 'Tactician', 'Polar Explorer', 'Energizer', 'Rim Settler']);
  assert.deepStrictEqual(TM.MAPS.hellas.awards.map((a) => a.name),
    ['Cultivator', 'Magnate', 'Space Baron', 'Excentric', 'Contractor']);
  assert.deepStrictEqual(TM.MAPS.elysium.milestones.map((m) => m.name),
    ['Generalist', 'Specialist', 'Ecologist', 'Tycoon', 'Legend']);
  assert.deepStrictEqual(TM.MAPS.elysium.awards.map((a) => a.name),
    ['Celebrity', 'Industrialist', 'Desert Settler', 'Estate Dealer', 'Benefactor']);
  const hellas = game(['Rand', 'Alex'], { map: 'hellas' });
  assert.strictEqual(hellas.map, 'hellas');
  assert.strictEqual(TM.mapOf(hellas).milestones[0].name, 'Diversifier');
  const elysium = game(['Rand', 'Alex'], { map: 'Elysium' });
  assert.strictEqual(elysium.map, 'elysium');
});

t('TR is an integer >= 0; greeneries and city adj VP cannot go negative', () => {
  let s = game();
  s = must(TM.setTR(s, 0, 34));
  assert.strictEqual(s.players[0].tr, 34);
  s = must(TM.adjustTR(s, 0, -5));
  assert.strictEqual(s.players[0].tr, 29);
  const below = TM.setTR(s, 0, -1);
  assert.ok(!below.ok);
  s = must(TM.setTR(s, 0, 0));
  assert.strictEqual(s.players[0].tr, 0);
  s = must(TM.setGreeneries(s, 0, 6));
  s = must(TM.setCityAdj(s, 0, 8));
  assert.ok(!TM.setGreeneries(s, 0, -1).ok);
  assert.ok(!TM.setCityAdj(s, 0, -2).ok);
});

t('Card VP supports negative values; M€ is a non-negative tiebreaker only', () => {
  let s = game();
  s = must(TM.setCardVP(s, 0, 13));
  s = must(TM.setCardVP(s, 0, -4));
  assert.strictEqual(s.players[0].cardVP, -4);
  s = must(TM.setMC(s, 0, 24));
  assert.strictEqual(s.players[0].mc, 24);
  assert.ok(!TM.setMC(s, 0, -1).ok);
  const vp = TM.playerVP(s, 0);
  assert.strictEqual(vp.cardVP, -4);
  assert.strictEqual(vp.totalVP, s.players[0].tr + (-4));
  assert.strictEqual(vp.mc, 24);
});

t('totalVP = TR + milestones + awards + greeneries + city adj + card VP', () => {
  let s = game(['Rand', 'Alex', 'Kim']);
  s = must(TM.setTR(s, 0, 34));
  s = must(TM.setGreeneries(s, 0, 6));
  s = must(TM.setCityAdj(s, 0, 8));
  s = must(TM.setCardVP(s, 0, 13));
  s = must(TM.setMC(s, 0, 24));
  s = must(TM.claimMilestone(s, 0, 'terraformer'));
  s = must(TM.fundAward(s, 'landlord'));
  s = must(TM.setAwardPlace(s, 'landlord', 'first', [0]));
  const vp = TM.playerVP(s, 0);
  assert.strictEqual(vp.tr, 34);
  assert.strictEqual(vp.milestoneVP, 5);
  assert.strictEqual(vp.awardVP, 5);
  assert.strictEqual(vp.greeneries, 6);
  assert.strictEqual(vp.cityAdjVP, 8);
  assert.strictEqual(vp.cardVP, 13);
  assert.strictEqual(vp.totalVP, 34 + 5 + 5 + 6 + 8 + 13);
  assert.strictEqual(s.players[0].score, vp.totalVP);
});

t('Milestones: claim for selected player, unclaim, transfer, max 3 cap', () => {
  let s = game(['Rand', 'Alex', 'Kim']);
  s = must(TM.claimMilestone(s, 0, 'terraformer'));
  assert.strictEqual(TM.claimedCount(s), 1);
  assert.strictEqual(s.milestones.terraformer, 0);
  s = must(TM.claimMilestone(s, 0, 'terraformer'));
  assert.strictEqual(s.milestones.terraformer, null);
  s = must(TM.claimMilestone(s, 0, 'terraformer'));
  s = must(TM.claimMilestone(s, 1, 'mayor'));
  s = must(TM.claimMilestone(s, 2, 'gardener'));
  assert.strictEqual(TM.claimedCount(s), 3);
  const locked = TM.claimMilestone(s, 0, 'builder');
  assert.ok(!locked.ok);
  s = must(TM.claimMilestone(s, 1, 'terraformer'));
  assert.strictEqual(s.milestones.terraformer, 1);
  assert.strictEqual(TM.playerVP(s, 0).milestoneVP, 0);
  assert.strictEqual(TM.playerVP(s, 1).milestoneVP, 10);
});

t('Awards: max 3 funded; unfund clears places', () => {
  let s = game(['Rand', 'Alex', 'Kim']);
  s = must(TM.fundAward(s, 'landlord'));
  s = must(TM.fundAward(s, 'banker'));
  s = must(TM.fundAward(s, 'scientist'));
  assert.strictEqual(TM.fundedCount(s), 3);
  const locked = TM.fundAward(s, 'thermalist');
  assert.ok(!locked.ok);
  s = must(TM.setAwardPlace(s, 'landlord', 'first', [0]));
  s = must(TM.fundAward(s, 'landlord'));
  assert.strictEqual(s.awards.landlord.funded, false);
  assert.deepStrictEqual(s.awards.landlord.first, []);
  assert.strictEqual(TM.fundedCount(s), 2);
});

t('2-player awards: 1st = 5 VP, 2nd = 0 VP', () => {
  let s = game(['Rand', 'Alex']);
  s = must(TM.fundAward(s, 'landlord'));
  s = must(TM.setAwardPlace(s, 'landlord', 'first', [0]));
  s = must(TM.setAwardPlace(s, 'landlord', 'second', [1]));
  assert.strictEqual(TM.playerVP(s, 0).awardVP, 5);
  assert.strictEqual(TM.playerVP(s, 1).awardVP, 0);
  assert.strictEqual(TM.awardPayoutNote(s), '2P: 1st = 5 VP, 2nd = 0 VP');
});

t('3-5 player awards: sole 1st gets 5, 2nd gets 2', () => {
  let s = game(['Rand', 'Alex', 'Kim']);
  s = must(TM.fundAward(s, 'banker'));
  s = must(TM.setAwardPlace(s, 'banker', 'first', [0]));
  s = must(TM.setAwardPlace(s, 'banker', 'second', [1]));
  assert.strictEqual(TM.playerVP(s, 0).awardVP, 5);
  assert.strictEqual(TM.playerVP(s, 1).awardVP, 2);
  assert.strictEqual(TM.playerVP(s, 2).awardVP, 0);
});

t('tied 1st: every tied player gets 5 VP and no 2nd place is paid', () => {
  let s = game(['Rand', 'Alex', 'Kim']);
  s = must(TM.fundAward(s, 'scientist'));
  s = must(TM.setAwardPlace(s, 'scientist', 'first', [0, 1]));
  s = must(TM.setAwardPlace(s, 'scientist', 'second', [2]));
  assert.strictEqual(TM.playerVP(s, 0).awardVP, 5);
  assert.strictEqual(TM.playerVP(s, 1).awardVP, 5);
  assert.strictEqual(TM.playerVP(s, 2).awardVP, 0);
});

t('tied 2nd: both tied players get 2 VP when there is a sole 1st', () => {
  let s = game(['Rand', 'Alex', 'Kim', 'Dee']);
  s = must(TM.fundAward(s, 'miner'));
  s = must(TM.setAwardPlace(s, 'miner', 'first', [0]));
  s = must(TM.setAwardPlace(s, 'miner', 'second', [1, 2]));
  assert.strictEqual(TM.playerVP(s, 0).awardVP, 5);
  assert.strictEqual(TM.playerVP(s, 1).awardVP, 2);
  assert.strictEqual(TM.playerVP(s, 2).awardVP, 2);
  assert.strictEqual(TM.playerVP(s, 3).awardVP, 0);
});

t('standings sort by total VP then M€; remaining ties are a shared win', () => {
  let s = game(['Rand', 'Alex', 'Kim']);
  s = must(TM.setTR(s, 0, 30));
  s = must(TM.setTR(s, 1, 30));
  s = must(TM.setTR(s, 2, 28));
  s = must(TM.setMC(s, 0, 10));
  s = must(TM.setMC(s, 1, 18));
  s = must(TM.setMC(s, 2, 40));
  let rows = TM.standings(s);
  assert.deepStrictEqual(rows.map((r) => r.name), ['Alex', 'Rand', 'Kim']);
  assert.strictEqual(rows[0].isWinner, true);
  assert.strictEqual(rows[1].isWinner, false);
  s = must(TM.setMC(s, 0, 18));
  rows = TM.standings(s);
  assert.strictEqual(rows[0].isWinner, true);
  assert.strictEqual(rows[1].isWinner, true);
  assert.strictEqual(rows[0].place, 1);
  assert.strictEqual(rows[1].place, 1);
});

t('undo restores the previous scoring snapshot', () => {
  let s = game();
  assert.strictEqual(TM.canUndo(s), false);
  s = must(TM.setGreeneries(s, 0, 4));
  assert.strictEqual(TM.canUndo(s), true);
  s = must(TM.undo(s));
  assert.strictEqual(s.players[0].greeneries, 0);
  assert.strictEqual(TM.canUndo(s), false);
});

t('finish writes History record shape with full VP breakdown', () => {
  let s = game(['Rand', 'Alex', 'Kim'], { map: 'tharsis', id: 'tm1' });
  s = must(TM.setTR(s, 0, 34));
  s = must(TM.setGreeneries(s, 0, 6));
  s = must(TM.setCityAdj(s, 0, 8));
  s = must(TM.setCardVP(s, 0, 13));
  s = must(TM.setMC(s, 0, 24));
  s = must(TM.claimMilestone(s, 0, 'terraformer'));
  s = must(TM.fundAward(s, 'landlord'));
  s = must(TM.setAwardPlace(s, 'landlord', 'first', [0]));
  s = must(TM.setAwardPlace(s, 'landlord', 'second', [1]));
  const fin = TM.finish(s);
  assert.ok(fin.ok, fin.error);
  const rec = fin.record;
  assert.strictEqual(rec.type, 'terraformingmars');
  assert.strictEqual(rec.game_key, 'terraformingmars');
  assert.strictEqual(rec.version, 'Tharsis');
  assert.strictEqual(rec.winner, 'Rand');
  assert.strictEqual(rec.players[0].score, 34 + 5 + 5 + 6 + 8 + 13);
  assert.strictEqual(rec.players[0].tr, 34);
  assert.strictEqual(rec.players[0].greeneries, 6);
  assert.strictEqual(rec.players[0].cityAdjVP, 8);
  assert.strictEqual(rec.players[0].cardVP, 13);
  assert.strictEqual(rec.players[0].mc, 24);
  assert.strictEqual(rec.players[0].milestoneVP, 5);
  assert.strictEqual(rec.players[0].awardVP, 5);
  assert.ok(rec.meta && rec.meta.terraformingmars);
  assert.strictEqual(rec.meta.terraformingmars.map, 'tharsis');
  assert.ok(Array.isArray(rec.meta.terraformingmars.milestones));
  assert.ok(Array.isArray(rec.meta.terraformingmars.awards));
  const d = RT.describeRecord(rec);
  assert.strictEqual(d.gameKey, 'terraformingmars');
  assert.strictEqual(d.mode, 'categories');
  assert.ok(d.categories && d.categories.some((c) => c.key === 'tr'));
  assert.ok(d.categories.some((c) => c.key === 'mc' && c.tiebreakOnly));
  const lb = Social.computeGroupLeaderboard([rec], [], { gameType: 'terraformingmars' });
  assert.ok(Array.isArray(lb));
});

t('catalog, house rules, and record tools register Terraforming Mars', () => {
  assert.strictEqual(Social.GAMES_META.terraformingmars.low, false);
  assert.strictEqual(Social.GAMES_META.terraformingmars.name, 'Terraforming Mars');
  assert.strictEqual(VC.normalizeGameKey('terraformingmars'), 'terraformingmars');
  assert.strictEqual(VC.normalizeGameKey('terraforming mars'), 'terraformingmars');
  const schema = HR.getRuleSchema('terraformingmars');
  assert.ok(Array.isArray(schema));
  const defs = HR.getDefaultRules('terraformingmars');
  assert.ok(defs && typeof defs === 'object');
  assert.strictEqual(RT.GAMES.terraformingmars.name, 'Terraforming Mars');
  const vars = VC.getVariationsForGame('terraformingmars');
  assert.ok(vars.some((v) => v.versionLabel === 'Tharsis' || v.name === 'Tharsis'));
  assert.ok(vars.some((v) => /Hellas/i.test(v.name)));
  assert.ok(vars.some((v) => /Elysium/i.test(v.name)));
});

t('player cube color can be changed if the color is free', () => {
  let s = game(['Rand', 'Alex']);
  s = must(TM.setColor(s, 0, 'yellow'));
  assert.strictEqual(s.players[0].color, 'yellow');
  const taken = TM.setColor(s, 1, 'yellow');
  assert.ok(!taken.ok);
});

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
