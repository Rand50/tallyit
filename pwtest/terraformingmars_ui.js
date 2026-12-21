// Terraforming Mars UI suite: Play tile, Setup, scoring, History.
// ROOT=<repo> PORT=<port> [OUT=<shots dir>] node terraformingmars_ui.js
const path = require('path');
const L = require('./lib262.js');
const chromePath = require('./chrome_path');
const ROOT = process.env.ROOT || path.join(__dirname, '..');
const PORT = Number(process.env.PORT || 54491);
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
    await L.sleep(140);
  }
}

(async () => {
  const srv = L.serve(ROOT, PORT);
  const b = await L.chromium.launch({ executablePath: chromePath(), args: ['--no-sandbox', '--hide-scrollbars'] });
  for (const vp of VPS) {
    const T = (s) => `[${vp.n}] ${s}`;
    const { ctx, P, errs } = await L.open(b, vp, PORT);
    const shot = (name) => P.screenshot({ path: `${OUT}/tm_${vp.n}_${name}.png`, fullPage: false });
    const overflow = () => P.evaluate(() => document.documentElement.scrollWidth === innerWidth);

    await P.evaluate(() => window.showView('new'));
    await L.sleep(500);
    const tile = await P.evaluate(() => {
      const cards = [...document.querySelectorAll('#game-grid .game-card')];
      const c = cards.find((x) => x.dataset.game === 'terraformingmars');
      const im = c && c.querySelector('img.game-art');
      return {
        n: cards.length,
        names: cards.map((x) => x.querySelector('.overlay').textContent.trim()),
        ok: !!(im && im.complete && im.naturalWidth > 0),
        src: im && im.getAttribute('src'),
        overlay: c && c.querySelector('.overlay') && c.querySelector('.overlay').textContent.trim()
      };
    });
    check(T('Play shows Terraforming Mars among the tiles'), tile.names.includes('Terraforming Mars'), tile.names);
    check(T('Terraforming Mars tile loads official box art'), tile.ok && tile.src === 'assets/games/terraformingmars.svg', tile);
    await P.evaluate(() => { const c = document.querySelector('#game-grid .game-card[data-game="terraformingmars"]'); if (c) c.scrollIntoView({ block: 'center' }); });
    await L.sleep(200);
    await shot('play');
    check(T('Play has no sideways scroll'), await overflow());

    await P.click('#game-grid .game-card[data-game="terraformingmars"]');
    await L.sleep(400);
    await addPlayer(P, 'Rand');
    await addPlayer(P, 'Audrey');
    await addPlayer(P, 'Alex');
    const setup = await P.evaluate(() => ({
      cls: document.getElementById('setup-screen').className,
      body: document.body.className,
      maps: [...document.querySelectorAll('#tm-setup .tm-setup-map')].map((b) => b.textContent.trim()),
      cubes: document.querySelectorAll('#tm-setup .tm-setup-cube').length
    }));
    check(T('Setup uses setup-theme-terraformingmars'), /setup-theme-terraformingmars/.test(setup.cls) && !/theme-terraformingmars/.test(setup.body), setup);
    check(T('Setup offers Tharsis, Hellas, Elysium and player cubes'), setup.maps.join(',') === 'Tharsis,Hellas,Elysium' && setup.cubes >= 15, setup);
    await P.evaluate(() => { const el = document.getElementById('tm-setup'); if (el) el.scrollIntoView({ block: 'center' }); });
    await L.sleep(200);
    await shot('setup');
    check(T('Setup has no sideways scroll'), await overflow());

    await P.click('#btn-v21-start-scoring');
    await L.sleep(700);
    const started = await P.evaluate(() => {
      const g = window.ScoreTracker.getState().currentGame;
      return {
        view: document.querySelector('.view.active') && document.querySelector('.view.active').id,
        body: document.body.className,
        type: g && g.type,
        map: g && g.tm && g.tm.map,
        tr: g && g.tm && g.tm.players.map((p) => p.tr),
        shell: !!document.getElementById('tm-shell') && getComputedStyle(document.getElementById('tm-shell')).display !== 'none',
        globe: !!document.querySelector('#tm-shell .tm-globe-art') && document.querySelector('#tm-shell .tm-globe-art').naturalWidth > 0,
        hex: [...document.querySelectorAll('#tm-tiles img')].every((im) => im.complete && im.naturalWidth > 0),
        dock: [...document.querySelectorAll('#v262-ctl .v262-lbl')].map((x) => x.textContent.trim()).join('|'),
        nav: [...document.querySelectorAll('.bottom-nav button')].map((x) => x.textContent.trim()).join('|'),
        ms: document.getElementById('tm-ms-h') && document.getElementById('tm-ms-h').textContent,
        awards: document.getElementById('tm-aw-h') && document.getElementById('tm-aw-h').textContent
      };
    });
    check(T('Start opens Terraforming Mars scoring'), started.view === 'view-active' && /theme-terraformingmars/.test(started.body) && started.type === 'terraformingmars' && started.shell, started);
    check(T('Scoring uses TR globe and transparent hex art'), started.globe && started.hex, started);
    check(T('2-5 players start at TR 20 on Tharsis'), started.map === 'tharsis' && started.tr && started.tr.every((n) => n === 20), started);
    check(T('Dock is Undo Leave Log Delete'), started.dock === 'Undo|Leave|Log|Delete', started.dock);
    check(T('Milestones and Awards strips are present'), /Milestones/.test(started.ms || '') && /Awards/.test(started.awards || ''), started);

    await P.click('#tm-tr-plus');
    await L.sleep(120);
    await P.click('#tm-tiles .tm-tile[data-field="greeneries"] .tm-step[data-delta="1"]');
    await L.sleep(80);
    await P.click('#tm-tiles .tm-tile[data-field="greeneries"] .tm-step[data-delta="1"]');
    await L.sleep(80);
    await P.click('#tm-ms-row .tm-ms[data-ms="terraformer"]');
    await L.sleep(80);
    await P.click('#tm-aw-list .tm-aw-name');
    await L.sleep(80);
    await P.click('#tm-aw-list .tm-aw-slot-btn.is-first');
    await L.sleep(120);
    const scored = await P.evaluate(() => {
      const g = window.ScoreTracker.getState().currentGame.tm;
      const Lgc = window.TerraformingMarsLogic;
      return {
        tr: g.players[0].tr,
        greeneries: g.players[0].greeneries,
        ms: g.milestones.terraformer,
        funded: g.awards.landlord && g.awards.landlord.funded,
        first: g.awards.landlord && g.awards.landlord.first,
        vp: Lgc.playerVP(g, 0).totalVP,
        standings: [...document.querySelectorAll('#tm-standings .tm-seat-vp')].map((x) => x.textContent)
      };
    });
    check(T('Scoring updates TR, greeneries, milestone and award'), scored.tr === 21 && scored.greeneries === 2 && scored.ms === 0 && scored.funded && scored.first.includes(0), scored);
    const tileFit = await P.evaluate(() => {
      return [...document.querySelectorAll('#tm-tiles .tm-tile')].map((tile) => {
        const img = tile.querySelector('img').getBoundingClientRect();
        const steps = [...tile.querySelectorAll('.tm-step')].map((b) => b.getBoundingClientRect());
        const overlap = steps.some((s) => !(img.right <= s.left || img.left >= s.right || img.bottom <= s.top || img.top >= s.bottom));
        const score = tile.querySelector('.tm-tile-score').getBoundingClientRect();
        const scoreOverlap = !(img.right <= score.left + 1 || img.left >= score.right - 1 || img.bottom <= score.top + 1 || img.top >= score.bottom - 1);
        const stepOverlap = steps.some((s) => !(img.right <= s.left + 1 || img.left >= s.right - 1 || img.bottom <= s.top + 1 || img.top >= s.bottom - 1));
        return { field: tile.dataset.field, overlap: stepOverlap || scoreOverlap };
      });
    });
    check(T('VP hex tokens have no overlap with -/+ or the score box'), tileFit.every((t) => !t.overlap), tileFit);
    const jumps = await P.evaluate(() => [...document.querySelectorAll('#tm-tr .tm-jump')].map((b) => b.textContent.trim()));
    check(T('TR jumps are only -5 and +5'), jumps.join(',') === '−5,+5' || jumps.join(',') === '-5,+5', jumps);
    const chrome = await P.evaluate(() => {
      const chassis = document.querySelector('.tm-chassis').getBoundingClientRect();
      const jumps = [...document.querySelectorAll('#tm-tr .tm-jump, #tm-tr .tm-step')].map((b) => b.getBoundingClientRect());
      const inside = jumps.every((r) => r.top >= chassis.top - 1 && r.bottom <= chassis.bottom + 1 && r.left >= chassis.left - 1 && r.right <= chassis.right + 1);
      const ms = [...document.querySelectorAll('#tm-ms-row .tm-ms')].map((b) => Math.round(b.getBoundingClientRect().height));
      const claimed = document.querySelector('#tm-ms-row .tm-ms.is-claimed');
      const vp = claimed && claimed.querySelector('.tm-ms-vp');
      const wrap = vp ? vp.getBoundingClientRect().top - claimed.getBoundingClientRect().top > 18 : false;
      const note = document.getElementById('tm-aw-note');
      const tiles = [...document.querySelectorAll('#tm-tiles .tm-tile')].map((t) => t.getBoundingClientRect());
      const dock = document.getElementById('v262-ctl');
      const dockBox = dock ? dock.getBoundingClientRect() : null;
      const dockOverlap = !!(dockBox && tiles.some((t) => t.bottom > dockBox.top + 1 && t.top < dockBox.bottom - 1));
      return { inside, ms, wrap, note: !!note, dockOverlap, dockTop: dockBox && dockBox.top, tileBottom: Math.max(...tiles.map((t) => t.bottom)) };
    });
    check(T('TR steppers sit inside the bronze chassis'), chrome.inside, chrome);
    check(T('Milestone badges share one height and +5 stays on one line'), chrome.ms.length === 5 && chrome.ms.every((h) => h === chrome.ms[0]) && !chrome.wrap, chrome);
    check(T('Awards card has no helper sentence'), !chrome.note, chrome);
    if (vp.n === 'desk') check(T('Desktop 1440 VP tiles sit fully above the floating dock'), !chrome.dockOverlap, chrome);
    await P.evaluate(() => { window.scrollTo(0, 0); const v = document.getElementById('view-active'); if (v) v.scrollTop = 0; });
    await L.sleep(200);
    await shot('score');
    await P.evaluate(() => { const el = document.getElementById('tm-tiles'); if (el) el.scrollIntoView({ block: 'center' }); });
    await L.sleep(200);
    await shot('score_tiles');
    await P.evaluate(() => { window.scrollTo(0, 0); const v = document.getElementById('view-active'); if (v) v.scrollTop = 0; });
    await L.sleep(120);
    check(T('Score screen has no sideways scroll'), await overflow());

    const topCtl = await P.evaluate(() => {
      const nodes = [...document.querySelectorAll('#tm-shell button, #tm-shell input')].filter((e) => e.checkVisibility({ checkVisibilityCSS: true }));
      return Math.min(...nodes.map((e) => e.getBoundingClientRect().top));
    });
    if (vp.n === 'phone402') check(T('iPhone first control sits at or below 112px'), topCtl >= 112, topCtl);

    const small = await P.evaluate(() => [...document.querySelectorAll('#tm-shell button, #tm-shell input, #v262-ctl button, .bottom-nav button')]
      .filter((e) => e.checkVisibility({ checkVisibilityCSS: true }))
      .map((e) => { const r = e.getBoundingClientRect(); return { t: (e.getAttribute('aria-label') || e.textContent || e.id).trim().slice(0, 40), w: Math.round(r.width), h: Math.round(r.height) }; })
      .filter((x) => x.w < 44 || x.h < 44));
    check(T('Every visible control is at least 44px'), small.length === 0, small);

    await P.evaluate(() => { window.scrollTo(0, 1e7); const v = document.getElementById('view-active'); if (v) v.scrollTop = v.scrollHeight; });
    await L.sleep(200);
    const scan = await P.evaluate(L.overlapScan, { atBottom: true });
    check(T('No overlapping controls at scroll end'), scan.pairs.length === 0 && scan.covered.length === 0, { pairs: scan.pairs.slice(0, 6), covered: scan.covered.slice(0, 6) });

    await P.click('#v262-log');
    await L.sleep(400);
    const logOpen = await P.evaluate(() => {
      const m = document.getElementById('v21-end-game-modal');
      return m && !m.hidden && /Terraforming Mars/.test(m.textContent || '');
    });
    check(T('Log sheet opens for Terraforming Mars'), logOpen);
    await P.evaluate(() => window.TallyLogSheet && TallyLogSheet.logGame());
    await L.sleep(700);
    await P.click('#nav-history');
    await L.sleep(500);
    const hist = await P.evaluate(() => {
      const h = window.ScoreTracker.getState().history.find((x) => x.type === 'terraformingmars');
      return {
        found: !!h,
        winner: h && h.winner,
        breakdown: h && h.players && h.players[0] && h.players[0].tr != null && h.players[0].cardVP != null,
        card: !!document.querySelector('.v27-hl-card[data-game="terraformingmars"], [data-game="terraformingmars"]')
      };
    });
    check(T('History stores a Terraforming Mars record with VP breakdown'), hist.found && hist.breakdown, hist);
    await shot('history');
    if (hist.card) {
      await P.click('.v27-hl-card[data-game="terraformingmars"]');
      await L.sleep(400);
      const detail = await P.evaluate(() => {
        const sheet = document.getElementById('v26-hist-sheet');
        return { open: sheet && !sheet.hidden, text: sheet ? sheet.textContent : '' };
      });
      check(T('History detail shows Terraforming Mars categories'), detail.open && /TR|Greeneries|Card VP/.test(detail.text), detail.text && detail.text.slice(0, 200));
      await shot('history_detail');
    }

    const realErrs = errs.filter((e) => !/favicon|Download the React DevTools/i.test(e));
    check(T('Zero console or page errors'), realErrs.length === 0, realErrs);
    await ctx.close();
  }
  await b.close();
  srv.close();
  console.log(res.join('\n'));
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
