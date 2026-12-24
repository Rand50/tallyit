// Wyrmspan Sunlit Crystal Grotto: Play tile, Setup, scoring, History.
// ROOT=<repo> PORT=<port> [OUT=<shots dir>] node wyrmspan_ui.js
const path = require('path');
const L = require('./lib262.js');
const chromePath = require('./chrome_path');
const ROOT = process.env.ROOT || path.join(__dirname, '..');
const PORT = Number(process.env.PORT || 54679);
const OUT = process.env.OUT || '/opt/cursor/artifacts/wyrmspan-qa';
L.fs.mkdirSync(OUT, { recursive: true });
const res = [];
let fails = 0;
const check = (n, c, x) => { res.push((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : ' :: ' + JSON.stringify(x).slice(0, 700))); if (!c) fails++; };

async function addPlayer(P, name) {
  const has = await P.evaluate((n) => [...document.querySelectorAll('#player-chips .player-chip')].some((c) => c.textContent.includes(n)), name);
  if (!has) {
    await P.fill('#new-player-name', name);
    await P.click('#btn-add-player');
    await L.sleep(140);
  }
}

async function ensureFour(P) {
  for (const n of ['Rand', 'Audrey', 'Sam', 'Mia']) await addPlayer(P, n);
}

async function fillScores(P) {
  await P.evaluate(() => {
    const Lgc = window.WyrmspanLogic;
    const g = window.ScoreTracker.getState().currentGame.wy;
    const rows = [
      { guild: 12, dragons: 34, abilities: 9, eggs: 7, cached: 6, tucked: 8, objectives: 15, leftovers: 5 },
      { guild: 10, dragons: 28, abilities: 6, eggs: 5, cached: 4, tucked: 7, objectives: 11, leftovers: 3 },
      { guild: 8, dragons: 22, abilities: 4, eggs: 6, cached: 3, tucked: 5, objectives: 9, leftovers: 2 },
      { guild: 7, dragons: 18, abilities: 5, eggs: 4, cached: 2, tucked: 4, objectives: 8, leftovers: 1 }
    ];
    let state = g;
    rows.forEach((scores, i) => {
      Object.keys(scores).forEach((k) => {
        const r = Lgc.setScore(state, i, k, scores[k]);
        if (r && r.ok) state = r.state;
      });
    });
    const picked = Lgc.selectPlayer(state, 0);
    window.WyrmspanEngineSync(picked && picked.ok ? picked.state : state);
  });
  await L.sleep(200);
}

