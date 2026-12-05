// Aeon's End (D1) PLAYED-THROUGH games on window.AeonsEndLogic (scoring/aeonsend 3a0167b): real turns driven through the UI (each tap is a contract call):
// Draw -> play the turn -> End turn (endTurn) -> next card. A win, a loss, the deck-cleared win, the swarm loss and the manual win/lose row,
// at phone402 3x, ipadP 2x and desk, with mid-game and end-state shots.
// ROOT=<repo> PORT=<port> [OUT=<shots dir>] node aeonsend_play.js   -> "ALL N PASSED" or "N FAILED"
const path = require('path');
const L = require('./lib262.js'); const chromePath = require('./chrome_path');
const ROOT = process.env.ROOT || path.join(__dirname, '..'), PORT = Number(process.env.PORT || 54470), OUT = process.env.OUT || path.join(__dirname, 'aeonsend_play');
L.fs.mkdirSync(OUT, { recursive: true });
const VPS = L.VPS.filter((v) => ['phone402', 'ipadP', 'desk'].includes(v.n));
const res = []; let fails = 0;
const check = (n, c, x) => { res.push((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : ' :: ' + JSON.stringify(x).slice(0, 500))); if (!c) fails++; };
(async () => {
  const srv = L.serve(ROOT, PORT);
  const b = await L.chromium.launch({ executablePath: chromePath(), args: ['--no-sandbox', '--hide-scrollbars'] });
  for (const vp of VPS) {
    const T = (s) => `[${vp.n}] ${s}`;
    const { ctx, P, errs } = await L.open(b, vp, PORT);
    // top of the screen, and (full) the same screen scrolled to its end: the dock is fixed, so a stitched full-page capture would lie
    const shot = async (name, full) => {
      await P.evaluate(() => window.scrollTo(0, 0)); await L.sleep(250); await P.screenshot({ path: `${OUT}/${vp.n}_${name}.png` });
      if (full) { await P.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight)); await L.sleep(250); await P.screenshot({ path: `${OUT}/${vp.n}_${name}_bottom.png` }); await P.evaluate(() => window.scrollTo(0, 0)); }
    };
    const S = () => P.evaluate(() => window.ScoreTracker.getState().currentGame.aeonsend);
    const click = (sel) => P.evaluate((q) => { const e = document.querySelector(q); if (e && !e.disabled) { e.click(); return true; } return false; }, sel);
    const tap = async (sel) => { await P.click(sel); await L.sleep(100); };
    const clicks = async (sel, n) => { for (let i = 0; i < n; i++) { await click(sel); await L.sleep(35); } };
    const setup = async (names, picks, nem, diff) => {
      await P.evaluate(() => { window.discardGame && window.discardGame(); window.showView('new'); window.selectGame('aeonsend'); }); await L.sleep(500);
      for (const n of names) { await P.fill('#new-player-name', n); await P.click('#btn-add-player'); await L.sleep(150); }
      for (const k of picks) await tap(`#ae-setup .ae-mcard[data-key="${k}"]`);
      if (nem) await tap(`#ae-setup .ae-ncard[data-key="${nem}"]`);
      if (diff) await tap(`#ae-setup .ae-seg-b[data-key="${diff}"]`);
      await P.click('#btn-v21-start-scoring'); await L.sleep(900);
    };
    const note = () => P.evaluate(() => { const n = document.querySelector('#ae-board .ae-note'); return n ? { t: n.textContent, strike: n.classList.contains('is-strike') } : null; });
    const banner = () => P.evaluate(() => { const n = document.querySelector('#ae-board .ae-banner'); return n ? { cls: n.className, k: n.querySelector('b').textContent, t: n.querySelector('span').textContent } : null; });
    // one real turn: draw (or End turn first), then play it. play(kind, seat, s) does the table's actions for the turn.
    const turn = async (play) => {
      if (await P.$('#ae-board [data-act="endturn"]')) await tap('#ae-board [data-act="endturn"]');
      let s = await S(); if (s.over) return s;
      await tap('#ae-board [data-act="draw"]'); s = await S(); if (s.over) return s;
      if (s.pending) { await tap('#ae-board .ae-turn-pick .ae-chip'); s = await S(); }
      await play(s.current, s); return S();
    };
    // controls on the board that still accept input (buttons not disabled, breaches not aria-disabled)
    const live = () => P.evaluate(() => [...document.querySelectorAll('#ae-board button, #ae-board [data-act]')].filter((e) => !e.disabled && e.getAttribute('aria-disabled') !== 'true' && e.checkVisibility()).map((e) => e.dataset.act || e.className));
    const lockCheck = async (tag) => {
      const l = await live(), h = await P.evaluate(() => ({ hint: (document.querySelector('#ae-board .ae-hint') || {}).textContent, end: !!document.querySelector('#ae-board [data-act="endturn"], #ae-board [data-act="draw"]'), log: !document.getElementById('v262-log').disabled, undo: !document.getElementById('v262-undo').disabled }));
      check(T(`${tag}: lock - no tracker accepts input (HP, life, charges, breaches, nemesis deck, counters, turn card), End turn and Draw gone`), l.length === 0 && !h.end, l);
      check(T(`${tag}: a line under the banner points to Log; dock Log and Undo stay enabled`), h.hint === 'Tap Log below to record it. Undo reopens the game.' && h.log && h.undo, h);
    };
    // v38: History detail words a co-op result as one team outcome (Victory / Defeat), never a ranking or a tie
    const logIt = async () => { await P.click('#v262-log'); await L.sleep(600); await P.evaluate(() => { const bt = [...document.querySelectorAll('#v21-end-game-modal button')].find((x) => x.checkVisibility() && /^Log game/.test(x.textContent.trim())); bt && bt.click(); }); await L.sleep(1200); };
    const histDetail = async () => {
      await P.evaluate(() => window.showView('history')); await L.sleep(700);
      await P.click('#history-list .v27-hl-card >> nth=0'); await P.waitForSelector('#v26-hist-sheet:not([hidden]) .v26-hist-title', { timeout: 8000 }); await L.sleep(400);
      const h = await P.evaluate(() => { const q = (s) => document.querySelector('#v26-hist-sheet ' + s); const txt = document.querySelector('#v26-hist-sheet').innerText;
        return { k: q('.v26-hist-winner-k') && q('.v26-hist-winner-k').textContent, v: q('.v26-hist-winner-v') && q('.v26-hist-winner-v').textContent, res: q('.v26-hist-winner') && q('.v26-hist-winner').dataset.aeResult,
          rows: [...document.querySelectorAll('#v26-hist-sheet .v26-hist-ae li')].map((li) => [li.dataset.aeSide, li.querySelector('.v26-hist-pname').textContent, (li.querySelector('.v26-hist-members') || {}).textContent || '', li.querySelector('.v26-hist-ord').textContent, li.classList.contains('is-winner')]),
          rank: /Winners \(tied\)|\(tie\)|\b1st\b|\b2nd\b|Final standings/i.test(txt), sx: document.documentElement.scrollWidth <= innerWidth }; });
      await P.evaluate(() => { const b = document.querySelector('#v26-hist-sheet [data-act="close"]'); if (b) b.click(); }); await L.sleep(300); return h;
    };
    const endIt = async () => { if (await P.$('#ae-board [data-act="endturn"]')) await tap('#ae-board [data-act="endturn"]'); await L.sleep(300); return S(); };

    // ================= PLAYED-THROUGH WIN: Kadir + Brama vs Rageborne, three rounds =================
    await setup(['Audrey'], ['kadir', 'brama'], 'rageborne', 'Normal');
    let s = await S();
    check(T('Setup picks went into createGame(picks): Kadir + Brama, Rageborne, Normal, dock Undo empty'), s.mages.map((m) => m.name).join() === 'Kadir,Brama' && s.nemesis.name === 'Rageborne' && s.difficulty === 'Normal' && (await P.evaluate(() => document.getElementById('v262-undo').disabled)), [s.mages.map((m) => m.name), s.nemesis.name]);
    const seen = { strike: 0, reshuffle: 0, furyDrop: false }; let shots = { strike: false, reshuffle: false, mid: false, nem: false };
    const play = async (cur, st) => {
      if (cur.kind === 'mage') {
        await click(`#ae-board [data-act="charge"][data-seat="${cur.seat}"]`); await click(`#ae-board [data-act="use"][data-seat="${cur.seat}"]`);
        await click(`#ae-board .ae-br[data-seat="${cur.seat}"][data-slot="0"]`);
        await clicks('#ae-board [data-act="hit"][data-n="5"]', 2);
        if (!shots.mid && st.turns.total >= 3) { shots.mid = true; await shot('win_mid_1_mage_turn'); }
      } else {
        await click('#ae-board [data-act="ndraw"][data-kind="attack"]'); await clicks('#ae-board [data-act="ctr"][data-d="1"]', 2); await clicks('#ae-board [data-act="gh"][data-d="-1"]', 2);
        if (!shots.nem) { shots.nem = true; await shot('win_mid_2_nemesis_turn', true); }
      }
    };
    let guard = 0, furyBefore = 0;
    while (guard++ < 40) {
      const pre = await S(); furyBefore = pre.counters.fury;
      const nowNem = pre.current && pre.current.kind === 'nemesis';
      s = await turn(play); if (s.over) break;
      // look at End turn of the turn just played on the next loop; detect strike/reshuffle there
      const hasEnd = await P.$('#ae-board [data-act="endturn"]');
      if (hasEnd) {
        const f0 = (await S()).counters.fury, r0 = (await S()).turnRound, wasNem = (await S()).current.kind === 'nemesis';
        await tap('#ae-board [data-act="endturn"]'); await L.sleep(150); const a = await S(), n = await note();
        if (wasNem && f0 >= 4) { seen.strike++; if (a.counters.fury === f0 - 3) seen.furyDrop = true; check(T(`End turn on a nemesis turn at Fury ${f0}: Rageborne strikes, Fury ${f0} -> ${a.counters.fury}, notice says so`), a.counters.fury === f0 - 3 && n && n.strike && /strikes/.test(n.t), [a.counters.fury, n]); if (!shots.strike) { shots.strike = true; await shot('win_mid_3_strike', true); } }
        if (a.turnRound > r0) { seen.reshuffle++; check(T(`End turn on the last card reshuffles: round ${r0} -> ${a.turnRound}, notice, full deck`), a.deck.length === 6 && a.discard.length === 0 && n && /reshuffled/i.test(n.t), [a.deck.length, n]); if (!shots.reshuffle) { shots.reshuffle = true; await shot('win_mid_4_reshuffle', true); } }
      }
    }
    s = await S(); await L.sleep(1500);
    const win = await banner();
    check(T('played through to a win: Mages win by nemesis_hp_zero'), s.over && s.result === 'players' && s.reason === 'nemesis_hp_zero', [s.result, s.reason, s.nemesis.hp]);
    check(T(`the game used real turns: ${s.turns.total} turns, ${s.turns.nemesis} nemesis turns, round ${s.turnRound}`), s.turns.total >= 8 && s.turns.nemesis >= 2, s.turns);
    check(T('at least one Rageborne strike and one reshuffle happened on the way (Fury dropped by 3)'), seen.strike >= 1 && seen.furyDrop && seen.reshuffle >= 1, seen);
    check(T('Victory banner: "Victory" + reason, win class on the board, hit steps hidden'), win && /ae-win/.test(win.cls) && win.k === 'Victory' && win.t === 'Rageborne falls. Gravehold stands.', win);
    check(T('after the game ends the declare row is gone'), await P.evaluate(() => !document.querySelector('#ae-board .ae-rb')), null);
    await lockCheck('played-through win');
    await shot('win_end_victory', true);
    await P.click('#v262-undo'); await L.sleep(500);
    const un = await live(); s = await S();
    check(T('Undo of the win reopens the game: trackers accept input again (HP steps, life, breaches, End turn or Draw)'), !s.over && un.includes('hit') && un.includes('life') && un.includes('breach') && (un.includes('draw') || un.includes('endturn')) && un.includes('ndraw') && !(await P.$('#ae-board .ae-hint')), un);
    await clicks('#ae-board [data-act="hit"][data-n="5"]', 3); await L.sleep(1200); s = await S();
    check(T('the same winning hit again ends it again'), s.over && s.result === 'players', [s.result]);
    await logIt();
    const hist = await P.evaluate(() => { const h = window.ScoreTracker.getState().history.find((x) => x.type === 'aeonsend'); return h && { winner: h.winner, result: h.meta && h.meta.result, reason: h.meta && h.meta.aeonsend && h.meta.aeonsend.outcomeReason, turns: h.meta.aeonsend.turns.total }; });
    check(T('Log game: History has the played-through win with its reason code'), hist && hist.winner === 'Rand, Audrey' && hist.result === 'players' && hist.reason === 'nemesis_hp_zero' && hist.turns >= 8, hist);
    const hw = await histDetail();
    check(T('History detail, co-op win: "Victory" / "The mages defeated Rageborne", both mages (player + mage) as victors, Rageborne listed as defeated, no "Winners (tied)" / "1st (tie)" / standings'),
      hw.k === 'Victory' && hw.v === 'The mages defeated Rageborne' && hw.res === 'players' && !hw.rank && hw.sx
      && JSON.stringify(hw.rows) === JSON.stringify([['mage', 'Rand', 'Kadir', 'Victor', true], ['mage', 'Audrey', 'Brama', 'Victor', true], ['nemesis', 'Rageborne', 'Nemesis', 'Defeated', false]]), hw);

    // ================= PLAYED-THROUGH LOSS: Gravehold falls over three rounds =================
    await setup(['Audrey'], ['kadir', 'brama'], 'rageborne', 'Normal');
    shots = { mid: false, nem: false, ex: false, low: false };
    const playL = async (cur, st) => {
      if (cur.kind === 'mage') {
        await click(`#ae-board [data-act="charge"][data-seat="${cur.seat}"]`); await click(`#ae-board .ae-br[data-seat="${cur.seat}"][data-slot="1"]`);
        await clicks('#ae-board [data-act="hit"][data-n="3"]', 1);
        if (!shots.mid && st.turns.total >= 3) { shots.mid = true; await shot('loss_mid_1_mage_turn'); }
      } else {
        await click('#ae-board [data-act="ndraw"][data-kind="minion"]'); await clicks('#ae-board [data-act="gh"][data-d="-1"]', 5); await clicks('#ae-board [data-act="ctr"][data-d="1"]', 1);
        if (!shots.nem) { shots.nem = true; await shot('loss_mid_2_nemesis_minion', true); }
        const g = await S(); if (!shots.low && g.gravehold.life <= 15 && !g.over) { shots.low = true; await shot('loss_mid_3_gravehold_low', true); }
      }
    };
    guard = 0;
    while (guard++ < 60) { s = await turn(playL); if (s.over) break; if (await P.$('#ae-board [data-act="endturn"]')) { await tap('#ae-board [data-act="endturn"]'); } }
    s = await S(); await L.sleep(1500);
    const lose = await banner();
    check(T('played through to a loss: Gravehold falls (gravehold_zero)'), s.over && s.result === 'nemesis' && s.reason === 'gravehold_zero' && s.gravehold.life === 0, [s.result, s.reason, s.gravehold.life]);
    check(T(`the loss used real turns: ${s.turns.total} turns, round ${s.turnRound}`), s.turns.total >= 6, s.turns);
    check(T('Defeat banner: "Defeat" + "Gravehold has fallen.", lose class'), lose && /ae-lose/.test(lose.cls) && lose.k === 'Defeat' && lose.t === 'Gravehold has fallen.', lose);
    await lockCheck('played-through loss');
    await shot('loss_end_defeat', true);
    await P.click('#v262-undo'); await L.sleep(500); s = await S();
    check(T('dock Undo takes the loss back (game open again, Gravehold 1)'), !s.over && s.gravehold.life === 1 && !(await banner()), [s.over, s.gravehold.life]);
    const un2 = await live();
    check(T('after undoing the loss every tracker is live again'), un2.includes('gh') && (un2.includes('charge') || un2.includes('use')) && un2.includes('ctr') && un2.includes('ndraw'), un2);
    await clicks('#ae-board [data-act="gh"][data-d="-1"]', 1); await L.sleep(1200); s = await S();
    check(T('the same last Gravehold step ends it again (Defeat)'), s.over && s.result === 'nemesis', [s.over, s.result]);
    await logIt(); const hl = await histDetail();
    check(T('History detail, loss: "Defeat" / "Rageborne defeated the mages", Rageborne listed first as the victor, mages listed as defeated, no ranking or tie wording'),
      hl.k === 'Defeat' && hl.v === 'Rageborne defeated the mages' && hl.res === 'nemesis' && !hl.rank && hl.sx
      && JSON.stringify(hl.rows) === JSON.stringify([['nemesis', 'Rageborne', 'Nemesis', 'Victor', true], ['mage', 'Rand', 'Kadir', 'Defeated', false], ['mage', 'Audrey', 'Brama', 'Defeated', false]]), hl);
    await setup(['Audrey'], ['kadir', 'brama'], 'rageborne', 'Normal');
    // ================= Fenrix and Bladius losses: their own reason codes and copy =================
    for (const [nem, how, code, text] of [['fenrix', 'claw', 'fenrix_claw_deck', 'Fenrix\u2019s claw deck is empty, so the mages lose.'], ['bladius', 'draw', 'bladius_cannot_draw', 'Bladius cannot draw a card, so the mages lose.']]) {
      const r = await P.evaluate(([nem, how]) => {
        const A = window.AeonsEndLogic, g = window.ScoreTracker.getState().currentGame;
        let st = A.createGame({ playerCount: 2, mages: ['core-kadir', 'core-brama'], nemesis: nem, difficulty: 'Normal', names: g.players, id: g.id, startTime: g.startTime });
        if (how === 'claw') st = A.emptyClawDeck(st).state;
        else { let k = 0; while (st.aeonsend.nemesisDeck.remaining > 1 && k++ < 60) st = A.drawNemesisCard(st, { kind: 'attack' }).state; st = A.drawNemesisCard(st, { kind: 'minion' }).state; st = A.drawNemesisCard(st, { kind: 'attack' }).state; }
        Object.keys(g).forEach((k) => delete g[k]); Object.assign(g, st); window.AeonsEndUI.mount(g);
        const o = A.outcome(g); return { o, code: g.aeonsend.outcomeReason, meta: g.meta && g.meta.reason };
      }, [nem, how]); await L.sleep(1200);
      const bn2 = await banner();
      check(T(`${code}: Defeat banner with its own copy "${text}" (reason ${r.o.reason})`), r.o.result === 'nemesis' && r.code === code && bn2 && bn2.k === 'Defeat' && bn2.t === text, [r, bn2]);
      if (nem === 'fenrix') await shot('loss_end_fenrix');
    }

    // ================= DECK-CLEARED WIN (automatic): draw the whole nemesis deck, nothing in play =================
    await setup(['Audrey'], ['kadir', 'brama'], 'rageborne', 'Normal');
    s = await S(); const D0 = s.nemesisDeck.start;
    await tap('#ae-board [data-act="draw"]');
    await clicks('#ae-board [data-act="ndraw"][data-kind="attack"]', D0 - 2); s = await S();
    const ndTxt = await P.evaluate(() => document.querySelector('#ae-board .ae-nd-h span').textContent);
    check(T(`nemesis deck count is live: ${D0 - 2} cards drawn, "${ndTxt}"`), s.nemesisDeck.remaining === 2 && ndTxt === '2 of ' + D0 + ' left', [s.nemesisDeck, ndTxt]);
    await shot('win_deckcleared_mid');
    await clicks('#ae-board [data-act="ndraw"][data-kind="attack"]', 2); await L.sleep(1500); s = await S();
    const dc = await banner();
    check(T('last card drawn with nothing in play: Mages win, nemesis_deck_cleared, in the same tap'), s.over && s.result === 'players' && s.outcomeReason === 'nemesis_deck_cleared', [s.result, s.outcomeReason]);
    check(T('Victory banner for the deck-cleared win names the spent deck'), dc && dc.k === 'Victory' && dc.t === 'Rageborne\u2019s deck is spent. Gravehold stands.', dc);
    await shot('win_end_deckcleared');

    // ================= DECK-CLEARED via End turn with a minion defeated =================
    await setup(['Audrey'], ['kadir', 'brama'], 'maggoth', 'Normal');
    await tap('#ae-board [data-act="draw"]');
    s = await S(); await clicks('#ae-board [data-act="ndraw"][data-kind="attack"]', s.nemesisDeck.start - 1);
    await click('#ae-board [data-act="ndraw"][data-kind="minion"]'); s = await S();
    check(T('last card was a minion: it stays in play, game continues (1 minion in play)'), !s.over && s.inPlay.minions === 1 && s.nemesisDeck.remaining === 0, [s.inPlay, s.nemesisDeck]);
    const empt = await P.evaluate(() => document.querySelector('#ae-board .ae-nd-h span').textContent);
    check(T('empty deck reads "Empty: the next draw unleashes"'), /Empty/.test(empt), empt);
    await click('#ae-board [data-act="inplay"][data-k="minions"]'); await L.sleep(300); s = await S();
    check(T('defeating the last minion with the deck gone: the mages win'), s.over && s.result === 'players' && s.outcomeReason === 'nemesis_deck_cleared', [s.result, s.outcomeReason, s.inPlay]);

    // ================= SWARM LOSS (Carapace Queen) =================
    await setup(['Audrey'], ['kadir', 'brama'], 'carapace', 'Normal');
    await clicks('#ae-board [data-act="ctr"][data-d="1"]', 13); await click('#ae-board [data-act="swarm"]'); await L.sleep(1200); s = await S(); const sw = await banner();
    check(T('Swarm at 13 husks: Mages lose, carapace_swarm, reason text'), s.over && s.result === 'nemesis' && s.outcomeReason === 'carapace_swarm' && sw && sw.t === 'The swarm overruns Gravehold.', [s.outcomeReason, sw]);
    await shot('loss_end_swarm');

    // ================= WIN / LOSE ROW (declareOutcome) =================
    await setup(['Audrey'], ['kadir', 'brama'], 'mask', 'Normal');
    const row = await P.evaluate(() => [...document.querySelectorAll('#ae-board .ae-rb')].map((x) => x.textContent.trim()));
    check(T('the win/lose row is back: "Mages win" and "Mages lose"'), row.join() === 'Mages win,Mages lose', row);
    await shot('declare_row', true);
    await tap('#ae-board .ae-rb:not(.ae-rb-l)'); await L.sleep(1200); s = await S(); let bn = await banner();
    check(T('Mages win -> declareOutcome(players): result players, outcomeReason manual, banner "Mages win against Crooked Mask."'), s.over && s.result === 'players' && s.outcomeReason === 'manual' && bn && bn.k === 'Victory' && bn.t === 'Mages win against Crooked Mask.', [s.result, s.outcomeReason, bn]);
    check(T('manual win is on the engine record: mode coop, every mage winner'), await P.evaluate(() => { const g = window.ScoreTracker.getState().currentGame; return g.meta.mode === 'coop' && g.meta.result === 'players' && g.players.every((p) => p.isWinner) && g.winner === 'Rand, Audrey'; }), null);
    await shot('declare_win');
    await P.click('#v262-undo'); await L.sleep(500); s = await S();
    check(T('Undo reopens the game after a declared win'), !s.over && !(await banner()) && !!(await P.$('#ae-board .ae-rb')), [s.over]);
    await tap('#ae-board .ae-rb-l'); await L.sleep(1200); s = await S(); bn = await banner();
    check(T('Mages lose -> declareOutcome(nemesis): outcomeReason manual, "Crooked Mask wins.", Defeat'), s.over && s.result === 'nemesis' && s.outcomeReason === 'manual' && bn && bn.k === 'Defeat' && bn.t === 'Crooked Mask wins.', [s.result, bn]);
    check(T('manual loss: winner empty on the engine record'), await P.evaluate(() => { const g = window.ScoreTracker.getState().currentGame; return g.winner === '' && g.players.every((p) => !p.isWinner); }), null);
    await shot('declare_lose');

    // ================= no sideways scroll on every end state =================
    const sw2 = await P.evaluate(() => ({ sw: document.documentElement.scrollWidth, W: innerWidth }));
    check(T('no sideways scroll on the end state'), sw2.sw <= sw2.W, sw2);
    // ================= reduced motion: end states static =================
    const rm = await ctx.newPage(); await rm.emulateMedia({ reducedMotion: 'reduce' }); await rm.goto(`http://localhost:${PORT}/game_tracker.html`, { waitUntil: 'networkidle' });
    await rm.evaluate(() => window.__fireAuth('SIGNED_IN', { access_token: 'x', user: { id: 'user-dev-1', email: 'rand@example.com' } })); await L.sleep(1000);
    await rm.evaluate(() => { window.showView('new'); window.selectGame('aeonsend'); }); await L.sleep(500);
    for (const k of ['kadir', 'brama']) { if (k === 'kadir') { await rm.fill('#new-player-name', 'Audrey'); await rm.click('#btn-add-player'); await L.sleep(150); } await rm.click(`#ae-setup .ae-mcard[data-key="${k}"]`); await L.sleep(100); }
    await rm.click('#ae-setup .ae-ncard[data-key="rageborne"]'); await rm.click('#btn-v21-start-scoring'); await L.sleep(900);
    await rm.click('#ae-board [data-act="draw"]'); await L.sleep(100);
    await rm.evaluate(() => { for (let i = 0; i < 4; i++) document.querySelector('#ae-board [data-act="ctr"][data-d="1"]').click(); const e = document.querySelector('#ae-board [data-act="endturn"]'); e && e.click(); });
    await L.sleep(200);
    await rm.evaluate(() => { for (let i = 0; i < 14; i++) { const x = document.querySelector('#ae-board [data-act="hit"][data-n="5"]'); x && x.click(); } }); await L.sleep(500);
    const rmv = await rm.evaluate(() => { const board = document.getElementById('ae-board'); return { win: board.classList.contains('is-win'), banner: !!board.querySelector('.ae-banner'), tdeck: board.querySelector('.ae-tdeck').className, anyAnim: document.getAnimations().filter((a) => a.playState === 'running' && board.contains(a.effect && a.effect.target)).length }; });
    check(T('reduced motion: victory and strike/reshuffle effects are static (no running animation on the board), banner still shown'), rmv.win && rmv.banner && rmv.anyAnim === 0, rmv);
    await rm.close();
    check(T('no console or page errors'), errs.filter((e) => !/favicon|manifest|net::ERR|Failed to load resource/.test(e)).length === 0, errs.slice(0, 5));
    await ctx.close();
  }
  console.log(res.join('\n')); console.log(fails ? fails + ' FAILED of ' + res.length : 'ALL ' + res.length + ' PASSED');
  await b.close(); srv.close(); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
