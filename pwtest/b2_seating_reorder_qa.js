// Game Setup seating reorder QA for Between Two Castles / Cities.
// ROOT=<repo> PORT=<port> OUT=<dir> node b2_seating_reorder_qa.js
const path = require('path');
const L = require('./lib262.js');
const chromePath = require('./chrome_path');
const ROOT = process.env.ROOT || path.join(__dirname, '..');
const PORT = Number(process.env.PORT || 54685);
const OUT = process.env.OUT || '/opt/cursor/artifacts/b2-seating-reorder-qa';
L.fs.mkdirSync(OUT, { recursive: true });

const PHONE = { n: 'phone402', w: 402, h: 874, s: 3, m: true, top: 62, bottom: 34 };
const IPAD = { n: 'ipadP', w: 820, h: 1180, s: 2, m: true, top: 24, bottom: 20 };
const DESK = { n: 'desk', w: 1440, h: 900, s: 1, m: false, top: 0, bottom: 0 };

const res = [];
let fails = 0;
const check = (n, c, x) => {
  res.push((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : ' :: ' + JSON.stringify(x).slice(0, 700)));
  if (!c) fails++;
};

async function addPlayer(P, name) {
  const has = await P.evaluate((n) => [...document.querySelectorAll('#player-chips .player-chip, #player-chips .seat-row')].some((c) => c.textContent.includes(n)), name);
  if (!has) {
    await P.fill('#new-player-name', name);
    await P.click('#btn-add-player');
    await L.sleep(140);
  }
}

async function ensureFour(P, names) {
  for (const n of names) await addPlayer(P, n);
}

async function openSetup(b, vp, gameId) {
  const opened = await L.open(b, vp, PORT);
  await opened.P.evaluate(() => window.showView('new'));
  await L.sleep(350);
  await opened.P.click(`#game-grid .game-card[data-game="${gameId}"]`);
  await L.sleep(400);
  return opened;
}

async function seatingState(P) {
  return P.evaluate(() => {
    const rows = [...document.querySelectorAll('#player-chips .seat-row')];
    const preview = document.getElementById('setup-seating-preview');
    const hint = document.getElementById('setup-seating-hint');
    const cta = document.getElementById('v21-sticky-cta');
    const nav = document.querySelector('.bottom-nav');
    const search = document.getElementById('setup-friend-search');
    const moves = [...document.querySelectorAll('.seat-move')].map((b) => {
      const r = b.getBoundingClientRect();
      return { w: Math.round(r.width), h: Math.round(r.height), disabled: b.disabled, label: b.getAttribute('aria-label') };
    });
    const overlap = (a, b) => {
      if (!a || !b) return false;
      const A = a.getBoundingClientRect(), B = b.getBoundingClientRect();
      return !(A.right <= B.left + 1 || A.left >= B.right - 1 || A.bottom <= B.top + 1 || A.top >= B.bottom - 1);
    };
    return {
      names: rows.map((r) => (r.querySelector('.seat-identity') || r).textContent.replace(/\s+/g, ' ').trim()),
      seats: rows.map((r) => (r.querySelector('.seat-num') || {}).textContent),
      previewTitle: preview && preview.querySelector('.setup-seating-preview-title') && preview.querySelector('.setup-seating-preview-title').textContent,
      previewItems: preview ? [...preview.querySelectorAll('li')].map((li) => li.textContent) : [],
      previewHidden: !preview || preview.hidden,
      hintHidden: !hint || hint.hidden,
      moveCount: moves.length,
      minMove: moves.reduce((m, b) => Math.min(m, b.w, b.h), 99),
      firstUpDisabled: !!(rows[0] && rows[0].querySelector('.seat-move[data-dir="-1"]') && rows[0].querySelector('.seat-move[data-dir="-1"]').disabled),
      lastDownDisabled: !!(rows.length && rows[rows.length - 1].querySelector('.seat-move[data-dir="1"]') && rows[rows.length - 1].querySelector('.seat-move[data-dir="1"]').disabled),
      searchValue: search ? search.value : null,
      overflow: document.documentElement.scrollWidth === innerWidth,
      previewCtaOverlap: overlap(preview, cta),
      previewNavOverlap: overlap(preview, nav),
      chipsCtaOverlap: overlap(document.getElementById('player-chips'), cta),
      previewColor: preview ? getComputedStyle(preview).color : '',
      previewBg: preview ? getComputedStyle(preview).backgroundColor : '',
      previewTitleColor: preview && preview.querySelector('.setup-seating-preview-title') ? getComputedStyle(preview.querySelector('.setup-seating-preview-title')).color : ''
    };
  });
}

async function scrollPreviewIntoView(P) {
  await P.evaluate(() => {
    const el = document.getElementById('setup-seating-preview') || document.getElementById('player-chips');
    if (el && el.scrollIntoView) el.scrollIntoView({ block: 'center' });
  });
  await L.sleep(200);
}

