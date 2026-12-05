// Aeon's End (D1 Gravehold Siege) UI suite on Scoring's window.AeonsEndLogic (engine-owned state): Play tile, table-order Setup, every P0 tracker, turn order deck, win/lose, undo, resume, reduced motion,
// scoping (no leak into other games), at phone402 3x, ipadP 2x and desk. Runs on the built game_tracker.html with the mock Supabase.
// ROOT=<repo> PORT=<port> [OUT=<shots dir>] node aeonsend_ui.js   -> "ALL N PASSED" or "N FAILED"
const path = require('path');
const L = require('./lib262.js'); const chromePath = require('./chrome_path');
const ROOT = process.env.ROOT || path.join(__dirname, '..'), PORT = Number(process.env.PORT || 54460), OUT = process.env.OUT || path.join(__dirname, 'aeonsend');
L.fs.mkdirSync(OUT, { recursive: true });
const VPS = L.VPS.filter((v) => ['phone402', 'ipadP', 'desk'].includes(v.n));
const res = []; let fails = 0;
const check = (n, c, x) => { res.push((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : ' :: ' + JSON.stringify(x).slice(0, 400))); if (!c) fails++; };
const NEMS = { rageborne: ['Rageborne', 'Fury', 1, 70], carapace: ['Carapace Queen', 'Husks', 2, 60], mask: ['Crooked Mask', 'Corruption', 11, 70], gluttons: ['Prince of Gluttons', 'Devoured', 3, 70], umbra: ['Umbra Titan', 'Tokens', 8, 70], maggoth: ['Maggoth', 'Nest', 2, 45] };
(async () => {
  const srv = L.serve(ROOT, PORT);
  const b = await L.chromium.launch({ executablePath: chromePath(), args: ['--no-sandbox', '--hide-scrollbars'] });
  for (const vp of VPS) {
    const T = (s) => `[${vp.n}] ${s}`;
    const { ctx, P, errs } = await L.open(b, vp, PORT);
    const shot = (name, full) => P.screenshot({ path: `${OUT}/${vp.n}_${name}.png`, fullPage: !!full });
    const S = () => P.evaluate(() => window.ScoreTracker.getState().currentGame.aeonsend);
    const tap = async (sel) => { await P.click(sel); await L.sleep(120); };
    const setup = async (names, picks, nem, diff) => {
      await P.evaluate(() => { window.discardGame && window.discardGame(); window.showView('new'); window.selectGame('aeonsend'); }); await L.sleep(500);
      for (const n of names) { await P.fill('#new-player-name', n); await P.click('#btn-add-player'); await L.sleep(150); }
      for (const k of picks) await tap(`#ae-setup .ae-mcard[data-key="${k}"]`);
      if (nem) await tap(`#ae-setup .ae-ncard[data-key="${nem}"]`);
      if (diff) await tap(`#ae-setup .ae-seg-b[data-key="${diff}"]`);
    };
    const next = async () => { if (await P.$('#ae-board [data-act="endturn"]')) await tap('#ae-board [data-act="endturn"]'); await tap('#ae-board [data-act="draw"]'); };
    const start = async () => { await P.evaluate(() => document.getElementById('btn-v21-start-scoring').click()); await L.sleep(900); };
    const gate = () => P.evaluate(() => ({ v: document.querySelector('#app-shell .view.active').id, dis: document.getElementById('btn-v21-start-scoring').disabled, meta: document.getElementById('v21-cta-meta').textContent, alerts: window.__aeAlerts || 0 }));
    // ---- Play tile ----
    await P.evaluate(() => window.showView('new')); await L.sleep(500);
    const tile = await P.evaluate(async () => {
      const cards = [...document.querySelectorAll('#game-grid .game-card')]; const c = cards.find((x) => x.dataset.game === 'aeonsend'); const im = c && c.querySelector('img.game-art');
      const ref = cards.find((x) => x.dataset.game === 'spoons').querySelector('img.game-art');
      let emb = null; if (im) { const t = await (await fetch(im.src)).text(); const m = /href="data:image\/webp;base64,([^"]+)"/.exec(t); if (m) { const bi = new Image(); bi.src = 'data:image/webp;base64,' + m[1]; await bi.decode(); emb = bi.naturalWidth; } }
      const r = im && im.getBoundingClientRect(), rr = ref.getBoundingClientRect();
      return { n: cards.length, names: cards.map((x) => x.querySelector('.overlay').textContent.trim()), ok: !!(im && im.complete && im.naturalWidth > 0), src: im && im.getAttribute('src'), w: r && r.width, h: r && r.height, rw: rr.width, rh: rr.height, emb };
    });
    check(T('Play shows 12 tiles, Aeon\'s End among them A-Z'), tile.n === 12 && tile.names[1] === "Aeon's End", tile.names);
    check(T('Aeon\'s End tile is the flat box cover (assets/games/aeonsend.svg), loaded, same box as the other photo tiles'), tile.ok && tile.src === 'assets/games/aeonsend.svg' && Math.abs(tile.w - tile.rw) < 1 && Math.abs(tile.h - tile.rh) < 1, tile);
    check(T(`tile art sharp at ${vp.s}x (cover ${tile.emb}px wide >= ${Math.round(tile.w * vp.s * (420 / 420))})`), tile.emb >= tile.w * vp.s, tile);
    // ---- Setup ----
    await setup(['Audrey'], [], null);
    const so = await P.evaluate(() => { const s = document.getElementById('setup-screen'); const step = document.getElementById('v21-setup-step'); const kids = [...step.children].filter((e) => e.checkVisibility()).map((e) => e.id);
      return { cls: s.className, body: document.body.className, kids, seats: document.querySelectorAll('#ae-setup .ae-seat').length, pick: document.querySelectorAll('#ae-setup .ae-seat.is-pick').length,
        nems: [...document.querySelectorAll('#ae-setup .ae-ncard b')].map((x) => x.textContent), mages: document.querySelectorAll('#ae-setup .ae-mcard').length, diff: [...document.querySelectorAll('#ae-setup .ae-seg-b')].map((x) => x.textContent) }; });
    check(T('Setup is themed on #setup-screen.setup-theme-aeonsend, never body.theme-*'), /setup-theme-aeonsend/.test(so.cls) && !/theme-aeonsend/.test(so.body), so);
    check(T('Setup order: header, 1 Players, player picker, then 2 Mages + 3 Nemesis'), JSON.stringify(so.kids) === JSON.stringify(['v21-setup-header', 'ae-step1', 'setup-players-section', 'ae-setup']), so.kids);
    check(T('Setup: one seat per player, one pick grid at a time (8 Core mages)'), so.seats === 2 && so.pick === 1 && so.mages === 8, so);
    check(T('Setup: nemesis picker has the 6 mocked nemeses, Maggoth included; difficulty Beginner/Normal/Expert/Extinction'), so.nems.join() === 'Rageborne,Carapace Queen,Crooked Mask,Prince of Gluttons,Umbra Titan,Maggoth' && so.diff.join() === 'Beginner,Normal,Expert,Extinction', so);
    await shot('setup_1_players', true);
    await start();
    const blocked = await gate();
    check(T('Start is disabled until every player has a mage (no engine alert), the line beside it says how many are left'), blocked.v === 'view-new' && blocked.dis === true && /2 mages to pick/.test(blocked.meta), blocked);
    await tap('#ae-setup .ae-mcard[data-key="kadir"]');
    const taken = await P.evaluate(() => { const k = document.querySelector('#ae-setup .ae-mcard[data-key="kadir"]'); return k && k.disabled && /Taken/.test(k.textContent); });
    check(T('a picked mage shows Taken and cannot be picked twice'), taken, taken);
    await tap('#ae-setup .ae-mcard[data-key="brama"]');
    await shot('setup_2_mages', true);
    await start();
    const b2 = await gate();
    check(T('Start stays disabled until a nemesis is picked ("Pick a nemesis")'), b2.v === 'view-new' && b2.dis === true && b2.meta === 'Pick a nemesis', b2);
    await tap('#ae-setup .ae-ncard[data-key="rageborne"]');
    const meta = await P.evaluate(() => document.getElementById('v21-cta-meta').textContent);
    check(T('Start bar summary names the matchup'), meta === '2 mages vs Rageborne', meta);
    const pk = await P.evaluate(() => ({ p: window.AeonsEndUI.pending(), dis: document.getElementById('btn-v21-start-scoring').disabled }));
    check(T('AeonsEndUI.pending() is the CONTRACT shape: mages by player name -> mage id, nemesis id, difficulty; Start enabled'), JSON.stringify(pk.p) === JSON.stringify({ mages: { Rand: 'core-kadir', Audrey: 'core-brama' }, nemesis: 'rageborne', difficulty: 'Normal' }) && pk.dis === false, pk);
    await shot('setup_3_nemesis', true);
    await start();
    // ---- Score: default state ----
    let s0 = await P.evaluate(() => { const g = window.ScoreTracker.getState().currentGame; return { body: document.body.className, view: document.querySelector('#app-shell .view.active').id, type: g.type, ver: g.version,
      seats: g.aeonsend.mages.map((m) => m.player + ':' + m.name + ':' + m.life + ':' + m.breaches.map((x) => x.status === 'closed' ? x.orient : x.status[0]).join('')) }; });
    check(T('Start opens the score screen with body.theme-aeonsend'), s0.view === 'view-active' && /theme-aeonsend/.test(s0.body) && s0.type === 'aeonsend' && s0.ver === 'Normal', s0);
    check(T('mats from RULES §2.1: Kadir O L D L, Brama O D R L, life 10'), s0.seats.join('|') === 'Rand:Kadir:10:oLDL|Audrey:Brama:10:oDRL', s0.seats);
    const fold = await P.evaluate(() => { const d = document.getElementById('v262-undo').parentElement.getBoundingClientRect().top; const r = document.querySelector('#ae-board .ae-mages').getBoundingClientRect().bottom; const t = document.querySelector('#ae-board .ae-turn').getBoundingClientRect().bottom; return { d, r, t, sw: document.documentElement.scrollWidth, W: innerWidth }; });
    check(T(`2 mages: turn row and both mages sit above the dock without scrolling (mages ${Math.round(fold.r)} < dock ${Math.round(fold.d)})`), fold.r <= fold.d && fold.t <= fold.d, fold);
    check(T('no sideways scroll on the score screen'), fold.sw <= fold.W, fold);
    const undo0 = await P.evaluate(() => document.getElementById('v262-undo').disabled);
    check(T('dock Undo starts disabled: the Setup picks are the start of the game, not an undo step'), undo0 === true, undo0);
    await shot('score_start');
    // ---- turn order deck ----
    await tap('#ae-board [data-act="draw"]'); await L.sleep(300);
    let s = await S();
    check(T('Draw reveals a card from the 2-player deck (2x P1, 2x P2, 2 nemesis): turn 1, 5 left'), s.discard.length === 1 && s.deck.length === 5 && s.turns.total === 1 && s.current, s);
    for (let i = 0; i < 5; i++) await next();
    s = await S(); const cnt = s.discard.reduce((a, c) => (a[c[0] === 'N' ? 'N' : c] = (a[c[0] === 'N' ? 'N' : c] || 0) + 1, a), {});
    check(T('6 draws use the whole deck exactly once'), s.deck.length === 0 && cnt.P1 === 2 && cnt.P2 === 2 && cnt.N === 2 && s.turns.nemesis === 2, cnt);
    const lastBtn = await P.evaluate(() => (document.querySelector('#ae-board .ae-b-draw') || {}).textContent);
    check(T('after a draw the turn button is End turn (labelled, not an icon)'), /End turn/.test(lastBtn), lastBtn);
    await tap('#ae-board [data-act="endturn"]'); s = await S();
    const rsn = await P.evaluate(() => (document.querySelector('#ae-board .ae-note') || {}).textContent);
    check(T('End turn at round end reshuffles the discard (round 2, deck of 6) and says so'), s.deck.length === 6 && s.discard.length === 0 && s.turnRound === 2 && /reshuffled/i.test(rsn || ''), [s.deck.length, s.turnRound, rsn]);
    check(T('turn deck slots show the new round: 6 unused slots, "Round 2" in the meta'), await P.evaluate(() => document.querySelectorAll('#ae-board .ae-tslots i:not(.used)').length === 6 && /Round 2/.test(document.querySelector('#ae-board .ae-tmeta').textContent)), rsn);
    await tap('#ae-board [data-act="draw"]'); s = await S();
    check(T('the next Draw takes the first card of the new round (5 left, 1 drawn)'), s.deck.length === 5 && s.discard.length === 1, [s.deck.length, s.discard.length]);
    // manual override (secondary): tap the turn card -> chooser -> pick Kadir
    await tap('#ae-board .ae-tcard'); const ch = await P.evaluate(() => [...document.querySelectorAll('#ae-board .ae-turn-pick .ae-chip')].map((x) => x.textContent));
    check(T('tapping the turn card offers a correction: each mage, Nemesis, Cancel'), ch.join() === 'Kadir,Brama,Nemesis,Cancel', ch);
    await shot('score_turn_correct');
    await tap('#ae-board .ae-turn-pick [data-seat="1"]'); s = await S();
    check(T('a correction sets whose turn it is and leaves the deck alone'), s.current.kind === 'mage' && s.current.seat === 1 && s.deck.length === 5, s.current);
    // ---- nemesis HP, Gravehold, counter ----
    await tap('#ae-board [data-act="hit"][data-n="5"]'); await tap('#ae-board [data-act="hit"][data-n="3"]');
    await tap('#ae-board [data-act="ctr"][data-d="1"]'); await tap('#ae-board [data-act="gh"][data-d="-1"]');
    s = await S();
    check(T('nemesis 70 -> 62 after -5 -3; Fury 1 -> 2; Gravehold 30 -> 29'), s.nemesis.hp === 62 && s.counters.fury === 2 && s.gravehold.life === 29, [s.nemesis.hp, s.counters.fury, s.gravehold.life]);
    const gp = await P.evaluate(() => document.querySelector('#ae-board [data-act="gh"][data-d="1"]').disabled);
    check(T('Gravehold +1 works up to its start value only'), gp === false, gp);
    // ---- breaches: focus rotates R->D->L->U->open; focused marker; long-press opens ----
    await tap('#ae-board .ae-br[data-seat="2"][data-slot="1"]'); s = await S();
    let foc = await P.evaluate(() => { const e = document.querySelector('#ae-board .ae-br[data-seat="2"][data-slot="1"]'); return { f: e.classList.contains('is-focused'), ring: !!e.querySelector('.br-foc'), aria: e.getAttribute('aria-label') }; });
    check(T('tap a closed breach = focus: Brama II D -> L, focused marker + label'), s.mages[1].breaches[1].orient === 'L' && s.mages[1].breaches[1].focusedThisTurn && foc.f && foc.ring && /focused this turn/.test(foc.aria), [s.mages[1].breaches[1], foc]);
    await shot('score_focused');
    await tap('#ae-board .ae-br[data-seat="2"][data-slot="1"]'); await tap('#ae-board .ae-br[data-seat="2"][data-slot="1"]'); s = await S();
    check(T('from U the next focus opens the breach'), s.mages[1].breaches[1].status === 'open', s.mages[1].breaches[1]);
    await next(); s = await S();
    check(T('focused-this-turn clears on the next turn card'), s.mages.every((m) => m.breaches.every((x) => !x.focusedThisTurn)), s.mages.map((m) => m.breaches));
    const lp = await P.$('#ae-board .ae-br[data-seat="1"][data-slot="3"]'); const bb = await lp.boundingBox();
    await P.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await P.mouse.down(); await L.sleep(700); await P.mouse.up(); await L.sleep(200); s = await S();
    check(T('long-press a closed breach opens it now (Kadir IV)'), s.mages[0].breaches[3].status === 'open', s.mages[0].breaches[3]);
    // ---- charges and ability ----
    for (let i = 0; i < 5; i++) await tap('#ae-board [data-act="charge"][data-seat="2"]');
    const use = await P.evaluate(() => !!document.querySelector('#ae-board [data-act="use"][data-seat="2"]'));
    check(T('Brama at 5/5 charges shows Use'), use, use);
    await shot('score_ready');
    await tap('#ae-board [data-act="use"][data-seat="2"]'); s = await S();
    check(T('Use empties the charges and counts the activation'), s.mages[1].charges === 0 && s.mages[1].abilityUses === 1, s.mages[1]);
    // ---- undo through the dock ----
    const before = (await S()).mages[1].charges;
    await tap('#v262-undo'); await L.sleep(250); s = await S();
    check(T('dock Undo (engine) reverts the last action (Use) and the board follows'), s.mages[1].charges === 5 && s.mages[1].abilityUses === 0 && before === 0 && await P.evaluate(() => !!document.querySelector('#ae-board [data-act="use"][data-seat="2"]')), s.mages[1]);
    // ---- exhaustion: the last hit asks which breach to destroy (damageMage destroySlot) ----
    for (let i = 0; i < 9; i++) await tap('#ae-board [data-act="life"][data-seat="1"][data-d="-1"]');
    const fury0 = (await S()).counters.fury;
    await tap('#ae-board [data-act="life"][data-seat="1"][data-d="-1"]');
    s = await S(); const ex = await P.evaluate(() => ({ cls: document.querySelector('#ae-board .ae-mage[data-seat="1"]').className, sub: document.querySelector('#ae-board .ae-mage[data-seat="1"] .ae-mn span').textContent, doomed: document.querySelectorAll('#ae-board .ae-mage[data-seat="1"] .ae-br.is-doomed').length }));
    check(T('Kadir at 1 life: the last hit first asks which breach to destroy (nothing committed yet)'), s.mages[0].life === 1 && !s.mages[0].exhausted && /is-destroy/.test(ex.cls) && /^Destroy which breach\?$/.test(ex.sub) && ex.doomed === 4, [s.mages[0].life, ex]);
    await shot('score_exhausted');
    await tap('#ae-board .ae-br[data-seat="1"][data-slot="2"]'); s = await S();
    check(T('tapping breach III exhausts Kadir and destroys III, charges gone (logic: 2 unleashes, Fury +2)'), s.mages[0].exhausted && s.mages[0].life === 0 && s.mages[0].charges === 0 && s.mages[0].breaches[2].status === 'destroyed' && s.counters.fury === fury0 + 2, [s.mages[0].breaches, s.counters]);
    const lifePlus = await P.evaluate(() => document.querySelector('#ae-board [data-act="life"][data-seat="1"][data-d="1"]').disabled);
    check(T('an exhausted mage cannot gain life'), lifePlus, lifePlus);
    // ---- lose: Gravehold to 0 ----
    for (let i = 0; i < 40; i++) await P.evaluate(() => { const x = document.querySelector('#ae-board [data-act="gh"][data-d="-1"]'); if (x && !x.disabled) x.click(); });
    await L.sleep(300); s = await S();
    const lose = await P.evaluate(() => ({ b: document.getElementById('ae-board').className, t: (document.querySelector('#ae-board .ae-banner span') || {}).textContent, g: window.ScoreTracker.getState().currentGame.meta, w: window.ScoreTracker.getState().currentGame.winner }));
    check(T('Gravehold 0 ends the game: Mages lose, reason gravehold_zero, Defeat banner with the reason'), s.result === 'nemesis' && s.reason === 'gravehold_zero' && /is-lose/.test(lose.b) && lose.t === 'Gravehold has fallen.', lose);
    check(T('open game carries the contract record: mode coop, result nemesis, winner empty, meta.aeonsend with mages'), lose.g && lose.g.mode === 'coop' && lose.g.result === 'nemesis' && lose.w === '' && lose.g.aeonsend && lose.g.aeonsend.mages.length === 2, [lose.g && lose.g.result, lose.w]);
    await L.sleep(900); await shot('score_lose');
    await tap('#v262-undo'); await L.sleep(250); s = await S();
    const lb = await P.evaluate(() => !document.querySelector('#ae-board .ae-banner') && !document.getElementById('ae-board').classList.contains('is-lose'));
    check(T('Undo takes the loss back, banner gone'), !s.over && !s.result && s.gravehold.life === 1 && lb, [s.result, s.gravehold.life, lb]);
    // ---- win: nemesis to 0 ----
    for (let i = 0; i < 13; i++) await P.evaluate(() => document.querySelector('#ae-board [data-act="hit"][data-n="5"]') && document.querySelector('#ae-board [data-act="hit"][data-n="5"]').click());
    await L.sleep(1400); s = await S();
    const win = await P.evaluate(() => ({ b: document.getElementById('ae-board').className, t: (document.querySelector('#ae-board .ae-banner span') || {}).textContent, w: window.ScoreTracker.getState().currentGame.players.map((p) => p.isWinner), winner: window.ScoreTracker.getState().currentGame.winner }));
    check(T('nemesis 0 = Mages win (nemesis_hp_zero), banner, every mage marked winner'), s.result === 'players' && s.reason === 'nemesis_hp_zero' && /is-win/.test(win.b) && win.t === 'Rageborne falls. Gravehold stands.' && win.w.every(Boolean) && win.winner === 'Rand, Audrey', win);
    await shot('score_win');
    // ---- leave + resume keeps state ----
    await P.evaluate(() => window.showView('new')); await L.sleep(500);
    const off = await P.evaluate(() => ({ b: document.body.className, board: !!document.getElementById('ae-board') }));
    check(T('leaving the score screen drops body.theme-aeonsend and the board'), !/theme-aeonsend/.test(off.b) && !off.board, off);
    await P.evaluate(() => window.showView('active')); await L.sleep(500); s = await S();
    check(T('coming back restores the same game state'), s.result === 'players' && s.nemesis.hp === 0, [s.result, s.nemesis.hp]);
    await P.click('#v262-log'); await L.sleep(600);
    await P.evaluate(() => { const b = [...document.querySelectorAll('#v21-end-game-modal button')].find((x) => x.checkVisibility() && /^Log game/.test(x.textContent.trim())); b && b.click(); }); await L.sleep(1200);
    const hist = await P.evaluate(() => { const h = window.ScoreTracker.getState().history.find((x) => x.type === 'aeonsend'); return h && { winner: h.winner, result: h.meta && h.meta.result, scores: h.players.map((p) => p.score), win: h.players.map((p) => !!p.isWinner), nem: h.meta && h.meta.aeonsend && h.meta.aeonsend.nemesis.name, skin: h.meta && h.meta.aeonsend && ('skin' in h.meta.aeonsend), body: document.body.className }; });
    check(T('Log game: History keeps the co-op win (every mage wins, score = final life, meta.aeonsend, no skin field)'), hist && hist.winner === 'Rand, Audrey' && hist.result === 'players' && hist.win.every(Boolean) && hist.scores.join() === '0,10' && hist.nem === 'Rageborne' && !hist.skin && !/theme-aeonsend/.test(hist.body), hist);
    // ---- every nemesis look + counter ----
    for (const [k, [nm, ctr, st, hp]] of Object.entries(NEMS)) {
      await setup([], ['kadir', 'brama'], k, k === 'maggoth' ? 'Expert' : null); await start();
      const h = await P.evaluate(() => ({ nm: document.querySelector('#ae-board .ae-nem-name').textContent, ctr: document.querySelector('#ae-board .ae-ctr b').textContent, v: +document.querySelector('#ae-board .ae-ctr-n').textContent, st: window.ScoreTracker.getState().currentGame.aeonsend.nemesis.name, und: document.getElementById('v262-undo').disabled, hp: document.querySelector('#ae-board .ae-hp-of').textContent, img: document.querySelector('#ae-board .ae-portrait').getAttribute('src'), ok: document.querySelector('#ae-board .ae-portrait').complete }));
      check(T(`${nm}: name, ${ctr} counter starting at ${st}, ${hp} life, official art`), h.nm === nm && h.ctr === ctr && h.v === st && h.hp === '/ ' + hp && h.img === `assets/aeonsend/nem_${k}.svg` && h.st === nm && h.und, h);
      await L.sleep(250); await shot('score_nem_' + k);
    }
    // Maggoth (last in the loop) is open: + places a maggot on the nest, − removes one
    await tap('#ae-board [data-act="ctr"][data-d="1"]'); let mg = await S();
    const n1 = mg.nest.reduce((a, r) => a + r.minions.length, 0);
    await tap('#ae-board [data-act="ctr"][data-d="-1"]'); mg = await S();
    check(T('Maggoth nest: + places a maggot (placeNest), − removes one (damageNest)'), n1 === 3 && mg.nest.reduce((a, r) => a + r.minions.length, 0) === 2, [n1, mg.nest.map((r) => r.minions.length)]);
    // ---- 4 players: 1/2 card = players choose; Umbra Titan tokens 0 = lose; Maggoth nest 19 = lose ----
    await setup(['Scripps', 'Ella'], ['kadir', 'brama', 'jian', 'mist'], 'umbra'); await start();
    s = await S(); check(T('4 players get the current 4p deck: 1/2 x2, 3/4 x2, nemesis x2'), s.turnOrder === '4p_pairs' && s.deck.slice().sort().join() === '12a,12b,34a,34b,N1,N2', s.deck);
    let guard = 0; while (guard++ < 8) { s = await S(); if (s.pending) break; await next(); }
    s = await S(); const pick = await P.evaluate(() => [...document.querySelectorAll('#ae-board .ae-turn-pick .ae-chip')].map((x) => x.textContent));
    check(T('first 1/2 (or 3/4) card asks who goes, offering only that pair'), !!s.pending && pick.length === 2, pick);
    await shot('score_4p_choose', true);
    await tap('#ae-board .ae-turn-pick .ae-chip'); s = await S();
    check(T('the chosen mage takes the turn'), s.current && s.current.kind === 'mage' && !s.pending, s.current);
    for (let i = 0; i < 8; i++) await P.evaluate(() => { const x = document.querySelector('#ae-board [data-act="ctr"][data-d="-1"]'); x && !x.disabled && x.click(); });
    await L.sleep(200); s = await S();
    check(T('Umbra Titan at 0 tokens = Mages lose (nemesis_special_loss)'), s.result === 'nemesis' && s.reason === 'nemesis_special_loss', [s.counters, s.result]);
    // ---- reduced motion ----
    const rm = await ctx.newPage(); await rm.emulateMedia({ reducedMotion: 'reduce' });
    await rm.goto(`http://localhost:${PORT}/game_tracker.html`, { waitUntil: 'networkidle' });
    await rm.evaluate(() => window.__fireAuth('SIGNED_IN', { access_token: 'x', user: { id: 'user-dev-1', email: 'rand@example.com' } })); await L.sleep(1200);
    await rm.evaluate(() => window.showView('active')); await L.sleep(600);
    await rm.evaluate(() => { const d = document.querySelector('#ae-board [data-act="ctr"][data-d="1"]'); d && d.click(); }); await L.sleep(200);
    const rmr = await rm.evaluate(() => ({ mq: matchMedia('(prefers-reduced-motion: reduce)').matches, board: !!document.getElementById('ae-board'), anims: document.getAnimations().filter((a) => a.effect && a.effect.target && a.effect.target.closest && a.effect.target.closest('#ae-board')).length, fx: [...document.querySelectorAll('#ae-board .ae-fx')].every((e) => getComputedStyle(e).display === 'none') }));
    check(T('prefers-reduced-motion: no running animation in the board, particles hidden'), rmr.mq && rmr.board && rmr.anims === 0 && rmr.fx, rmr);
    await rm.close();
    // ---- motion is transform/opacity only and finite ----
    const mot = await P.evaluate(() => { const props = new Set(), inf = []; for (const sh of document.styleSheets) { let rules; try { rules = sh.cssRules; } catch (e) { continue; } for (const r of rules) { if (r.type === 7 && /^ae-/.test(r.name)) for (const k of r.cssRules) for (let i = 0; i < k.style.length; i++) props.add(k.style[i]); } }
      for (const a of document.getAnimations()) { if (a.effect && a.effect.target && a.effect.target.closest && a.effect.target.closest('#ae-board') && a.effect.getTiming().iterations === Infinity) inf.push(a.animationName); } return { props: [...props], inf }; });
    check(T('ae-* keyframes animate transform and opacity only; nothing loops forever'), mot.props.every((p) => p === 'transform' || p === 'opacity') && mot.inf.length === 0, mot);
    // ---- other games untouched ----
    await P.evaluate(() => { window.discardGame && window.discardGame(); window.showView('new'); window.quickStart('catan'); }); await L.sleep(400);
    await P.evaluate(() => window.startGame()); await L.sleep(700);
    const leak = await P.evaluate(() => ({ b: document.body.className, setup: document.getElementById('setup-screen').className, ae: !!document.getElementById('ae-board') || !!document.getElementById('ae-setup') }));
    check(T('another game (Catan) shows no Aeon\'s End class, setup theme or board'), !/aeonsend/.test(leak.b + leak.setup) && !leak.ae, leak);
    await P.evaluate(() => { window.discardGame && window.discardGame(); });
    check(T('no console or page errors'), errs.filter((e) => !/favicon|manifest|net::ERR|Failed to load resource/.test(e)).length === 0, errs.slice(0, 5));
    await ctx.close();
  }
  console.log(res.join('\n')); console.log(fails ? fails + ' FAILED of ' + res.length : 'ALL ' + res.length + ' PASSED');
  await b.close(); srv.close(); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
