/* TallyIt v53: persist Catan roll stats + generated board on logged games,
   and render them on History detail and Feed cards/detail.
   Payload lives on games.payload.meta (diceStats, catanBoard). No SQL change. */
(function (global) {
  'use strict';

  const ROWS = { '34': [3, 4, 5, 4, 3], '56': [3, 4, 5, 6, 5, 4, 3] };
  const EVENT_IDS = ['barbarian', 'trade', 'politics', 'science'];
  const EVENT_LABELS = { barbarian: 'Barbarian', trade: 'Trade', politics: 'Politics', science: 'Science' };

  let setupConfirmed = false;
  let setupBoard = null;
  const detailCache = new Map();

  function clone(o) { return o == null ? o : JSON.parse(JSON.stringify(o)); }
  function num(v) { const n = Number(v); return Number.isFinite(n) ? n : 0; }
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function boardApi() {
    if (global.TallyItCatanBoard) return global.TallyItCatanBoard;
    if (typeof require === 'function') {
      try { return require('./catan_board.js'); } catch (_) {}
    }
    return null;
  }
  function diceApi() {
    if (global.DiceLogic) return global.DiceLogic;
    if (typeof require === 'function') {
      try { return require('./dice_logic.js'); } catch (_) {}
    }
    return null;
  }
  function sizeKey(sz) {
    const s = String(sz || '');
    if (s === '56' || s === '5-6' || s === 'ext') return '56';
    return '34';
  }

  function compactHex(h) {
    if (!h || typeof h !== 'object') return null;
    const resource = h.resource || h.res;
    if (!resource) return null;
    const number = h.number !== undefined ? h.number : (h.num !== undefined ? h.num : null);
    return {
      id: h.id,
      row: h.row,
      col: h.col,
      resource: resource,
      number: number == null ? null : Number(number),
      hasRobber: !!h.hasRobber
    };
  }
  function compactHarbor(hb) {
    if (!hb || typeof hb !== 'object') return null;
    return {
      slot: hb.slot,
      type: hb.type || 'any',
      ratio: hb.ratio || (hb.type === 'any' || !hb.type ? 3 : 2),
      p: Array.isArray(hb.p) ? hb.p.slice() : null,
      q: Array.isArray(hb.q) ? hb.q.slice() : null,
      nx: hb.nx, ny: hb.ny, mx: hb.mx, my: hb.my
    };
  }

  function compactBoard(board) {
    if (!board || typeof board !== 'object') return null;
    const hexes = Array.isArray(board.hexes) ? board.hexes.map(compactHex).filter(Boolean) : [];
    const harbors = Array.isArray(board.harbors) ? board.harbors.map(compactHarbor).filter(Boolean) : [];
    if (!hexes.length || !harbors.length) return null;
    const size = sizeKey(board.size);
    const preset = board.preset || board.mode || 'balanced';
    const out = {
      size: size,
      seed: board.seed != null ? board.seed : null,
      preset: preset,
      mode: preset,
      hexes: hexes,
      harbors: harbors
    };
    if (board.version != null) out.expansion = board.version;
    else if (board.expansion != null) out.expansion = board.expansion;
    if (board.code) out.code = board.code;
    return out;
  }

  function expandBoard(snap) {
    if (!snap || typeof snap !== 'object') return null;
    const size = sizeKey(snap.size);
    const api = boardApi();
    if (api && typeof api.generateBoard === 'function' && snap.seed != null) {
      try {
        const gen = api.generateBoard({ size: size, mode: snap.mode || snap.preset || 'balanced', seed: snap.seed });
        if (gen && (!api.validateBoard || api.validateBoard(gen).length === 0)) return gen;
      } catch (_) {}
    }
    const hexes = Array.isArray(snap.hexes) ? snap.hexes.map((h) => {
      const c = compactHex(h); if (!c) return null;
      return Object.assign({}, c, { res: c.resource, num: c.number });
    }).filter(Boolean) : [];
    const harbors = Array.isArray(snap.harbors) ? snap.harbors.map(compactHarbor).filter(Boolean) : [];
    if (!hexes.length || !harbors.length) return null;
    const robber = hexes.find((h) => h.hasRobber);
    return {
      size: size,
      mode: snap.mode || snap.preset || 'balanced',
      seed: snap.seed,
      code: snap.code || null,
      rows: (ROWS[size] || ROWS['34']).slice(),
      hexes: hexes,
      harbors: harbors,
      robberHexId: robber ? robber.id : null
    };
  }

  function mostRolledOf(counts) {
    const c = counts && typeof counts === 'object' ? counts : {};
    const keys = Object.keys(c).map(Number).filter((n) => Number.isFinite(n)).sort((a, b) => a - b);
    let max = 0;
    keys.forEach((n) => { max = Math.max(max, num(c[n] != null ? c[n] : c[String(n)])); });
    if (max <= 0) return [];
    return keys.filter((n) => num(c[n] != null ? c[n] : c[String(n)]) === max);
  }

  function enrichDiceStats(stats) {
    if (!stats || typeof stats !== 'object') return null;
    const total = num(stats.totalRolls);
    if (total <= 0) return null;
    const cfg = stats.config && typeof stats.config === 'object' ? stats.config : null;
    const sides = cfg && Number(cfg.sides) > 0 ? Number(cfg.sides) : 6;
    const diceCount = cfg && Number(cfg.count) > 0 ? Number(cfg.count) : 2;
    const minSum = diceCount;
    const maxSum = diceCount * sides;
    const counts = {};
    for (let n = minSum; n <= maxSum; n++) counts[n] = num(stats.counts && (stats.counts[n] != null ? stats.counts[n] : stats.counts[String(n)]));
    const out = {
      config: stats.config || null,
      totalRolls: total,
      digitalCount: num(stats.digitalCount),
      manualCount: num(stats.manualCount),
      counts: counts,
      mostRolled: mostRolledOf(counts)
    };
    if (stats.faceCounts && typeof stats.faceCounts === 'object') {
      const faces = {};
      let faceTotal = 0;
      for (let f = 1; f <= sides; f++) {
        faces[f] = num(stats.faceCounts[f] != null ? stats.faceCounts[f] : stats.faceCounts[String(f)]);
        faceTotal += faces[f];
      }
      if (faceTotal > 0) {
        out.faceCounts = faces;
        out.faceTotal = faceTotal;
      }
    }
    const ev = stats.eventDie || stats.eventCounts;
    if (ev && typeof ev === 'object') {
      const countsEv = ev.counts && typeof ev.counts === 'object' ? ev.counts : ev;
      const packed = { barbarian: 0, trade: 0, politics: 0, science: 0 };
      EVENT_IDS.forEach((id) => { packed[id] = num(countsEv[id]); });
      const evTotal = num(ev.total) || EVENT_IDS.reduce((s, id) => s + packed[id], 0);
      if (evTotal > 0) out.eventDie = { total: evTotal, counts: packed };
    }
    return out;
  }

  function resetSession() {
    setupConfirmed = false;
    setupBoard = null;
  }
  function confirmSetupBoard(board) {
    const snap = compactBoard(board);
    if (!snap) return null;
    setupConfirmed = true;
    setupBoard = snap;
    return snap;
  }
  function attachToGame(game, board) {
    if (!game || game.type !== 'catan') return null;
    const snap = compactBoard(board) || (board && board.hexes ? compactBoard(expandBoard(board)) : null);
    if (!snap) return null;
    game.meta = Object.assign({}, game.meta && typeof game.meta === 'object' ? game.meta : {}, { catanBoard: snap });
    return snap;
  }
  function attachOnStart(game, storedBoard) {
    if (!game || game.type !== 'catan') return null;
    if (!setupConfirmed) return null;
    const snap = setupBoard || compactBoard(storedBoard);
    setupConfirmed = false;
    setupBoard = null;
    if (!snap) return null;
    return attachToGame(game, expandBoard(snap) || snap);
  }
  function onGenerated(board, opener) {
    if (opener === 'tracker') {
      const st = global.ScoreTracker;
      const g = st && st.getState ? st.getState().currentGame : null;
      if (g && g.type === 'catan') {
        attachToGame(g, board);
        try { if (st.persistActive) st.persistActive(); } catch (_) {}
      }
      return;
    }
    confirmSetupBoard(board);
  }

  function applyToFinished(finished, current) {
    if (!finished || typeof finished !== 'object') return finished;
    const src = current || finished;
    finished.meta = Object.assign({}, finished.meta && typeof finished.meta === 'object' ? finished.meta : {});
    const DL = diceApi();
    let stats = finished.meta.diceStats || (src.meta && src.meta.diceStats) || null;
    if ((!stats || !num(stats.totalRolls)) && DL && typeof DL.buildDiceSummary === 'function') {
      try { stats = DL.buildDiceSummary(src, { gamesCatalog: global.ScoreTracker && global.ScoreTracker.GAMES }); } catch (_) {}
    }
    const enriched = enrichDiceStats(stats);
    if (enriched) finished.meta.diceStats = enriched;
    const board = (src.meta && src.meta.catanBoard) || finished.meta.catanBoard || null;
    const snap = compactBoard(board) || (board && board.hexes ? board : null);
    if (snap && (finished.type === 'catan' || src.type === 'catan')) finished.meta.catanBoard = compactBoard(snap) || snap;
    return finished;
  }

  function payloadMeta(rec) {
    const meta = Object.assign({}, rec && rec.meta && typeof rec.meta === 'object' ? rec.meta : {});
    if (meta.diceStats) meta.diceStats = enrichDiceStats(meta.diceStats) || meta.diceStats;
    if (meta.catanBoard) meta.catanBoard = compactBoard(meta.catanBoard) || meta.catanBoard;
    return meta;
  }

  function metaOf(rec) {
    if (!rec || typeof rec !== 'object') return null;
    if (rec.meta && typeof rec.meta === 'object') return rec.meta;
    if (rec.payload && rec.payload.meta) return rec.payload.meta;
    if (rec.game && rec.game.payload && rec.game.payload.meta) return rec.game.payload.meta;
    if (rec.record && rec.record.meta) return rec.record.meta;
    return null;
  }
  function isCatan(rec) {
    const t = String((rec && (rec.type || rec.game_type || rec.gameKey || rec.game_key)) || '').toLowerCase();
    return t === 'catan';
  }

  function countOf(counts, n) {
    if (!counts) return 0;
    return num(counts[n] != null ? counts[n] : counts[String(n)]);
  }

  function statsHtml(stats, opts) {
    const st = enrichDiceStats(stats);
    if (!st) return '';
    const compact = !!(opts && opts.compact);
    let max = 1;
    for (let n = 2; n <= 12; n++) max = Math.max(max, countOf(st.counts, n));
    const bars = [];
    for (let n = 2; n <= 12; n++) {
      const c = countOf(st.counts, n);
      const h = Math.max(c > 0 ? 8 : 2, Math.round((c / max) * (compact ? 36 : 72)));
      const red = n === 6 || n === 8;
      bars.push('<div class="v53-cl-bar' + (red ? ' is-red' : '') + '" data-pip="' + n + '">'
        + '<span class="v53-cl-n" data-count="' + c + '">' + c + '</span>'
        + '<span class="v53-cl-fill" style="height:' + h + 'px"></span>'
        + '<span class="v53-cl-pip">' + n + '</span></div>');
    }
    const tops = (st.mostRolled || []).join(', ');
    const detail = !!(opts && opts.detail);
    const sum = st.totalRolls + (st.totalRolls === 1 ? ' roll' : ' rolls') + (tops ? ' · Most rolled: ' + esc(tops) : '');
    let inner = '<div class="v53-cl-bars" role="img" aria-label="Dice totals from 2 to 12">' + bars.join('') + '</div>';
    if (st.eventDie && st.eventDie.total > 0) {
      inner += '<div class="v53-cl-event" aria-label="Cities and Knights Event Die">'
        + EVENT_IDS.map((id) => '<span class="v53-cl-ev"><span>' + EVENT_LABELS[id] + '</span><b>' + countOf(st.eventDie.counts, id) + '</b></span>').join('')
        + '</div>';
    }
    if (detail) {
      return '<section class="v26-hist-sec v53-cl-stats" aria-label="Roll stats">'
        + '<div class="v26-hist-sec-h"><h3>Roll stats</h3><span class="v26-hist-hint">' + sum + '</span></div>'
        + '<div class="v53-cl-panel">' + inner + '</div></section>';
    }
    return '<section class="v53-cl-stats' + (compact ? ' is-compact' : '') + '" aria-label="Roll stats">'
      + '<div class="v53-cl-h"><h3>Roll stats</h3><p class="v53-cl-sum">' + sum + '</p></div>'
      + inner + '</section>';
  }

  function renderBoardSvg(snap) {
    const board = expandBoard(snap);
    if (!board) return '';
    const ui = global.TallyItV27CatanBoard;
    if (ui && typeof ui.renderSVG === 'function') {
      try { return ui.renderSVG(board); } catch (_) {}
    }
    return '<svg class="v27-cb-svg" viewBox="0 0 100 100" role="img" aria-label="Generated Catan board"><rect width="100" height="100" fill="#3a7690"/></svg>';
  }

  function boardHtml(snap, opts) {
    const compactSnap = compactBoard(snap) || (snap && snap.hexes ? snap : null);
    if (!compactSnap) return '';
    const svg = renderBoardSvg(compactSnap);
    if (!svg) return '';
    const compact = !!(opts && opts.compact);
    const detail = !!(opts && opts.detail);
    const enlarge = !compact;
    const preview = enlarge
      ? '<button type="button" class="v53-cl-board-btn" data-v53-enlarge="1" aria-label="Enlarge generated Catan board">' + svg + '</button>'
      : '<div class="v53-cl-board-preview">' + svg + '</div>';
    if (detail) {
      return '<section class="v26-hist-sec v53-cl-board" aria-label="Generated board">'
        + '<div class="v26-hist-sec-h"><h3>Generated board</h3>'
        + (compactSnap.code ? '<span class="v26-hist-hint">' + esc(compactSnap.code) + '</span>' : '')
        + '</div><div class="v53-cl-panel">' + preview + '</div></section>';
    }
    return '<section class="v53-cl-board' + (compact ? ' is-compact' : '') + '" aria-label="Generated board">'
      + '<div class="v53-cl-h"><h3>Generated board</h3>'
      + (compactSnap.code ? '<p class="v53-cl-sum">' + esc(compactSnap.code) + '</p>' : '')
      + '</div>' + preview + '</section>';
  }

  function sectionsHtml(rec, opts) {
    if (!isCatan(rec) && !(opts && opts.force)) return '';
    const meta = metaOf(rec) || {};
    const stats = statsHtml(meta.diceStats, opts);
    const board = boardHtml(meta.catanBoard, opts);
    return stats + board;
  }
  function detailHtml(rec) {
    return sectionsHtml(rec, { detail: true });
  }
  function cardHtml(rec) {
    const inner = sectionsHtml(rec, { compact: true });
    return inner ? '<div class="v53-cl-card">' + inner + '</div>' : '';
  }

  function lookupLocal(id) {
    const sid = String(id || '');
    if (!sid) return null;
    try {
      const E = global.TallyItV26HistoryEngine;
      const entries = E && E.entries ? E.entries() : [];
      const hit = (entries || []).find((g) => g && (String(g.id) === sid || String(g.sharedGameId || '') === sid || String(g.client_game_id || '') === sid));
      if (hit && metaOf(hit)) return hit;
    } catch (_) {}
    try {
      const st = global.ScoreTracker && global.ScoreTracker.getState && global.ScoreTracker.getState();
      const hist = (st && st.history) || [];
      const hit = hist.find((g) => g && (String(g.id) === sid || String(g.sharedGameId || '') === sid));
      if (hit) return hit;
    } catch (_) {}
    return detailCache.get(sid) || null;
  }

  async function fetchMeta(id) {
    const sid = String(id || '');
    if (!sid || detailCache.has(sid)) return detailCache.get(sid) || null;
    const BE = global.TallyItV26Backend;
    if (!BE || typeof BE.getGameDetail !== 'function') return null;
    try {
      const r = await BE.getGameDetail(sid);
      const game = r && r.ok && r.game ? r.game : null;
      if (!game) return null;
      const rec = { type: game.game_type || game.game_key, meta: (game.payload && game.payload.meta) || game.meta || null, payload: game.payload };
      detailCache.set(sid, rec);
      return rec;
    } catch (_) { return null; }
  }

  function paintCard(card, rec) {
    if (!card || card.querySelector('.v53-cl-card')) return;
    const html = cardHtml(rec);
    if (!html) return;
    const anchor = card.querySelector('.v30-fd-note') || card.querySelector('.v27-hl-more') || card.querySelector('.v27-hl-sts') || card.querySelector('.v27-hl-hd');
    if (anchor) anchor.insertAdjacentHTML('afterend', html);
    else card.insertAdjacentHTML('beforeend', html);
  }

  function decorateCards(root) {
    const doc = global.document; if (!doc) return;
    const scope = root || doc;
    const cards = scope.querySelectorAll('.v30-fd-card[data-game="catan"]');
    cards.forEach((card) => {
      if (card.querySelector('.v53-cl-card') || card.getAttribute('data-v53-pending') === '1') return;
      const id = card.getAttribute('data-shared-id') || card.getAttribute('data-game-id');
      const local = lookupLocal(id) || lookupLocal(card.getAttribute('data-game-id'));
      if (local && (metaOf(local) && (metaOf(local).diceStats || metaOf(local).catanBoard))) {
        paintCard(card, local);
        return;
      }
      if (card.classList.contains('v30-fd-card') && id) {
        card.setAttribute('data-v53-pending', '1');
        fetchMeta(id).then((rec) => {
          card.removeAttribute('data-v53-pending');
          if (rec) paintCard(card, rec);
        });
      }
    });
  }

  function decorateDetail(root, d) {
    const host = root || (global.document && global.document.getElementById('v26-hist-sheet'));
    if (!host) return;
    const rec = (d && d.record) || d;
    if (!host.querySelector('.v53-cl-stats, .v53-cl-board')) {
      const html = detailHtml(rec);
      if (html) {
        const col = host.querySelector('.v26-hist-col') || host.querySelector('.v26-hist-body');
        const foot = host.querySelector('.v26-hist-ro') || host.querySelector('.v26-hist-owner');
        if (foot && foot.parentNode) foot.insertAdjacentHTML('beforebegin', html);
        else if (col) col.insertAdjacentHTML('beforeend', html);
      }
    }
    bindEnlarge(host);
  }

  function closeEnlarge() {
    const sh = global.document && global.document.getElementById('v53-cl-enlarge');
    if (sh) sh.hidden = true;
  }
  function openEnlarge(svgHtml) {
    const doc = global.document; if (!doc) return;
    let sh = doc.getElementById('v53-cl-enlarge');
    if (!sh) {
      sh = doc.createElement('div');
      sh.id = 'v53-cl-enlarge';
      sh.className = 'v53-cl-enlarge';
      sh.setAttribute('role', 'dialog');
      sh.setAttribute('aria-modal', 'true');
      sh.setAttribute('aria-label', 'Generated Catan board');
      sh.hidden = true;
      sh.innerHTML = '<button type="button" class="v53-cl-enlarge-scrim" data-v53-close="1" aria-label="Close board"></button>'
        + '<div class="v53-cl-enlarge-panel"><button type="button" class="v53-cl-enlarge-x" data-v53-close="1" aria-label="Close">Close</button>'
        + '<div class="v53-cl-enlarge-svg"></div></div>';
      doc.body.appendChild(sh);
      sh.addEventListener('click', (e) => { if (e.target.closest('[data-v53-close]')) closeEnlarge(); });
    }
    sh.querySelector('.v53-cl-enlarge-svg').innerHTML = svgHtml || '';
    sh.hidden = false;
  }
  function bindEnlarge(root) {
    if (!root) return;
    root.querySelectorAll('[data-v53-enlarge]').forEach((btn) => {
      if (btn.dataset.v53Bound) return;
      btn.dataset.v53Bound = '1';
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const svg = btn.querySelector('svg');
        openEnlarge(svg ? svg.outerHTML : btn.innerHTML);
      });
    });
  }

  function init() {
    const doc = global.document; if (!doc) return;
    const kick = () => { try { decorateCards(doc); } catch (_) {} };
    if (global.MutationObserver) {
      const obs = new MutationObserver(kick);
      obs.observe(doc.body, { childList: true, subtree: true });
    }
    doc.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeEnlarge(); });
    kick();
  }
  if (global.document) {
    if (global.document.readyState === 'loading') global.document.addEventListener('DOMContentLoaded', init);
    else init();
  }

  const api = {
    compactBoard, expandBoard, enrichDiceStats, mostRolledOf,
    resetSession, confirmSetupBoard, attachToGame, attachOnStart, onGenerated,
    applyToFinished, payloadMeta, metaOf,
    statsHtml, boardHtml, detailHtml, cardHtml,
    decorateCards, decorateDetail
  };
  global.TallyItCatanLogged = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