(async () => {
  const srv = L.serve(ROOT, PORT);
  const b = await L.chromium.launch({ executablePath: chromePath(), args: ['--no-sandbox', '--hide-scrollbars'] });

  {
    const vp = { n: 'phone402', w: 402, h: 874, s: 3, m: true, top: 0, bottom: 34 };
    const { ctx, P, errs } = await L.open(b, vp, PORT);
    const overflow = () => P.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
    await P.evaluate(() => window.showView('new'));
    await L.sleep(400);
    await P.evaluate(() => {
      const c = document.querySelector('#game-grid .game-card[data-game="wyrmspan"]');
      if (c) c.scrollIntoView({ block: 'center' });
    });
    await L.sleep(200);
    const tile = await P.evaluate(() => {
      const c = document.querySelector('#game-grid .game-card[data-game="wyrmspan"]');
      const im = c && c.querySelector('img.game-art');
      return {
        ok: !!(im && im.complete && im.naturalWidth > 0),
        src: im && im.getAttribute('src'),
        overlay: c && c.querySelector('.overlay') && c.querySelector('.overlay').textContent.trim()
      };
    });
    check('Play tile loads official Wyrmspan box art', tile.ok && /wyrmspan\.(jpg|webp)/.test(tile.src || '') && /Wyrmspan/.test(tile.overlay || ''), tile);
    await P.screenshot({ path: `${OUT}/01-play-selector-phone.png`, fullPage: false });
    check('Play has no sideways scroll', await overflow());

    await P.click('#game-grid .game-card[data-game="wyrmspan"]');
    await L.sleep(400);
    await ensureFour(P);
    const setup = await P.evaluate(() => ({
      cls: document.getElementById('setup-screen').className,
      versions: [...document.querySelectorAll('#version-select option')].map((o) => o.textContent.trim())
    }));
    check('Setup uses Wyrmspan theme', /setup-theme-wyrmspan/.test(setup.cls), setup);
    await P.screenshot({ path: `${OUT}/02-setup-phone.png`, fullPage: false });
    check('Setup has no sideways scroll', await overflow());

    await P.click('#btn-v21-start-scoring');
    await L.sleep(800);
    await fillScores(P);
    const started = await P.evaluate(() => {
      const g = window.ScoreTracker.getState().currentGame;
      const rows = [...document.querySelectorAll('#wy-rows .wy-row')];
      const hero = document.querySelector('.wy-hero');
      const pano = document.querySelector('.wy-panorama');
      const rowsBox = document.getElementById('wy-rows');
      return {
        view: document.querySelector('.view.active') && document.querySelector('.view.active').id,
        body: document.body.className,
        type: g && g.type,
        players: g && g.wy && g.wy.players.length,
        rows: rows.length,
        labels: rows.map((r) => r.querySelector('.wy-lab') && r.querySelector('.wy-lab').textContent),
        total: document.getElementById('wy-total') && document.getElementById('wy-total').textContent,
        customUndo: !!document.getElementById('wy-undo'),
        customSave: !!document.getElementById('wy-save'),
        rowsOverflow: rowsBox && getComputedStyle(rowsBox).overflowY,
        heroTop: hero && hero.getBoundingClientRect().top,
        panoTop: pano && pano.getBoundingClientRect().top,
        bg: pano && getComputedStyle(pano).backgroundImage,
        boxInScore: /wyrmspan-box|assets\/games\/wyrmspan/.test((pano && getComputedStyle(pano).backgroundImage) || ''),
        overflow: document.documentElement.scrollWidth <= innerWidth,
        gems: [...document.querySelectorAll('#wy-rows .wy-ico svg')].map((svg) => ({
          circles: svg.querySelectorAll('circle').length,
          polys: svg.querySelectorAll('polygon').length
        })),
        notch: (() => {
          const n = document.querySelector('.wy-pill.is-pick .wy-pill-notch');
          if (!n) return null;
          const r = n.getBoundingClientRect();
          return { w: r.width, h: r.height, bottom: r.bottom };
        })()
      };
    });
    check('Phone tracker opens Wyrmspan with 8 rows', started.view === 'view-active' && /theme-wyrmspan/.test(started.body) && started.type === 'wyrmspan' && started.rows === 8, started);
    check('Phone gems are faceted medallions', started.gems.length === 8 && started.gems.every((g) => g.circles >= 3 && g.polys >= 4), started.gems);
    check('Active player tab shows a pointer notch', started.notch && started.notch.w >= 10 && started.notch.h >= 6, started.notch);
    check('Phone scorepad is not an inner scroll trap', started.rowsOverflow !== 'auto' && started.rowsOverflow !== 'scroll', started);
    check('Phone has no duplicate Undo or Save bar', !started.customUndo && !started.customSave, started);
    check('Scoring header uses grotto art, not box art', /wyrmspan-header/.test(started.bg || '') && !started.boxInScore, started);
    check('Phone tracker has no sideways scroll', started.overflow, started);
    const phoneClear = await P.evaluate(() => {
      const timer = document.getElementById('tt-gt') || document.querySelector('.tt-gt, #game-timer, .wy-timer');
      const timerEl = [...document.querySelectorAll('button, [role="button"]')].find((el) => /^Timer$/.test((el.textContent || '').trim()));
      const card = document.querySelector('.wy-card');
      const helper = document.getElementById('wy-helper-toggle');
      const total = document.getElementById('wy-total');
      const dock = document.getElementById('v262-ctl');
      const t = (timerEl || timer);
      const tr = t && t.getBoundingClientRect();
      const hits = (el) => {
        if (!el || !tr) return false;
        const r = el.getBoundingClientRect();
        return r.bottom > tr.top + 1 && r.top < tr.bottom - 1 && r.right > tr.left + 1 && r.left < tr.right - 1;
      };
      const cardBottom = card && card.getBoundingClientRect().bottom;
      return {
        helperHit: hits(helper),
        totalHit: hits(total),
        cardHit: hits(card),
        helperBottom: helper && helper.getBoundingClientRect().bottom,
        cardBottom,
        timerTop: tr && tr.top,
        dockTop: dock && dock.getBoundingClientRect().top,
        clear: tr && cardBottom != null ? tr.top - cardBottom : null
      };
    });
    check('Phone Timer does not overlap Total, helper, or scorepad card', !phoneClear.helperHit && !phoneClear.totalHit && !phoneClear.cardHit && phoneClear.clear >= 6, phoneClear);
    await P.evaluate(() => window.scrollTo(0, 0));
    await L.sleep(80);
    await P.screenshot({ path: `${OUT}/03-active-phone.png`, fullPage: false });
    const phoneFit = await P.evaluate(() => {
      const rows = [...document.querySelectorAll('#wy-rows .wy-row')];
      const last = rows[rows.length - 1];
      const total = document.getElementById('wy-total');
      const stand = document.getElementById('wy-standings');
      const dock = document.getElementById('v262-ctl');
      const dockTop = dock ? dock.getBoundingClientRect().top : innerHeight;
      const vis = (el) => {
        if (!el) return false;
        const r = el.getBoundingClientRect();
        return r.height > 8 && r.top >= 0 && r.bottom <= dockTop + 2;
      };
      return { last: vis(last), total: vis(total), stand: vis(stand), rows: rows.length };
    });
    check('Phone shows the live standings strip and all 8 score rows in the page', phoneFit.rows === 8 && phoneFit.stand, phoneFit);
    await P.evaluate(() => {
      const last = document.querySelector('#wy-rows .wy-row:last-child');
      const total = document.getElementById('wy-total');
      if (total) total.scrollIntoView({ block: 'end' });
      else if (last) last.scrollIntoView({ block: 'end' });
      window.scrollTo(0, document.documentElement.scrollHeight);
    });
    await L.sleep(80);
    const phoneScroll = await P.evaluate(() => {
      const last = document.querySelector('#wy-rows .wy-row:last-child');
      const total = document.getElementById('wy-total');
      const dock = document.getElementById('v262-ctl');
      const dockTop = dock ? dock.getBoundingClientRect().top : innerHeight;
      const vis = (el) => {
        if (!el) return false;
        const r = el.getBoundingClientRect();
        return r.height > 8 && r.bottom <= dockTop + 4 && r.top >= 0;
      };
      return { last: vis(last), total: vis(total), overflowY: getComputedStyle(document.getElementById('wy-rows')).overflowY };
    });
    check('Phone page scroll reveals Coins & Items and Total above the dock', phoneScroll.last && phoneScroll.total && phoneScroll.overflowY !== 'auto' && phoneScroll.overflowY !== 'scroll', phoneScroll);
    await P.evaluate(() => window.scrollTo(0, 0));
    await L.sleep(60);

    await P.click('#v262-log');
    await L.sleep(400);
    const logBtn = await P.$('#v21-end-game-modal button.v21-sheet-primary, #v21-end-game-modal .btn.primary, #v21-log-save');
    if (logBtn) await logBtn.click();
    else await P.evaluate(() => window.TallyLogSheet && TallyLogSheet.logGame());
    await L.sleep(700);
    await P.evaluate(() => window.showView('history'));
    await L.sleep(500);
    const histCard = await P.$('.v27-hl-card[data-game="wyrmspan"], .v27-hl-card');
    if (histCard) await histCard.click();
    await L.sleep(500);
    await P.evaluate(() => {
      const cats = [...document.querySelectorAll('#v26-hist-sheet h3, #v26-hist-sheet .v26-hist-sec-h')].find((el) => /Score by category|Dragon Guild/.test(el.textContent || ''));
      if (cats) cats.scrollIntoView({ block: 'start' });
    });
    await L.sleep(160);
    await P.screenshot({ path: `${OUT}/07-history-phone-breakdown.png`, fullPage: false });
    await P.evaluate(() => {
      const body = document.querySelector('#v26-hist-sheet .v26-hist-body');
      const del = document.querySelector('#v26-hist-sheet [data-act="delete"]');
      if (del) del.scrollIntoView({ block: 'end' });
      else if (body) body.scrollTop = body.scrollHeight;
    });
    await L.sleep(200);
    const hist = await P.evaluate(() => {
      const del = document.querySelector('#v26-hist-sheet [data-act="delete"]');
      return {
        text: document.body.innerText,
        del: del && del.textContent.trim(),
        visible: !!(del && del.getBoundingClientRect().height > 8)
      };
    });
    check('History shows Wyrmspan breakdown and Delete game', /Wyrmspan/.test(hist.text) && /Dragon Guild/.test(hist.text) && /Delete game/.test(hist.del || '') && hist.visible, { del: hist.del, snippet: hist.text.slice(0, 280) });
    const delStyle = await P.evaluate(() => {
      const del = document.querySelector('#v26-hist-sheet [data-act="delete"]');
      const foot = document.querySelector('#v26-hist-sheet .v26-hist-foot, #v26-hist-sheet .v26-hist-owner');
      const dcs = del && getComputedStyle(del);
      const fcs = foot && getComputedStyle(foot);
      return {
        delBg: dcs && dcs.backgroundColor,
        footBg: fcs && fcs.backgroundColor,
        delColor: dcs && dcs.color
      };
    });
    check('History Delete game sits on a light parchment footer', delStyle.footBg && !/rgb\(42,\s*33,\s*24\)/.test(delStyle.footBg) && /rgb\(138,\s*48,\s*48\)/.test(delStyle.delColor || ''), delStyle);
    await P.screenshot({ path: `${OUT}/07-history-phone.png`, fullPage: false });
    const pageErrs = errs.filter((e) => !/favicon|Download the React DevTools/i.test(e));
    check('Phone flow has zero page errors', pageErrs.length === 0, pageErrs);
    await ctx.close();
  }

  {
    const vp = { n: 'pwa402', w: 402, h: 874, s: 3, m: true, top: 62, bottom: 34 };
    const { ctx, P } = await L.open(b, vp, PORT);
    await P.evaluate(() => window.showView('new'));
    await L.sleep(300);
    await P.click('#game-grid .game-card[data-game="wyrmspan"]');
    await L.sleep(350);
    await ensureFour(P);
    await P.click('#btn-v21-start-scoring');
    await L.sleep(700);
    await fillScores(P);
    const pwa = await P.evaluate(() => {
      const hero = document.querySelector('.wy-hero');
      const pano = document.querySelector('.wy-panorama');
      const brand = document.querySelector('.wy-brand');
      const btn = document.querySelector('.v20-hmenu-btn');
      const sat = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--tt-sat')) || 0;
      return {
        sat,
        heroTop: hero && hero.getBoundingClientRect().top,
        panoTop: pano && pano.getBoundingClientRect().top,
        brandTop: brand && brand.getBoundingClientRect().top,
        btnTop: btn && btn.getBoundingClientRect().top,
        overflow: document.documentElement.scrollWidth <= innerWidth
      };
    });
    check('PWA header art bleeds to y=0', pwa.heroTop <= 0.5 && pwa.panoTop <= 0.5, pwa);
    check('PWA wordmark and menu sit below the 62px inset', pwa.sat >= 61 && pwa.brandTop >= pwa.sat - 1 && pwa.btnTop >= pwa.sat - 1, pwa);
    check('PWA has no sideways scroll', pwa.overflow, pwa);
    const pwaClear = await P.evaluate(() => {
      const timerEl = [...document.querySelectorAll('button, [role="button"]')].find((el) => /^Timer$/.test((el.textContent || '').trim()));
      const card = document.querySelector('.wy-card');
      const helper = document.getElementById('wy-helper-toggle');
      const total = document.getElementById('wy-total');
      const tr = timerEl && timerEl.getBoundingClientRect();
      const hits = (el) => {
        if (!el || !tr) return false;
        const r = el.getBoundingClientRect();
        return r.bottom > tr.top + 1 && r.top < tr.bottom - 1 && r.right > tr.left + 1 && r.left < tr.right - 1;
      };
      const cardBottom = card && card.getBoundingClientRect().bottom;
      return { helperHit: hits(helper), totalHit: hits(total), cardHit: hits(card), helperBottom: helper && helper.getBoundingClientRect().bottom, cardBottom, timerTop: tr && tr.top, clear: tr && cardBottom != null ? tr.top - cardBottom : null };
    });
    check('PWA Timer does not overlap Total, helper, or scorepad card', !pwaClear.helperHit && !pwaClear.totalHit && !pwaClear.cardHit && pwaClear.clear >= 6, pwaClear);
    await P.screenshot({ path: `${OUT}/04-active-phone-pwa.png`, fullPage: false });
    await ctx.close();
  }

  for (const vp of [
    { n: 'ipad', w: 820, h: 1180, s: 2, m: true, top: 24, bottom: 20, shot: '05-active-ipad.png' },
    { n: 'desk', w: 1440, h: 900, s: 1, m: false, top: 0, bottom: 0, shot: '06-active-desktop.png' }
  ]) {
    const { ctx, P } = await L.open(b, vp, PORT);
    await P.evaluate(() => window.showView('new'));
    await L.sleep(300);
    await P.click('#game-grid .game-card[data-game="wyrmspan"]');
    await L.sleep(350);
    await ensureFour(P);
    await P.click('#btn-v21-start-scoring');
    await L.sleep(700);
    await fillScores(P);
    const layout = await P.evaluate(() => {
      const hero = document.querySelector('.wy-hero').getBoundingClientRect();
      const body = document.querySelector('.wy-body');
      const cols = getComputedStyle(body).gridTemplateColumns.split(' ').filter(Boolean).length;
      const card = document.querySelector('.wy-card').getBoundingClientRect();
      const side = document.querySelector('.wy-side').getBoundingClientRect();
      return {
        heroW: hero.width,
        cols,
        sideBySide: side.left >= card.right - 2,
        bodyW: body.getBoundingClientRect().width,
        overflow: document.documentElement.scrollWidth <= innerWidth,
        rows: document.querySelectorAll('#wy-rows .wy-row').length
      };
    });
    check(vp.n + ' header runs full width', layout.heroW >= vp.w - 2, layout);
    check(vp.n + ' uses scorepad + standings columns', layout.cols >= 2 && layout.sideBySide && layout.bodyW > 560, layout);
    check(vp.n + ' shows all 8 rows', layout.rows === 8, layout);
    check(vp.n + ' has no sideways scroll', layout.overflow, layout);
    const clear = await P.evaluate(() => {
      const timerEl = [...document.querySelectorAll('button, [role="button"]')].find((el) => /^Timer$/.test((el.textContent || '').trim()));
      const card = document.querySelector('.wy-card');
      const helper = document.getElementById('wy-helper-toggle');
      const total = document.getElementById('wy-total');
      const tr = timerEl && timerEl.getBoundingClientRect();
      const hits = (el) => {
        if (!el || !tr) return false;
        const r = el.getBoundingClientRect();
        return r.bottom > tr.top + 1 && r.top < tr.bottom - 1 && r.right > tr.left + 1 && r.left < tr.right - 1;
      };
      const hero = document.querySelector('.wy-panorama');
      const cardBottom = card && card.getBoundingClientRect().bottom;
      return {
        helperHit: hits(helper),
        totalHit: hits(total),
        cardHit: hits(card),
        cardBottom,
        timerTop: tr && tr.top,
        clear: tr && cardBottom != null ? tr.top - cardBottom : null,
        bgPos: hero && getComputedStyle(hero).backgroundPosition
      };
    });
    check(vp.n + ' Timer does not overlap Total, helper, or scorepad card', !clear.helperHit && !clear.totalHit && !clear.cardHit && clear.clear >= 6, clear);
    if (vp.n === 'desk') check('Desktop hero frames the grotto crystals', /68%/.test(clear.bgPos || ''), clear);
    await P.screenshot({ path: `${OUT}/${vp.shot}`, fullPage: false });
    await ctx.close();
  }

  await b.close();
  srv.close();
  console.log(res.join('\n'));
  console.log(fails ? `\n${fails} failed` : '\nall passed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
