// Regression: exiting and deleting an open game must leave Play with 0 open,
// including Ticket to Ride, and the Most Recent card must delete without Resume.
// ROOT=<repo> PORT=<port> [OUT=<shots dir>] node delete_ghost_session.js
const path = require('path');
const L = require('./lib262.js');
const chromePath = require('./chrome_path');
const ROOT = process.env.ROOT || path.join(__dirname, '..');
const PORT = Number(process.env.PORT || 54511);
const OUT = process.env.OUT || '/opt/cursor/artifacts';
L.fs.mkdirSync(OUT, { recursive: true });
const VPS = L.VPS.filter((v) => ['phone402', 'ipadP', 'desk'].includes(v.n));
const res = [];
let fails = 0;
const check = (n, c, x) => { res.push((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : ' :: ' + JSON.stringify(x).slice(0, 500))); if (!c) fails++; };

async function addPlayer(P, name) {
  const has = await P.evaluate((n) => [...document.querySelectorAll('#player-chips .player-chip')].some((c) => c.textContent.includes(n)), name);
  if (!has) {
    await P.fill('#new-player-name', name);
    await P.click('#btn-add-player');
    await L.sleep(120);
  }
}

async function startGame(P, game, players) {
  await P.evaluate((g) => { window.showView('new'); window.selectGame(g); }, game);
  await L.sleep(350);
  for (const name of players) await addPlayer(P, name);
  await P.evaluate(() => document.getElementById('btn-v21-start-scoring').click());
  await L.sleep(650);
}

function snapshot(P) {
  return P.evaluate(() => {
    const sess = window.TallyItSessions ? window.TallyItSessions.listActiveSessions() : [];
    const sec = document.getElementById('v21-active-games-section');
    const resume = document.getElementById('btn-resume-game');
    const count = document.getElementById('v21-active-games-count');
    return {
      view: (document.querySelector('#app-shell .view.active') || {}).id,
      open: sess.length,
      ids: sess.map((s) => s.id),
      types: sess.map((s) => s.gameKey),
      count: count ? count.textContent : '',
      sectionHidden: !sec || sec.hidden || sec.classList.contains('hidden'),
      resumeHidden: !resume || resume.hidden || resume.classList.contains('hidden'),
      focused: window.TallyItSessions ? window.TallyItSessions.getFocusedSessionId() : null,
      legacy: localStorage.getItem('gst_active'),
      current: window.ScoreTracker && window.ScoreTracker.getState().currentGame
    };
  });
}

async function dockDelete(P) {
  await P.click('#v262-delete');
  await L.sleep(200);
  await P.click('#v262-del-confirm');
  await L.sleep(500);
}

async function confirmMostRecentDelete(P) {
  const btn = await P.$('#btn-resume-discard, #btn-resume-game .v21-btn-discard, .home-resume-row .v21-btn-discard');
  if (!btn) return false;
  await btn.click();
  await L.sleep(250);
  const modalOpen = await P.evaluate(() => { const m = document.getElementById('v262-del-modal'); return !!(m && !m.hidden); });
  const confirming = await P.evaluate(() => {
    const b = document.querySelector('#btn-resume-discard, .home-resume-row .v21-btn-discard');
    return !!(b && b.classList.contains('is-confirming'));
  });
  if (modalOpen) await P.click('#v262-del-confirm');
  else if (confirming) await btn.click();
  else return false;
  await L.sleep(500);
  return true;
}