(async () => {
  const srv = L.serve(ROOT, PORT);
  const b = await L.chromium.launch({ executablePath: chromePath(), args: ['--no-sandbox', '--hide-scrollbars'] });

  {
    const { ctx, P, errs } = await openSetup(b, PHONE, 'betweentwocastles');
    await ensureFour(P, ['Rand', 'Audrey', 'Sam', 'Mia']);
    await scrollPreviewIntoView(P);
    const before = await seatingState(P);
    check('Castles phone shows 4 seat rows and Castle teams preview', before.names.length >= 4 && before.previewTitle === 'Castle teams' && before.previewItems.length >= 3 && !before.previewHidden, before);
    check('Castles phone move buttons are at least 44px', before.minMove >= 44, before);
    check('Castles phone first up and last down are disabled', before.firstUpDisabled && before.lastDownDisabled, before);
    check('Castles phone has no sideways scroll', before.overflow, before);
    check('Castles phone preview does not overlap Ready bar or nav', !before.previewCtaOverlap && !before.previewNavOverlap, before);
    check('Castles phone preview text is readable on the setup theme', before.previewTitleColor && before.previewTitleColor !== 'rgba(0, 0, 0, 0)' && before.previewBg !== before.previewTitleColor, before);
    await P.screenshot({ path: path.join(OUT, '01-b2castles-setup-phone.png'), fullPage: false });

    await P.evaluate(() => {
      const input = document.getElementById('setup-friend-search');
      if (!input) return;
      input.value = 'aud';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await L.sleep(120);
    const movedName = before.names[1];
    await P.click('#player-chips .seat-row:nth-child(2) .seat-move[data-dir="-1"]');
    await L.sleep(200);
    await scrollPreviewIntoView(P);
    const after = await seatingState(P);
    check('Castles reorder moves the second player up', after.names[0] === movedName && after.names[1] === before.names[0], { before: before.names, after: after.names });
    check('Castles preview updates after reorder', after.previewItems.join('|') !== before.previewItems.join('|'), { before: before.previewItems, after: after.previewItems });
    check('Friend search input survives reorder', after.searchValue === 'aud', after);
    await P.screenshot({ path: path.join(OUT, '02-b2castles-after-reorder-phone.png'), fullPage: false });

    await P.click('#btn-v21-start-scoring');
    await L.sleep(800);
    const started = await P.evaluate(() => {
      const g = window.ScoreTracker.getState().currentGame;
      const s = g && (g.btc || g);
      return {
        type: g && g.type,
        players: (s.players || []).map((p) => p.name),
        pairs: (s.castles || []).map((c, i) => window.BetweenTwoCastlesLogic.castleBuilders(s, i))
      };
    });
    check('Started Castles game uses reordered players and matching pairs', started.type === 'betweentwocastles' && started.players[0] === after.names[0].replace(/\s+You$/, '') && started.pairs.join('|') === after.previewItems.join('|'), { started, after });
    check('Castles phone QA has zero page errors', errs.filter((e) => !/favicon/i.test(e)).length === 0, errs);
    await ctx.close();
  }

  {
    const { ctx, P, errs } = await openSetup(b, PHONE, 'betweentwocities');
    await ensureFour(P, ['Rand', 'Audrey', 'Sam', 'Alex']);
    await scrollPreviewIntoView(P);
    const st = await seatingState(P);
    check('Cities phone shows City teams preview and seat rows', st.previewTitle === 'City teams' && st.names.length >= 4 && st.previewItems.length >= 3, st);
    check('Cities phone has no sideways scroll', st.overflow, st);
    check('Cities phone preview does not overlap Ready bar or nav', !st.previewCtaOverlap && !st.previewNavOverlap, st);
    await P.screenshot({ path: path.join(OUT, '03-b2cities-setup-phone.png'), fullPage: false });
    check('Cities phone QA has zero page errors', errs.filter((e) => !/favicon/i.test(e)).length === 0, errs);
    await ctx.close();
  }

  {
    const { ctx, P } = await openSetup(b, IPAD, 'betweentwocastles');
    await ensureFour(P, ['Rand', 'Audrey', 'Sam', 'Mia']);
    await scrollPreviewIntoView(P);
    const st = await seatingState(P);
    check('Castles iPad shows seating preview', st.previewTitle === 'Castle teams' && st.names.length >= 4, st);
    check('Castles iPad has no sideways scroll', st.overflow, st);
    await P.screenshot({ path: path.join(OUT, '04-b2castles-setup-ipad.png'), fullPage: false });
    await ctx.close();
  }

  {
    const { ctx, P } = await openSetup(b, DESK, 'betweentwocastles');
    await ensureFour(P, ['Rand', 'Audrey', 'Sam', 'Mia']);
    await scrollPreviewIntoView(P);
    const st = await seatingState(P);
    check('Castles desktop shows seating preview', st.previewTitle === 'Castle teams' && st.names.length >= 4, st);
    check('Castles desktop has no sideways scroll', st.overflow, st);
    await P.screenshot({ path: path.join(OUT, '05-b2castles-setup-desktop.png'), fullPage: false });
    await ctx.close();
  }

  {
    const { ctx, P } = await openSetup(b, PHONE, 'catan');
    await ensureFour(P, ['Rand', 'Audrey', 'Sam', 'Mia']);
    const other = await P.evaluate(() => ({
      seatingRows: document.querySelectorAll('#player-chips .seat-row').length,
      moves: document.querySelectorAll('.seat-move').length,
      previewHidden: document.getElementById('setup-seating-preview').hidden,
      hintHidden: document.getElementById('setup-seating-hint').hidden,
      chips: document.querySelectorAll('#player-chips .player-chip').length
    }));
    check('Catan setup does not show seating reorder or team preview', other.seatingRows === 0 && other.moves === 0 && other.previewHidden && other.hintHidden && other.chips >= 2, other);
    await ctx.close();
  }

  await b.close();
  srv.close();
  console.log(res.join('\n'));
  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
