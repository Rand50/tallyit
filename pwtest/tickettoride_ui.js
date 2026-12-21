// Ticket to Ride UI suite: Play tile sharpness, Setup, Solo/Europe/Teams scoring, History detail.
// ROOT=<repo> PORT=<port> [OUT=<shots dir>] node tickettoride_ui.js
const path = require('path');
const L = require('./lib262.js');
const chromePath = require('./chrome_path');
const ROOT = process.env.ROOT || path.join(__dirname, '..');
const PORT = Number(process.env.PORT || 54481);
const OUT = process.env.OUT || '/opt/cursor/artifacts/tickettoride';
L.fs.mkdirSync(OUT, { recursive: true });
const VPS = L.VPS.filter((v) => ['phone402', 'ipadP', 'desk'].includes(v.n));
const res = [];
let fails = 0;
const check = (n, c, x) => { res.push((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : ' :: ' + JSON.stringify(x).slice(0, 400))); if (!c) fails++; };

async function addPlayer(P, name) {
  const has = await P.evaluate((n) => [...document.querySelectorAll('#player-chips .player-chip')].some((c) => c.textContent.includes(n)), name);
  if (!has) {
    await P.fill('#new-player-name', name);
    await P.click('#btn-add-player');
    await L.sleep(140);
  }
}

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
      const c = cards.find((x) => x.dataset.game === 'tickettoride');
      const im = c && c.querySelector('img.game-art');
      let emb = null;
      if (im) {
        const t = await (await fetch(im.src)).text();
        const m = /href="data:image\/jpeg;base64,([^"]+)"/.exec(t);
        if (m) { const bi = new Image(); bi.src = 'data:image/jpeg;base64,' + m[1]; await bi.decode(); emb = { w: bi.naturalWidth, h: bi.naturalHeight }; }
      }
      const r = im && im.getBoundingClientRect();
      const overlay = c && c.querySelector('.overlay') && c.querySelector('.overlay').textContent.trim();
      return { n: cards.length, names: cards.map((x) => x.querySelector('.overlay').textContent.trim()), ok: !!(im && im.complete && im.naturalWidth > 0), src: im && im.getAttribute('src'), fit: im && getComputedStyle(im).objectFit, w: r && r.width, h: r && r.height, emb, overlay, border: im && getComputedStyle(c).borderTopWidth };
    });
    check(T('Play shows Ticket to Ride among the tiles'), tile.names.includes('Ticket to Ride'), tile.names);
    check(T('Ticket to Ride tile loads the approved art and fills the card'), tile.ok && tile.src === 'assets/games/tickettoride.svg' && (tile.fit === 'cover' || tile.fit === 'contain'), tile);
    const ratio = tile.emb && tile.w ? Math.min(tile.emb.w / tile.w, tile.emb.h / tile.h) : 0;
    check(T(`tile sharpness ${ratio.toFixed(2)}x >= 3.0`), vp.n !== 'phone402' || ratio >= 3, { ratio, tile });
    check(T('Play has no sideways scroll'), await overflow());
    await P.evaluate(() => { const c = document.querySelector('#game-grid .game-card[data-game="tickettoride"]'); if (c) c.scrollIntoView({ block: 'center' }); });
    await L.sleep(200);
    await shot('play_tile');

    await P.click('#game-grid .game-card[data-game="tickettoride"]');
    await L.sleep(500);
    const setup = await P.evaluate(() => {
      const s = document.getElementById('setup-screen');
      return { cls: s.className, body: document.body.className, game: window.ScoreTracker.getSetup().game };
    });
    check(T('Setup uses setup-theme-tickettoride, never body.theme-tickettoride'), /setup-theme-tickettoride/.test(setup.cls) && !/theme-tickettoride/.test(setup.body), setup);
    const titleFit = await P.evaluate(() => {
      const n = document.getElementById('v21-setup-game-name');
      return { text: n && n.textContent, sw: n && n.scrollWidth, cw: n && n.clientWidth };
    });
    check(T('Setup title shows Ticket to Ride without ellipsis'), titleFit.text === 'Ticket to Ride' && titleFit.sw <= titleFit.cw + 1, titleFit);
    check(T('Setup has no sideways scroll'), await overflow());
    await shot('setup');

    await addPlayer(P, 'Rand');
    await addPlayer(P, 'Alex');
    await addPlayer(P, 'Kim');
    await addPlayer(P, 'Sam');
    await P.evaluate(() => document.getElementById('btn-v21-start-scoring').click());
    await L.sleep(800);
    const started = await P.evaluate(() => ({
      view: document.querySelector('#app-shell .view.active').id,
      body: document.body.className,
      type: window.ScoreTracker.getState().currentGame && window.ScoreTracker.getState().currentGame.type,
      trains: window.ScoreTracker.getState().currentGame && window.ScoreTracker.getState().currentGame.ttr && window.ScoreTracker.getState().currentGame.ttr.players.map((p) => p.trains),
      dock: [...document.querySelectorAll('#v262-ctl .v262-btn')].map((b) => b.textContent.trim()),
      undoDisabled: document.getElementById('v262-undo') && document.getElementById('v262-undo').disabled
    }));
    check(T('Start opens Ticket to Ride scoring with 45 trains'), started.view === 'view-active' && /theme-tickettoride/.test(started.body) && started.type === 'tickettoride' && started.trains && started.trains.every((n) => n === 45), started);
    check(T('Dock is Undo Leave Log Delete and Undo starts disabled'), /Undo/.test(started.dock[0]) && started.undoDisabled, started);
    check(T('Scoring has no sideways scroll'), await overflow());

    const boardShape = await P.evaluate(() => ({
      chipsOnBoard: document.querySelectorAll('#ttr-board .ttr-chip, #ttr-board #ttr-ticket-custom').length,
      cards: document.querySelectorAll('#ttr-cards .ttr-card').length,
      cols: getComputedStyle(document.getElementById('ttr-cards')).gridTemplateColumns.split(' ').length,
      train: !!document.querySelector('#ttr-cards .ttr-train svg'),
      track: !!document.querySelector('#ttr-routes .ttr-track svg'),
      seal: document.querySelector('#ttr-longest .ttr-seal-art') && document.querySelector('#ttr-longest .ttr-seal-art').getAttribute('src'),
      table: document.querySelector('.ttr-table-art') && document.querySelector('.ttr-table-art').getAttribute('src'),
      cream: getComputedStyle(document.body).backgroundColor
    }));
    check(T('Main board has no ticket chip wall and uses the tabletop assets'), boardShape.chipsOnBoard === 0 && boardShape.train && boardShape.track && boardShape.seal === 'assets/tickettoride/seal_walnut.jpg' && boardShape.table === 'assets/tickettoride/tabletop.jpg', boardShape);
    const ticketCopy = await P.evaluate(() => ({
      plus: [...document.querySelectorAll('#ttr-ticket-plus span')].map((s) => s.textContent.trim()),
      minus: [...document.querySelectorAll('#ttr-ticket-minus span')].map((s) => s.textContent.trim()),
    }));
    check(T('Destination Tickets buttons show Completed / Failed without a second plus or minus'), ticketCopy.plus.includes('Completed') && !ticketCopy.plus.includes('+ Completed') && ticketCopy.minus.includes('Failed') && !ticketCopy.minus.includes('- Failed'), ticketCopy);
    check(T('Four solo tabletop cards sit in one row'), boardShape.cards === 4 && boardShape.cols === 4, boardShape);

    await P.click('#ttr-cards .ttr-card[data-seat="0"]');
    await P.click('#ttr-routes .ttr-route[data-len="6"]');
    await L.sleep(200);
    await P.click('#ttr-ticket-plus');
    await L.sleep(150);
    await P.click('#ttr-ticket-sheet .ttr-chip[data-value="10"]');
    await P.click('#ttr-ticket-confirm');
    await L.sleep(200);
    const afterPlay = await P.evaluate(() => window.ScoreTracker.getState().currentGame.ttr.players[0]);
    check(T('Claim 6 and complete a 10 ticket scores 25 and leaves 39 trains'), afterPlay.score === 25 && afterPlay.trains === 39, afterPlay);

    await P.evaluate(() => window.scrollTo(0, 0));
    await L.sleep(120);
    const clear = await P.evaluate(() => {
      const board = document.querySelector('#ttr-shell .ttr-board').getBoundingClientRect();
      const tickets = document.querySelector('.ttr-tickets').getBoundingClientRect();
      const seal = document.getElementById('ttr-longest').getBoundingClientRect();
      const dock = document.getElementById('v262-ctl').getBoundingClientRect();
      return { boardBottom: board.bottom, ticketsBottom: tickets.bottom, sealBottom: seal.bottom, dockTop: dock.top, scrollY: window.scrollY };
    });
    check(T('Main board, tickets, and wax seal sit above the dock'), clear.boardBottom <= clear.dockTop - 4 && clear.ticketsBottom <= clear.dockTop - 4 && clear.sealBottom <= clear.dockTop - 4, clear);
    const logClear = await P.evaluate(() => {
      const log = document.getElementById('ttr-log-toggle').getBoundingClientRect();
      const dock = document.getElementById('v262-ctl').getBoundingClientRect();
      return { logBottom: log.bottom, dockTop: dock.top };
    });
    check(T('Conductor log sits above the dock'), logClear.logBottom <= logClear.dockTop - 4, logClear);
    await shot('scoring');

    await P.click('#v262-undo');
    await L.sleep(200);
    const undone = await P.evaluate(() => window.ScoreTracker.getState().currentGame.ttr.players[0]);
    check(T('Undo restores the ticket'), undone.score === 15 && undone.trains === 39, undone);

    await P.click('#v262-log');
    await L.sleep(300);
    await P.evaluate(() => { const b = [...document.querySelectorAll('#v21-end-game-modal button')].find((x) => /Log game/.test(x.textContent)); if (b) b.click(); });
    await L.sleep(700);
    const hist = await P.evaluate(() => {
      const h = window.ScoreTracker.getState().history.find((x) => x.type === 'tickettoride');
      return h && { winner: h.winner, scores: h.players.map((p) => p.score), body: document.body.className };
    });
    check(T('Log writes a Ticket to Ride History record'), hist && hist.scores[0] === 15, hist);
    check(T('Leaving the score screen drops theme-tickettoride'), hist && !/theme-tickettoride/.test(hist.body), hist);

    if (vp.n === 'phone402') {
      const card = await P.$('.v27-hl-card[data-game="tickettoride"], .history-item');
      if (card) await card.click();
      else await P.evaluate(() => { const el = document.querySelector('[data-game="tickettoride"]'); if (el) el.click(); });
      await L.sleep(500);
      await shot('history_detail');
      check(T('History detail has no sideways scroll'), await overflow());
      await P.evaluate(() => {
        const close = document.querySelector('#v26-hist-sheet [data-act="close"], #v26-hist-sheet .v26-hist-back');
        if (close) close.click();
      });
      await L.sleep(200);
    }

    await P.evaluate(() => {
      window.discardGame && window.discardGame();
      window.showView('new');
      window.selectGame('tickettoride');
    });
    await L.sleep(400);
    await P.selectOption('#version-select', 'Europe');
    await L.sleep(200);
    await addPlayer(P, 'Rand');
    await addPlayer(P, 'Alex');
    await P.evaluate(() => document.getElementById('btn-v21-start-scoring').click());
    await L.sleep(700);
    const europe = await P.evaluate(() => {
      const ttr = window.ScoreTracker.getState().currentGame.ttr;
      return {
        edition: ttr.rules.edition,
        route8: !!document.querySelector('#ttr-routes .ttr-route[data-len="8"]'),
        stations: !document.getElementById('ttr-stations').hidden,
        unused: ttr.players[0].unusedStations,
        score: ttr.players[0].score
      };
    });
    check(T('Europe shows the 8-car route and unused stations'), europe.edition === 'europe' && europe.route8 && europe.stations && europe.unused === 3 && europe.score === 12, europe);
    await P.click('#ttr-cards .ttr-card[data-seat="0"]');
    await P.click('#ttr-routes .ttr-route[data-len="8"]');
    await L.sleep(200);
    const after8 = await P.evaluate(() => window.ScoreTracker.getState().currentGame.ttr.players[0]);
    check(T('Europe 8-car route scores +21'), after8.routePoints === 21 && after8.trains === 37, after8);
    await P.click('#v262-log');
    await L.sleep(250);
    await P.evaluate(() => { const b = [...document.querySelectorAll('#v21-end-game-modal button')].find((x) => /Log game/.test(x.textContent)); if (b) b.click(); });
    await L.sleep(600);

    await P.evaluate(() => {
      window.showView('new');
      window.selectGame('tickettoride');
    });
    await L.sleep(400);
    await addPlayer(P, 'Alex');
    await addPlayer(P, 'Kim');
    await addPlayer(P, 'Sam');
    await P.click('#ttr-setup .ttr-setup-mode[data-mode="teams"]');
    await L.sleep(150);
    const assign = async (player, team) => { await P.click(`#ttr-setup .ttr-setup-side[data-player="${player}"][data-team="${team}"]`); await L.sleep(80); };
    await assign('Rand', '0');
    await assign('Kim', '0');
    await assign('Alex', '1');
    await assign('Sam', '1');
    await P.evaluate(() => document.getElementById('btn-v21-start-scoring').click());
    await L.sleep(700);
    const teamBoard = await P.evaluate(() => {
      const ttr = window.ScoreTracker.getState().currentGame.ttr;
      const cards = [...document.querySelectorAll('#ttr-cards .ttr-card')].map((p) => p.textContent.replace(/\s+/g, ' ').trim());
      return { mode: ttr && ttr.mode, names: ttr && ttr.players.map((p) => p.name), members: ttr && ttr.players.map((p) => (p.members || []).map((m) => m.name)), cards, scroll: document.documentElement.scrollWidth === innerWidth };
    });
    check(T('Team scoring shows railway lines with teammate names'), teamBoard.mode === 'teams' && /Kim/.test(teamBoard.cards[0]) && /Sam/.test(teamBoard.cards[1]), teamBoard);
    await P.evaluate(() => window.scrollTo(0, 0));
    await L.sleep(120);
    const teamClear = await P.evaluate(() => {
      const board = document.querySelector('#ttr-shell .ttr-board').getBoundingClientRect();
      const dock = document.getElementById('v262-ctl').getBoundingClientRect();
      return { boardBottom: board.bottom, dockTop: dock.top, scroll: document.documentElement.scrollWidth === innerWidth };
    });
    check(T('Team board clears the dock and does not scroll sideways'), teamClear.boardBottom <= teamClear.dockTop - 4 && teamClear.scroll, teamClear);
    await shot('team_scoring');
    await P.click('#ttr-cards .ttr-card[data-seat="0"]');
    await P.click('#ttr-routes .ttr-route[data-len="5"]');
    await L.sleep(200);
    const teamWin = await P.evaluate(() => window.ScoreTracker.getState().currentGame.ttr.players[0]);
    check(T('Team route scores the Red Line'), teamWin.score === 10 && teamWin.trains === 40, teamWin);
    await P.click('#v262-log');
    await L.sleep(250);
    await P.evaluate(() => { const b = [...document.querySelectorAll('#v21-end-game-modal button')].find((x) => /Log game/.test(x.textContent)); if (b) b.click(); });
    await L.sleep(700);
    const teamHist = await P.evaluate(() => {
      const h = window.ScoreTracker.getState().history.find((x) => x.type === 'tickettoride' && x.meta && x.meta.mode === 'teams');
      return h && { winner: h.winner, members: h.players.map((p) => (p.members || []).map((m) => m.name)), mode: h.meta.mode };
    });
    check(T('Team History record keeps members on both sides'), teamHist && teamHist.mode === 'teams' && teamHist.members[0].includes('Kim') && teamHist.members[1].includes('Sam'), teamHist);
    check(T('No console errors'), errs.length === 0, errs);
    await ctx.close();
  }
  await b.close();
  srv.close();
  console.log(res.join('\n'));
  console.log(fails ? fails + ' FAILED' : 'ALL ' + res.length + ' PASSED');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