(async () => {
  const srv = L.serve(ROOT, PORT);
  const b = await L.chromium.launch({ executablePath: chromePath(), args: ['--no-sandbox', '--hide-scrollbars'] });
  for (const vp of VPS) {
    const T = (s) => `[${vp.n}] ${s}`;
    const { ctx, P, errs } = await L.open(b, vp, PORT);
    const shot = (name) => P.screenshot({ path: path.join(OUT, `${vp.n}_${name}.png`), fullPage: false });
    const overflow = () => P.evaluate(() => document.documentElement.scrollWidth === innerWidth);

    // (a) Start TTR + 2 other games, exit, delete Most Recent from Play, 0 open, survives reload
    await startGame(P, 'tickettoride', ['Rand', 'Alex']);
    let s = await snapshot(P);
    check(T('Ticket to Ride start creates exactly one open session'), s.open === 1, s);
    await P.evaluate(() => window.TallyItV262.leave());
    await L.sleep(350);
    await startGame(P, 'catan', ['Rand', 'Alex']);
    await P.evaluate(() => window.TallyItV262.leave());
    await L.sleep(350);
    await startGame(P, 'hearts', ['Rand', 'Alex', 'Kim', 'Sam']);
    await P.evaluate(() => window.TallyItV262.leave());
    await L.sleep(400);
    s = await snapshot(P);
    check(T('three games parked in progress'), s.open === 3 && s.view === 'view-new', s);
    await shot('in_progress_three_games');
    const hasDelete = await P.evaluate(() => {
      const row = document.querySelector('.home-resume-row, #btn-resume-game');
      const del = document.querySelector('#btn-resume-discard, .home-resume-row .v21-btn-discard');
      const nested = document.querySelector('#btn-resume-game button');
      return { hasDelete: !!del, nested: !!nested, resumeTag: document.getElementById('btn-resume-game') && document.getElementById('btn-resume-game').tagName, row: !!row };
    });
    check(T('Most Recent card has a Delete control and no nested button'), hasDelete.hasDelete && !hasDelete.nested, hasDelete);
    check(T('Play has no sideways scroll with Most Recent delete'), await overflow());
    await shot('most_recent_with_delete');
    const deleted = await confirmMostRecentDelete(P);
    check(T('Most Recent Delete is tappable from Play'), deleted, deleted);
    s = await snapshot(P);
    check(T('(a) deleting Most Recent promotes the next game and does not require Resume'), s.open === 2 && !s.resumeHidden, s);
    await confirmMostRecentDelete(P);
    await confirmMostRecentDelete(P);
    s = await snapshot(P);
    check(T('(a) deleting remaining Most Recent games leaves 0 open'), s.open === 0 && s.sectionHidden && s.resumeHidden && !s.legacy, s);
    await shot('play_after_most_recent_delete');
    await P.reload({ waitUntil: 'networkidle' });
    await P.evaluate(() => window.__fireAuth('SIGNED_IN', { access_token: 'x', user: { id: 'user-dev-1', email: 'rand@example.com' } }));
    await L.sleep(900);
    s = await snapshot(P);
    check(T('(a) 0 open persists across reload'), s.open === 0 && s.sectionHidden, s);

    // (b) Ticket to Ride dock Delete -> Confirm -> Play with 0 open, survives reload
    await startGame(P, 'tickettoride', ['Rand', 'Alex']);
    s = await snapshot(P);
    check(T('(b) Ticket to Ride start is one session'), s.open === 1, s);
    await dockDelete(P);
    s = await snapshot(P);
    check(T('(b) dock Delete lands on Play with 0 open'), s.view === 'view-new' && s.open === 0 && s.sectionHidden && !s.current, s);
    await P.reload({ waitUntil: 'networkidle' });
    await P.evaluate(() => window.__fireAuth('SIGNED_IN', { access_token: 'x', user: { id: 'user-dev-1', email: 'rand@example.com' } }));
    await L.sleep(900);
    s = await snapshot(P);
    check(T('(b) dock Delete stays gone after reload'), s.open === 0, s);

    // (c) Start TTR, exit, resume, delete -> 0 open, survives reload
    await startGame(P, 'tickettoride', ['Rand', 'Alex']);
    await P.evaluate(() => window.TallyItV262.leave());
    await L.sleep(350);
    s = await snapshot(P);
    check(T('(c) exit leaves Ticket to Ride in progress'), s.open === 1 && !s.resumeHidden, s);
    await P.click('#btn-resume-game');
    await L.sleep(450);
    await dockDelete(P);
    s = await snapshot(P);
    check(T('(c) resume then delete leaves 0 open'), s.view === 'view-new' && s.open === 0 && s.sectionHidden, s);
    await P.reload({ waitUntil: 'networkidle' });
    await P.evaluate(() => window.__fireAuth('SIGNED_IN', { access_token: 'x', user: { id: 'user-dev-1', email: 'rand@example.com' } }));
    await L.sleep(900);
    s = await snapshot(P);
    check(T('(c) resume-then-delete stays gone after reload'), s.open === 0, s);

    // (d) End Game modal Discard
    await startGame(P, 'tickettoride', ['Rand', 'Alex']);
    await P.evaluate(() => window.openEndGameModal && window.openEndGameModal());
    await L.sleep(250);
    const discarded = await P.evaluate(() => {
      if (typeof window.v21DiscardWithoutSaving === 'function') {
        const first = window.v21DiscardWithoutSaving();
        if (first === false) return window.v21DiscardWithoutSaving();
        return first;
      }
      return window.discardGame();
    });
    // If the Log sheet has no Discard control, the handler still discards the focused game.
    await L.sleep(500);
    s = await snapshot(P);
    check(T('(d) End Game Discard leaves 0 open'), discarded !== false && s.open === 0 && s.sectionHidden && s.view === 'view-new', { discarded, s });
    await P.reload({ waitUntil: 'networkidle' });
    await P.evaluate(() => window.__fireAuth('SIGNED_IN', { access_token: 'x', user: { id: 'user-dev-1', email: 'rand@example.com' } }));
    await L.sleep(900);
    s = await snapshot(P);
    check(T('(d) End Game Discard stays gone after reload'), s.open === 0, s);

    check(T('no console or page errors'), errs.length === 0, errs);
    await ctx.close();
  }
  await b.close();
  srv.close();
  console.log(res.join('\n'));
  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
