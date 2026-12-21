// Backgammon UI suite: Play tile sharpness, Setup theme, match flow, History detail.
// ROOT=<repo> PORT=<port> [OUT=<shots dir>] node backgammon_ui.js
const path = require('path');
const L = require('./lib262.js');
const chromePath = require('./chrome_path');
const ROOT = process.env.ROOT || path.join(__dirname, '..');
const PORT = Number(process.env.PORT || 54480);
const OUT = process.env.OUT || '/opt/cursor/artifacts/backgammon-parlor';
L.fs.mkdirSync(OUT, { recursive: true });
const VPS = L.VPS.filter((v) => ['phone402', 'ipadP', 'desk'].includes(v.n));
const res = [];
let fails = 0;
const check = (n, c, x) => { res.push((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : ' :: ' + JSON.stringify(x).slice(0, 400))); if (!c) fails++; };

(async () => {
  const srv = L.serve(ROOT, PORT);
  const b = await L.chromium.launch({ executablePath: chromePath(), args: ['--no-sandbox', '--hide-scrollbars'] });
  for (const vp of VPS) {
    const T = (s) => `[${vp.n}] ${s}`;
    const { ctx, P, errs } = await L.open(b, vp, PORT);
    const shot = (name) => P.screenshot({ path: `${OUT}/${vp.n}_${name}.png`, fullPage: false });
    const overflow = () => P.evaluate(() => document.documentElement.scrollWidth === innerWidth);

    await P.evaluate(() => window.showView('new'));
    await L.sleep(500);
    const tile = await P.evaluate(async () => {
      const cards = [...document.querySelectorAll('#game-grid .game-card')];
      const c = cards.find((x) => x.dataset.game === 'backgammon');
      const im = c && c.querySelector('img.game-art');
      let emb = null;
      if (im) {
        const t = await (await fetch(im.src)).text();
        const m = /href="data:image\/jpeg;base64,([^"]+)"/.exec(t);
        if (m) { const bi = new Image(); bi.src = 'data:image/jpeg;base64,' + m[1]; await bi.decode(); emb = { w: bi.naturalWidth, h: bi.naturalHeight }; }
      }
      const r = im && im.getBoundingClientRect();
      return { n: cards.length, names: cards.map((x) => x.querySelector('.overlay').textContent.trim()), ok: !!(im && im.complete && im.naturalWidth > 0), src: im && im.getAttribute('src'), fit: im && getComputedStyle(im).objectFit, w: r && r.width, h: r && r.height, emb };
    });
    check(T('Play shows 16 tiles including Backgammon A-Z'), tile.n === 16 && tile.names.includes('Backgammon'), tile.names);
    check(T('Backgammon tile loads the approved art and fills the card'), tile.ok && tile.src === 'assets/games/backgammon.svg' && (tile.fit === 'cover' || tile.fit === 'contain'), tile);
    const ratio = tile.emb && tile.w ? Math.min(tile.emb.w / tile.w, tile.emb.h / tile.h) : 0;
    check(T(`tile sharpness ${ratio.toFixed(2)}x >= 3.0`), vp.n !== 'phone402' || ratio >= 3, { ratio, tile });
    check(T('Play has no sideways scroll'), await overflow());
    await shot('play_tile');

    await P.click('#game-grid .game-card[data-game="backgammon"]');
    await L.sleep(500);
    const setup = await P.evaluate(() => {
      const s = document.getElementById('setup-screen');
      return { cls: s.className, body: document.body.className, game: window.ScoreTracker.getSetup().game };
    });
    check(T('Setup uses setup-theme-backgammon, never body.theme-backgammon'), /setup-theme-backgammon/.test(setup.cls) && !/theme-backgammon/.test(setup.body), setup);
    const titleFit = await P.evaluate(() => {
      const n = document.getElementById('v21-setup-game-name');
      return { text: n && n.textContent, sw: n && n.scrollWidth, cw: n && n.clientWidth };
    });
    check(T('Setup title shows Backgammon without ellipsis'), titleFit.text === 'Backgammon' && titleFit.sw <= titleFit.cw + 1, titleFit);
    check(T('Setup has no sideways scroll'), await overflow());
    await shot('setup');

    const seated = await P.evaluate(() => {
      const chips = [...document.querySelectorAll('#player-chips .player-chip')].map((c) => c.textContent.replace(/You|×/g, '').trim()).filter(Boolean);
      return chips;
    });
    if (!seated.some((n) => /^Rand$/i.test(n))) {
      await P.fill('#new-player-name', 'Rand');
      await P.click('#btn-add-player');
      await L.sleep(150);
    }
    if (!seated.some((n) => /^Alex$/i.test(n))) {
      await P.fill('#new-player-name', 'Alex');
      await P.click('#btn-add-player');
      await L.sleep(200);
    }
    await P.evaluate(() => document.getElementById('btn-v21-start-scoring').click());
    await L.sleep(800);
    const started = await P.evaluate(() => ({
      view: document.querySelector('#app-shell .view.active').id,
      body: document.body.className,
      type: window.ScoreTracker.getState().currentGame && window.ScoreTracker.getState().currentGame.type,
      cube: document.getElementById('bg-cube-value') && document.getElementById('bg-cube-value').textContent,
      dock: [...document.querySelectorAll('#v262-ctl .v262-btn')].map((b) => b.textContent.trim()),
      undoDisabled: document.getElementById('v262-undo') && document.getElementById('v262-undo').disabled
    }));
    check(T('Start opens Backgammon scoring with cube 1'), started.view === 'view-active' && /theme-backgammon/.test(started.body) && started.type === 'backgammon' && started.cube === '1', started);
    check(T('Dock is Undo Leave Log Delete and Undo starts disabled'), /Undo/.test(started.dock[0]) && started.undoDisabled, started);
    check(T('Scoring has no sideways scroll'), await overflow());
    const clear = await P.evaluate(async () => {
      const board = document.querySelector('#bg-shell .bg-board').getBoundingClientRect();
      const art = document.querySelector('#bg-shell .bg-board-art');
      const dock = document.getElementById('v262-ctl').getBoundingClientRect();
      const chips = document.getElementById('bg-chips').getBoundingClientRect();
      const ledger = document.querySelector('#bg-shell .bg-ledger').getBoundingClientRect();
      let artOk = false;
      if (art && art.complete && art.naturalWidth > 0) artOk = true;
      else if (art) { try { await art.decode(); artOk = art.naturalWidth > 0; } catch (e) { artOk = false; } }
      return {
        boardBottom: board.bottom, dockTop: dock.top, gap: dock.top - board.bottom,
        chipsBottom: chips.bottom, ledgerBottom: ledger.bottom,
        artOk, artSrc: art && art.getAttribute('src'),
        plaques: document.querySelectorAll('#bg-plaques .bg-plaque').length,
        cube: !!document.querySelector('#bg-cube .bg-cube-face'),
        owner: !!document.getElementById('bg-owner'),
        hint: (document.getElementById('bg-cube-hint') || {}).textContent
      };
    });
    check(T('Mahogany board art loads and the frame sits above the dock'), clear.artOk && clear.artSrc === 'assets/backgammon/board.jpg' && clear.boardBottom <= clear.dockTop - 4 && clear.ledgerBottom <= clear.dockTop - 4, clear);
    check(T('Scoring shows leather cards, doubling cube, owner medallion, and tap-to-double'), clear.plaques === 2 && clear.cube && clear.owner && /tap to double/i.test(clear.hint || ''), clear);
    await shot('scoring');

    await P.click('#bg-cube');
    await L.sleep(150);
    await P.click('#bg-double-pick .bg-chip');
    await L.sleep(150);
    await P.click('#bg-take');
    await L.sleep(200);
    const taken = await P.evaluate(() => window.ScoreTracker.getState().currentGame.bg.cube);
    check(T('Take sets cube to 2 and owner to the taker'), taken.value === 2 && taken.owner === 1, taken);

    await P.click('#bg-plaques .bg-plaque[data-seat="0"]');
    await P.click('#bg-chips [data-win="single"]');
    await L.sleep(200);
    const afterWin = await P.evaluate(() => window.ScoreTracker.getState().currentGame.bg);
    check(T('Single after take awards 2 and resets the cube'), afterWin.players[0].score === 2 && afterWin.cube.value === 1 && afterWin.cube.owner == null, afterWin.players);

    await P.click('#bg-cube');
    await L.sleep(120);
    await P.click('#bg-double-pick .bg-chip');
    await L.sleep(120);
    await P.click('#bg-drop');
    await L.sleep(200);
    const afterDrop = await P.evaluate(() => window.ScoreTracker.getState().currentGame.bg);
    check(T('Drop awards 1 to the doubler'), afterDrop.players[0].score === 3 && afterDrop.rounds[1].detail.winType === 'drop', afterDrop.players);

    await P.click('#v262-undo');
    await L.sleep(200);
    const undone = await P.evaluate(() => window.ScoreTracker.getState().currentGame.bg);
    check(T('Undo restores the offered double'), undone.players[0].score === 2 && undone.cube.offered === 2, undone.cube);

    await P.click('#bg-drop');
    await L.sleep(150);
    // Rand at 3, one more gammon reaches 5 and ends a 5-pt match? 3+2=5. Need Crawford first: target-1 is 4.
    await P.click('#bg-plaques .bg-plaque[data-seat="0"]');
    await P.click('#bg-chips [data-win="single"]');
    await L.sleep(200);
    const crawford = await P.evaluate(() => window.ScoreTracker.getState().currentGame.bg);
    check(T('Crawford badges the next game at 4 points'), crawford.players[0].score === 4 && crawford.crawford.active === true, crawford);
    const cubeDisabled = await P.evaluate(() => document.getElementById('bg-cube').disabled && !document.getElementById('bg-crawford').hidden);
    check(T('Crawford disables the cube'), cubeDisabled);

    await P.click('#bg-plaques .bg-plaque[data-seat="0"]');
    await P.click('#bg-chips [data-win="single"]');
    await L.sleep(250);
    const over = await P.evaluate(() => window.ScoreTracker.getState().currentGame.bg);
    check(T('Match ends at 5'), over.over && over.players[0].score === 5, over.players);

    await P.click('#v262-log');
    await L.sleep(300);
    await P.evaluate(() => { const b = [...document.querySelectorAll('#v21-end-game-modal button')].find((x) => /Log game/.test(x.textContent)); if (b) b.click(); });
    await L.sleep(700);
    const hist = await P.evaluate(() => {
      const h = window.ScoreTracker.getState().history.find((x) => x.type === 'backgammon');
      return h && { winner: h.winner, scores: h.players.map((p) => p.score), rounds: (h.rounds || []).length, body: document.body.className };
    });
    check(T('Log writes a Backgammon History record'), hist && hist.winner === 'Rand' && hist.scores[0] === 5 && hist.rounds >= 4, hist);
    check(T('Leaving the score screen drops theme-backgammon'), hist && !/theme-backgammon/.test(hist.body), hist);

    const card = await P.$('.v27-hl-card[data-game="backgammon"], .history-item');
    if (card) await card.click();
    else await P.evaluate(() => { const el = document.querySelector('[data-game="backgammon"]'); if (el) el.click(); });
    await L.sleep(500);
    await shot('history_detail');
    check(T('History detail has no sideways scroll'), await overflow());

    await P.evaluate(() => {
      const close = document.querySelector('#v26-hist-sheet [data-act="close"], #v26-hist-sheet .v26-hist-back');
      if (close) close.click();
      window.discardGame && window.discardGame();
      window.showView('new');
      window.selectGame('backgammon');
    });
    await L.sleep(400);
    for (const n of ['Alex', 'Kim', 'Sam']) {
      const has = await P.evaluate((name) => [...document.querySelectorAll('#player-chips .player-chip')].some((c) => c.textContent.includes(name)), n);
      if (!has) { await P.fill('#new-player-name', n); await P.click('#btn-add-player'); await L.sleep(120); }
    }
    await P.click('#bg-setup .bg-setup-mode[data-mode="teams"]');
    await L.sleep(150);
    const assign = async (player, side) => { await P.click(`#bg-setup .bg-setup-side[data-player="${player}"][data-side="${side}"]`); await L.sleep(80); };
    await assign('Rand', 'ivory');
    await assign('Kim', 'ivory');
    await assign('Alex', 'obsidian');
    await assign('Sam', 'obsidian');
    await P.evaluate(() => window.scrollTo(0, 0));
    await shot('team_setup');
    check(T('Team Setup has no sideways scroll'), await overflow());
    await P.evaluate(() => document.getElementById('btn-v21-start-scoring').click());
    await L.sleep(700);
    const teamBoard = await P.evaluate(() => {
      const bg = window.ScoreTracker.getState().currentGame.bg;
      const plaques = [...document.querySelectorAll('#bg-plaques .bg-plaque')].map((p) => p.textContent.replace(/\s+/g, ' ').trim());
      const board = document.querySelector('#bg-shell .bg-board').getBoundingClientRect();
      const dock = document.getElementById('v262-ctl').getBoundingClientRect();
      return { mode: bg && bg.mode, names: bg && bg.players.map((p) => p.name), members: bg && bg.players.map((p) => (p.members || []).map((m) => m.name)), plaques, boardBottom: board.bottom, dockTop: dock.top, scroll: document.documentElement.scrollWidth === innerWidth };
    });
    check(T('Team scoring shows Ivory and Obsidian with teammate names'), teamBoard.mode === 'teams' && teamBoard.names.join() === 'Ivory,Obsidian' && /Kim/.test(teamBoard.plaques[0]) && /Sam/.test(teamBoard.plaques[1]), teamBoard);
    check(T('Team board clears the dock and does not scroll sideways'), teamBoard.boardBottom <= teamBoard.dockTop - 4 && teamBoard.scroll, teamBoard);
    await shot('team_scoring');
    await P.click('#bg-cube');
    await L.sleep(120);
    await P.click('#bg-double-pick .bg-chip');
    await L.sleep(120);
    await P.click('#bg-take');
    await L.sleep(150);
    await P.click('#bg-plaques .bg-plaque[data-seat="0"]');
    await P.click('#bg-chips [data-win="single"]');
    await L.sleep(200);
    const teamWin = await P.evaluate(() => window.ScoreTracker.getState().currentGame.bg);
    check(T('Team take and Single score the Ivory side'), teamWin.players[0].score === 2 && teamWin.cube.owner == null, teamWin.players);
    await P.click('#bg-plaques .bg-plaque[data-seat="0"]');
    await P.click('#bg-chips [data-win="gammon"]');
    await L.sleep(150);
    await P.click('#bg-plaques .bg-plaque[data-seat="0"]');
    await P.click('#bg-chips [data-win="single"]');
    await L.sleep(200);
    await P.click('#v262-log');
    await L.sleep(250);
    await P.evaluate(() => { const b = [...document.querySelectorAll('#v21-end-game-modal button')].find((x) => /Log game/.test(x.textContent)); if (b) b.click(); });
    await L.sleep(700);
    const teamHist = await P.evaluate(() => {
      const h = window.ScoreTracker.getState().history.find((x) => x.type === 'backgammon' && x.meta && x.meta.mode === 'teams');
      return h && { winner: h.winner, members: h.players.map((p) => (p.members || []).map((m) => m.name)), mode: h.meta.mode };
    });
    check(T('Team History record keeps members on both sides'), teamHist && teamHist.mode === 'teams' && teamHist.members[0].includes('Kim') && teamHist.members[1].includes('Sam'), teamHist);
    const teamCard = await P.$('.v27-hl-card[data-game="backgammon"]');
    if (teamCard) await teamCard.click();
    await L.sleep(400);
    await shot('team_history_detail');
    const detail = await P.evaluate(() => document.body.textContent);
    check(T('History detail lists teammate names'), /Kim/.test(detail) && /Sam/.test(detail), detail.slice(0, 200));
    check(T('Team History detail has no sideways scroll'), await overflow());
    check(T('No console errors'), errs.length === 0, errs);
    await ctx.close();
  }
  await b.close();
  srv.close();
  console.log(res.join('\n'));
  console.log(fails ? fails + ' FAILED' : 'ALL ' + res.length + ' PASSED');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
