/* TallyIt v102 Play menu: Option A Warm Editorial Tabletop.
   Play-choose chrome only. Setup, Scoring, Friends, History, and Tracker stay unchanged. */
(function (global) {
  'use strict';
  const doc = global.document;
  if (!doc) return;

  const $ = (id) => doc.getElementById(id);
  const SEARCH_ICO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><line x1="20" y1="20" x2="16.2" y2="16.2"/></svg>';

  function playChooseOn() {
    const view = $('view-new');
    const setup = $('setup-screen');
    const step = view && view.dataset ? view.dataset.v21Step : '';
    const onNew = !!(view && view.classList.contains('active'));
    const choosing = step !== 'setup';
    const setupVisible = !!(setup && $('v21-setup-step') && !$('v21-setup-step').hidden);
    return onNew && choosing && !setupVisible;
  }

  function gameArt(key) {
    try {
      const games = (global.ScoreTracker && ScoreTracker.GAMES) || [];
      const g = games.find((x) => x.id === key);
      return (g && (g.img || g.art)) || '';
    } catch (_) { return ''; }
  }

  function relTime(iso) {
    const t = Date.parse(iso || '');
    if (!t) return '';
    const mins = Math.max(0, Math.round((Date.now() - t) / 60000));
    if (mins < 1) return 'just now';
    if (mins === 1) return '1 min ago';
    if (mins < 60) return mins + ' min ago';
    const hrs = Math.round(mins / 60);
    if (hrs === 1) return '1 hr ago';
    if (hrs < 24) return hrs + ' hr ago';
    const days = Math.round(hrs / 24);
    return days === 1 ? '1 day ago' : days + ' days ago';
  }

  function sessionById(id) {
    try {
      const list = (global.ScoreTracker && ScoreTracker.listOpenGames) ? ScoreTracker.listOpenGames() : [];
      return list.find((s) => s.id === id) || list[0] || null;
    } catch (_) { return null; }
  }

  function progressScores(sess) {
    const api = global.TallyItV116;
    if (api && typeof api.progressScoreLine === 'function') return api.progressScoreLine(sess) || '';
    const snap = (sess && sess.snapshot) || sess || {};
    const players = snap.players || [];
    return players.map((p) => ((p && p.name) || 'Player') + ' ' + (Number(p && p.score) || 0)).join(' · ');
  }

  function ensureHeadline() {
    const view = $('view-new');
    if (!view) return;
    let h = $('v102-play-title');
    if (!h) {
      h = doc.createElement('h1');
      h.id = 'v102-play-title';
      h.className = 'v102-play-title';
      h.textContent = 'What are we playing?';
    }
    if (h.parentNode !== view || view.firstChild !== h) view.insertBefore(h, view.firstChild);
  }

  function ensureJoinSheet() {
    if ($('v102-join-sheet')) return;
    const sheet = doc.createElement('div');
    sheet.id = 'v102-join-sheet';
    sheet.hidden = true;
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-modal', 'true');
    sheet.setAttribute('aria-labelledby', 'v102-join-title');
    sheet.innerHTML = '<div class="v102-join-panel">' +
      '<button type="button" id="v102-join-close" class="v102-join-close" aria-label="Close">×</button>' +
      '<h2 id="v102-join-title">Join a Live Table</h2>' +
      '<p>Enter the 6-character table code.</p>' +
      '<input id="v102-join-code" type="text" inputmode="text" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="8" placeholder="K7M2PQ" aria-label="Live table code">' +
      '<p id="v102-join-error" role="status"></p>' +
      '<div class="v102-join-actions">' +
      '<button type="button" id="v102-join-cancel">Cancel</button>' +
      '<button type="button" id="v102-join-go">Join table</button>' +
      '</div></div>';
    doc.body.appendChild(sheet);
    sheet.addEventListener('click', (e) => { if (e.target === sheet) closeJoin(); });
    $('v102-join-cancel').addEventListener('click', closeJoin);
    $('v102-join-close').addEventListener('click', closeJoin);
    $('v102-join-go').addEventListener('click', submitJoin);
    $('v102-join-code').addEventListener('keydown', (e) => { if (e.key === 'Enter') submitJoin(); });
    doc.addEventListener('keydown', (e) => {
      const open = $('v102-join-sheet');
      if (e.key === 'Escape' && open && !open.hidden) { e.preventDefault(); closeJoin(); }
    });
  }

  let joinVvBound = false;

  function pinJoinViewport() {
    const sheet = $('v102-join-sheet');
    if (!sheet || sheet.hidden) return;
    const vv = global.visualViewport;
    const top = vv ? Math.round(vv.offsetTop) : 0;
    const height = vv ? Math.round(vv.height) : Math.round(global.innerHeight || 0);
    sheet.style.top = top + 'px';
    sheet.style.left = '0px';
    sheet.style.right = '0px';
    sheet.style.bottom = 'auto';
    sheet.style.height = Math.max(240, height) + 'px';
  }

  function bindJoinViewport(on) {
    const vv = global.visualViewport;
    if (on) {
      if (!joinVvBound) {
        joinVvBound = true;
        if (vv) {
          vv.addEventListener('resize', pinJoinViewport);
          vv.addEventListener('scroll', pinJoinViewport);
        }
        global.addEventListener('resize', pinJoinViewport);
      }
      pinJoinViewport();
    } else if (joinVvBound) {
      joinVvBound = false;
      if (vv) {
        vv.removeEventListener('resize', pinJoinViewport);
        vv.removeEventListener('scroll', pinJoinViewport);
      }
      global.removeEventListener('resize', pinJoinViewport);
      const sheet = $('v102-join-sheet');
      if (sheet) {
        sheet.style.top = '';
        sheet.style.left = '';
        sheet.style.right = '';
        sheet.style.bottom = '';
        sheet.style.height = '';
      }
    }
  }

  function focusJoinInput() {
    const sheet = $('v102-join-sheet');
    const inp = $('v102-join-code');
    if (!sheet || sheet.hidden || !inp) return;
    pinJoinViewport();
    try { inp.focus({ preventScroll: true }); } catch (_) {}
  }

  function openJoin() {
    ensureJoinSheet();
    const sheet = $('v102-join-sheet');
    const err = $('v102-join-error');
    const inp = $('v102-join-code');
    if (err) err.textContent = '';
    if (inp) inp.value = '';
    sheet.hidden = false;
    doc.documentElement.classList.add('tt-sheet-open');
    bindJoinViewport(true);
    if (global.requestAnimationFrame) {
      global.requestAnimationFrame(() => global.requestAnimationFrame(focusJoinInput));
    } else {
      global.setTimeout(focusJoinInput, 0);
    }
  }

  function closeJoin() {
    const sheet = $('v102-join-sheet');
    if (sheet) sheet.hidden = true;
    bindJoinViewport(false);
    doc.documentElement.classList.remove('tt-sheet-open');
  }

  function submitJoin() {
    const LT = global.TallyItLiveTable;
    const raw = ($('v102-join-code') && $('v102-join-code').value) || '';
    const code = LT && LT.normalizeCode ? LT.normalizeCode(raw) : String(raw).trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    const ok = LT && LT.isValidCode ? LT.isValidCode(code) : /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/.test(code);
    const err = $('v102-join-error');
    if (!ok) {
      if (err) err.textContent = 'Enter the 6-character table code.';
      return;
    }
    closeJoin();
    try {
      const url = new URL(global.location.href);
      url.searchParams.set('join', code);
      global.location.href = url.toString();
    } catch (_) {
      if (LT && typeof LT.startGuest === 'function') LT.startGuest(code);
    }
  }

  function ensureProgressChrome() {
    const top = $('v24-2-play-top');
    if (!top) return;
    let links = $('v102-progress-links');
    if (!links) {
      links = doc.createElement('div');
      links.id = 'v102-progress-links';
      links.className = 'v102-progress-links';
      links.innerHTML = '<button type="button" id="v102-more-progress" hidden></button>' +
        '<button type="button" id="v102-join-live">Join a Live Table</button>';
      top.appendChild(links);
      $('v102-join-live').addEventListener('click', openJoin);
      $('v102-more-progress').addEventListener('click', toggleMore);
    } else if (links.parentNode !== top) {
      top.appendChild(links);
    }
  }

  function toggleMore() {
    const list = $('v21-active-games-list');
    const btn = $('v102-more-progress');
    if (!list || !btn) return;
    const open = list.dataset.v102open !== '1';
    list.dataset.v102open = open ? '1' : '0';
    list.classList.toggle('v102-collapsed', !open);
    list.hidden = !open;
    const n = list.querySelectorAll('.v21-active-card').length;
    btn.textContent = open ? 'Show fewer' : (n + ' more in progress ›');
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  function enhanceResume() {
    const row = $('home-resume-row');
    const btn = $('btn-resume-game');
    const label = row && row.querySelector('.home-resume-label');
    const meta = $('home-resume-meta');
    if (!row || !btn) return;
    if (label) label.textContent = 'Pick up where you left off';
    const sess = sessionById(btn.dataset.sessionId);
    const snap = (sess && sess.snapshot) || {};
    const key = (sess && sess.gameKey) || snap.type || '';
    const name = (sess && sess.gameName) || snap.gameName || '';
    const n = ((snap.players || []).length) || 0;
    const teams = (key === 'nertz' || snap.type === 'nertz') && snap.nertzMode === 'teams';
    const unit = teams ? (n === 1 ? 'team' : 'teams') : (n === 1 ? 'player' : 'players');
    const when = relTime(sess && sess.updatedAt);
    if (meta && name) {
      meta.innerHTML = '';
      const strong = doc.createElement('span');
      strong.className = 'v102-resume-name';
      strong.textContent = name;
      const quiet = doc.createElement('span');
      quiet.className = 'v102-resume-meta';
      quiet.textContent = (n ? ' · ' + n + ' ' + unit : '') + (when ? ' · ' + when : '');
      meta.appendChild(strong);
      meta.appendChild(quiet);
    }
    const scoresEl = $('home-resume-scores');
    if (scoresEl) scoresEl.textContent = progressScores(sess);
    let art = btn.querySelector('.v102-resume-art');
    const src = gameArt(key);
    if (src) {
      if (!art) {
        art = doc.createElement('img');
        art.className = 'v102-resume-art';
        art.alt = '';
        art.draggable = false;
        const left = btn.querySelector('.home-resume-left');
        if (left) btn.insertBefore(art, left);
        else btn.insertBefore(art, btn.firstChild);
      }
      if (art.getAttribute('src') !== src) art.setAttribute('src', src);
    }
    const cta = row.querySelector('.home-resume-cta');
    if (cta && !cta._v102tap) {
      cta._v102tap = true;
      cta.addEventListener('click', () => {
        const id = btn.dataset.sessionId;
        if (id && global.resumeGame) resumeGame(id);
      });
    }
  }

  function enhanceExtraCards() {
    const list = $('v21-active-games-list');
    if (!list) return;
    list.querySelectorAll('.v21-active-card').forEach((card) => {
      if (!card.querySelector('.v102-resume-art')) {
        const src = gameArt(card.dataset.game);
        if (src) {
          const img = doc.createElement('img');
          img.className = 'v102-resume-art';
          img.alt = '';
          img.src = src;
          card.insertBefore(img, card.firstChild);
        }
      }
      const sess = sessionById(card.dataset.sessionId);
      const scores = progressScores(sess);
      const meta = card.querySelector('.v21-active-meta');
      if (meta) {
        meta.textContent = scores;
        meta.classList.add('v21-active-scores');
      }
      const pill = card.querySelector('.v21-active-var');
      if (pill) pill.hidden = true;
      const actions = card.querySelector('.v21-active-actions');
      const trash = card.querySelector('.v21-btn-discard');
      const resume = card.querySelector('.v21-btn-resume');
      if (actions && trash && resume && trash.nextSibling !== resume) actions.appendChild(resume);
      if (!card._v102tap) {
        card._v102tap = true;
        card.addEventListener('click', (e) => {
          if (e.target.closest('.v21-btn-discard')) return;
          const id = card.dataset.sessionId;
          if (id && global.resumeGame) resumeGame(id);
        });
      }
    });
  }

  function syncProgress() {
    ensureProgressChrome();
    enhanceResume();
    enhanceExtraCards();
    const list = $('v21-active-games-list');
    const more = $('v102-more-progress');
    const links = $('v102-progress-links');
    const n = list ? list.querySelectorAll('.v21-active-card').length : 0;
    const sig = list ? [...list.querySelectorAll('.v21-active-card')].map((c) => c.dataset.sessionId).join(',') : '';
    if (links) links.hidden = false;
    if (more) {
      if (n > 0) {
        more.hidden = false;
        if (list.dataset.v102sig !== sig) {
          list.dataset.v102sig = sig;
          list.dataset.v102open = '0';
          list.classList.add('v102-collapsed');
          list.hidden = true;
        }
        const expanded = list.dataset.v102open === '1';
        list.classList.toggle('v102-collapsed', !expanded);
        list.hidden = !expanded;
        more.textContent = expanded ? 'Show fewer' : (n + ' more in progress ›');
        more.setAttribute('aria-expanded', expanded ? 'true' : 'false');
      } else {
        more.hidden = true;
        if (list) {
          list.classList.remove('v102-collapsed');
          list.dataset.v102sig = '';
          list.dataset.v102open = '0';
        }
      }
    }
    const hasResume = $('home-resume-row') && !$('home-resume-row').hidden;
    if (links) links.classList.toggle('v102-join-only', !hasResume && n === 0);
  }

  function ensureSearchChrome() {
    const step = $('v21-choose-step');
    const wrap = $('v22-game-search-wrap');
    if (!step || !wrap) return;
    let shelf = $('v102-shelf-h');
    if (!shelf) {
      shelf = doc.createElement('div');
      shelf.id = 'v102-shelf-h';
      shelf.className = 'v102-shelf-h';
      shelf.innerHTML = '<h2 id="v102-all-heading">All games</h2>' +
        '<button type="button" id="v102-search-toggle" class="v102-search-toggle" aria-expanded="false" aria-controls="v22-game-search">' +
        SEARCH_ICO + '<span>Search</span></button>';
      step.insertBefore(shelf, wrap);
      $('v102-search-toggle').addEventListener('click', toggleSearch);
    }
    wrap.classList.add('v102-search-collapsed');
    wrap.hidden = true;
  }

  function toggleSearch() {
    const wrap = $('v22-game-search-wrap');
    const btn = $('v102-search-toggle');
    const inp = $('v22-game-search');
    if (!wrap || !btn) return;
    const open = wrap.classList.contains('v102-search-collapsed') || wrap.hidden;
    wrap.hidden = !open;
    wrap.classList.toggle('v102-search-collapsed', !open);
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open && inp) {
      try { inp.focus({ preventScroll: true }); } catch (_) {}
    } else if (!open && global.v22ClearGameSearch) {
      v22ClearGameSearch();
    }
  }

  function wrapTiles() {
    doc.querySelectorAll('#game-grid .game-card').forEach((card) => {
      if (card.querySelector(':scope > .v102-cover')) return;
      const cover = doc.createElement('div');
      cover.className = 'v102-cover';
      const art = [...card.querySelectorAll(':scope > img, :scope > .game-icon')];
      art.forEach((n) => cover.appendChild(n));
      card.insertBefore(cover, card.firstChild);
    });
  }

  function restyleRequest() {
    const title = doc.querySelector('#btn-open-request-game .v20-req-title');
    if (title) title.textContent = 'Request a game ›';
    const sub = doc.querySelector('#btn-open-request-game .v20-req-sub');
    if (sub) { sub.hidden = true; sub.textContent = ''; }
  }

  function syncBell() {
    const btn = $('btn-activity');
    if (!btn) return;
    if (!playChooseOn()) { btn.hidden = false; return; }
    const dot = btn.querySelector('.tt-act-dot');
    const unread = !!(dot && !dot.hidden);
    btn.hidden = !unread;
  }

  function hideOkSync() {
    const el = $('sync-status');
    if (!el) return;
    const txt = (el.textContent || '').trim();
    if (!txt || /^synced$/i.test(txt)) {
      if (el.dataset.state !== 'error') el.dataset.state = 'ok';
    }
  }

  function syncChrome() {
    const on = playChooseOn();
    doc.body.classList.toggle('v102-play', on);
    doc.body.classList.toggle('v20-tab-play', on);
    const meta = doc.querySelector('meta[name="theme-color"]');
    if (on && meta) meta.setAttribute('content', '#F6F2EA');
    syncBell();
    if (!on) return;
    ensureHeadline();
    ensureJoinSheet();
    ensureSearchChrome();
    wrapTiles();
    restyleRequest();
    hideOkSync();
    syncProgress();
    syncFavShelf();
  }

  function syncFavShelf() {
    const favSec = $('v26-fav-section');
    const allSec = $('v26-all-section');
    const shelfHead = $('v102-all-heading');
    const favHead = $('v26-fav-heading');
    const allHead = $('v26-all-heading');
    const vis = (el) => !!(el && el.style.display !== 'none' && !el.classList.contains('v22-filtered-out') && !el.hidden);
    let favVis = 0, allVis = 0;
    if (favSec) favSec.querySelectorAll('.game-card').forEach((c) => { if (vis(c) && getComputedStyle(c).display !== 'none') favVis++; });
    if (allSec) allSec.querySelectorAll('.game-card').forEach((c) => { if (vis(c) && getComputedStyle(c).display !== 'none') allVis++; });
    const showFav = favVis > 0;
    if (shelfHead) {
      const want = showFav ? 'Favorites' : 'All games';
      if (shelfHead.textContent !== want) shelfHead.textContent = want;
    }
    if (favHead) favHead.hidden = true;
    if (allHead) allHead.hidden = !(showFav && allVis > 0);
    doc.body.classList.toggle('v26-has-favs', showFav);
  }

  function hook() {
    const wrapShow = global.showView;
    if (typeof wrapShow === 'function' && !wrapShow._v102) {
      const next = function () { const r = wrapShow.apply(this, arguments); try { syncChrome(); } catch (_) {} return r; };
      next._v102 = true;
      global.showView = next;
    }
    const wrapSelect = global.selectGame;
    if (typeof wrapSelect === 'function' && !wrapSelect._v102) {
      const next = function () { const r = wrapSelect.apply(this, arguments); try { syncChrome(); } catch (_) {} return r; };
      next._v102 = true;
      global.selectGame = next;
    }
    const wrapBack = global.v21BackToGames;
    if (typeof wrapBack === 'function' && !wrapBack._v102) {
      const next = function () { const r = wrapBack.apply(this, arguments); try { syncChrome(); } catch (_) {} return r; };
      next._v102 = true;
      global.v21BackToGames = next;
    }
    const wrapStart = global.startGame;
    if (typeof wrapStart === 'function' && !wrapStart._v102) {
      const next = function () { const r = wrapStart.apply(this, arguments); try { syncChrome(); } catch (_) {} return r; };
      next._v102 = true;
      global.startGame = next;
    }
  }

  function boot() {
    hook();
    syncChrome();
    const grid = $('game-grid');
    if (grid && global.MutationObserver) {
      new MutationObserver(() => { try { if (playChooseOn()) { wrapTiles(); syncProgress(); syncFavShelf(); } } catch (_) {} }).observe(grid, { childList: true, subtree: true });
    }
    const list = $('v21-active-games-list');
    if (list && global.MutationObserver) {
      new MutationObserver(() => { try { if (playChooseOn()) syncProgress(); } catch (_) {} }).observe(list, { childList: true });
    }
    const view = $('view-new');
    if (view && global.MutationObserver) {
      new MutationObserver(() => { try { syncChrome(); } catch (_) {} }).observe(view, { attributes: true, attributeFilter: ['data-v21-step', 'class'] });
    }
    const setupStep = $('v21-setup-step');
    if (setupStep && global.MutationObserver) {
      new MutationObserver(() => { try { syncChrome(); } catch (_) {} }).observe(setupStep, { attributes: true, attributeFilter: ['hidden', 'class'] });
    }
    const chooseStep = $('v21-choose-step');
    if (chooseStep && global.MutationObserver) {
      new MutationObserver(() => { try { syncChrome(); } catch (_) {} }).observe(chooseStep, { attributes: true, attributeFilter: ['hidden', 'class'] });
    }
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();
  global.TallyItV102Play = { sync: syncChrome, openJoin, closeJoin };
})(window);
