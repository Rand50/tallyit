/* TallyIt v57 - lightweight Activity Inbox. window.TallyItActivityInbox
   Reads existing signed-in endpoints/tables: list_feed_games, list_feed_interactions,
   list_game_comments, games / game_participants, game_reactions, game_comments, profiles.
   No SQL migration. Unauthenticated or offline: empty list, no console errors. */
(function (global) {
  'use strict';

  const SEEN_KEY = 'tally_activity_seen_at';
  const EMPTY = 'No activity yet — friend requests, shared game recaps, and game-night updates will show up here.';
  const GAME_NAMES = {
    catan: 'Catan', flip7: 'Flip 7', carcassonne: 'Carcassonne', nertz: 'Nertz', rummikub: 'Rummikub',
    '7wonders': '7 Wonders', hearts: 'Hearts', ohhell: 'Oh Hell', qwirkle: 'Qwirkle', spoons: 'Spoons',
    aeonsend: "Aeon's End", backgammon: 'Backgammon', tickettoride: 'Ticket to Ride',
    terraformingmars: 'Terraforming Mars', euchre: 'Euchre', wingspan: 'Wingspan', harmonies: 'Harmonies', cascadia: 'Cascadia', azul: 'Azul', yahtzee: 'Yahtzee', liarsdice: "Liar's Dice", betweentwocities: 'Between Two Cities', betweentwocastles: 'Between Two Castles', wyrmspan: 'Wyrmspan', viticulture: 'Viticulture', libertalia: 'Libertalia', other: 'Custom', custom: 'Custom'
  };
  const RX_LABEL = { like: 'Like', gg: 'GG', trophy: 'Trophy', fire: 'Fire', laugh: 'Laugh' };

  function gameName(type) { return GAME_NAMES[String(type || '')] || 'game'; }
  function reactionLabel(k) { return RX_LABEL[k] || ''; }
  function ts(iso) { const n = Date.parse(iso || ''); return Number.isFinite(n) ? n : 0; }

  function activityWhen(iso, now) {
    const d = new Date(iso); if (!iso || isNaN(d.getTime())) return '';
    const n = new Date(now == null ? Date.now() : now), diff = n.getTime() - d.getTime();
    const dayStart = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const days = Math.round((dayStart(n) - dayStart(d)) / 864e5);
    if (days <= 0) {
      if (diff < 60e3) return 'just now';
      if (diff < 3600e3) return Math.floor(diff / 60e3) + 'm ago';
      return Math.floor(diff / 3600e3) + 'h ago';
    }
    if (days === 1) return 'Yesterday';
    if (days < 7) return ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][d.getDay()];
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return months[d.getMonth()] + ' ' + d.getDate();
  }

  function itemKey(it) {
    if (!it) return '';
    if (it.kind === 'reaction') return 'rx:' + it.gameId + ':' + it.actorId + ':' + it.reaction;
    if (it.kind === 'comment') return 'c:' + (it.commentId || (it.gameId + ':' + it.actorId + ':' + it.at));
    if (it.kind === 'logged') return 'g:' + it.gameId;
    return String(it.id || '');
  }

  function dedupe(items) {
    const seen = new Set(), out = [];
    (items || []).forEach((it) => {
      const k = itemKey(it);
      if (!k || seen.has(k)) return;
      seen.add(k);
      out.push(it);
    });
    return out;
  }

  function sortRecent(items) {
    return (items || []).slice().sort((a, b) => ts(b.at) - ts(a.at) || String(itemKey(a)).localeCompare(String(itemKey(b))));
  }

  function lineFor(it) {
    if (!it) return '';
    const who = it.actorName || 'A friend';
    const game = gameName(it.gameType);
    if (it.kind === 'reaction') return who + ' reacted ' + (reactionLabel(it.reaction) || 'to') + ' on your ' + game + ' game';
    if (it.kind === 'comment') {
      const body = String(it.body || '').trim();
      return who + ' commented on your ' + game + ' game' + (body ? ': \'' + body + '\'' : '');
    }
    if (it.kind === 'logged') return who + ' logged ' + game + ' with you';
    return '';
  }

  function hasUnread(items, seenAt) {
    const cut = ts(seenAt);
    return (items || []).some((it) => ts(it.at) > cut);
  }

  function aggregate(input, opts) {
    opts = opts || {};
    const selfId = opts.selfId ? String(opts.selfId) : '';
    const now = opts.now;
    const games = Array.isArray(input && input.games) ? input.games : [];
    const reactions = Array.isArray(input && input.reactions) ? input.reactions : [];
    const comments = Array.isArray(input && input.comments) ? input.comments : [];
    const byId = {};
    games.forEach((g) => { if (g && (g.game_id || g.id)) byId[String(g.game_id || g.id)] = g; });

    const items = [];
    reactions.forEach((r) => {
      if (!r) return;
      const gid = String(r.game_id || r.gameId || '');
      const actor = String(r.user_id || r.userId || '');
      if (!gid || !actor || (selfId && actor === selfId)) return;
      const g = byId[gid] || {};
      const mine = g.is_mine === true || g.created_by === selfId || g.createdBy === selfId;
      if (!mine && opts.requireMine !== false) return;
      items.push({
        kind: 'reaction',
        gameId: gid,
        gameType: g.game_type || g.type || r.game_type,
        actorId: actor,
        actorName: r.display_name || r.actorName || 'A friend',
        reaction: r.reaction,
        at: r.created_at || r.at || g.posted_at || g.ended_at || '',
        openId: gid
      });
    });
    comments.forEach((c) => {
      if (!c) return;
      const gid = String(c.game_id || c.gameId || '');
      const actor = String(c.user_id || c.userId || '');
      if (!gid || (selfId && actor === selfId) || c.is_mine) return;
      const g = byId[gid] || {};
      const mine = g.is_mine === true || g.created_by === selfId || g.createdBy === selfId;
      if (!mine && opts.requireMine !== false) return;
      items.push({
        kind: 'comment',
        gameId: gid,
        commentId: c.id || c.commentId || '',
        gameType: g.game_type || g.type || c.game_type,
        actorId: actor,
        actorName: c.display_name || c.actorName || 'A friend',
        body: c.body || '',
        at: c.created_at || c.at || '',
        openId: gid
      });
    });
    games.forEach((g) => {
      if (!g) return;
      const gid = String(g.game_id || g.id || '');
      if (!gid) return;
      const mine = g.is_mine === true;
      const played = g.i_played === true || g.iPlayed === true;
      if (mine || !played) return;
      items.push({
        kind: 'logged',
        gameId: gid,
        gameType: g.game_type || g.type,
        actorId: g.recorder_id || g.created_by || '',
        actorName: g.recorder_name || g.createdByName || 'A friend',
        at: g.posted_at || g.ended_at || g.at || '',
        openId: gid
      });
    });
    const list = sortRecent(dedupe(items)).map((it) => {
      it.line = lineFor(it);
      it.when = activityWhen(it.at, now);
      return it;
    });
    return list;
  }

  const PURE = { SEEN_KEY, EMPTY, gameName, reactionLabel, activityWhen, itemKey, dedupe, sortRecent, lineFor, hasUnread, aggregate };
  if (typeof module !== 'undefined' && module.exports) module.exports = PURE;

  const doc = global.document;
  if (!doc || !doc.createElement) return;

  const S = 'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"';
  const IC = {
    bell: '<path d="M6 9a6 6 0 1 1 12 0c0 7 3 7 3 7H3s3 0 3-7"/><path d="M10 19a2 2 0 0 0 4 0"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    like: '<path d="M7 11v9H4v-9h3zm0 0l3.2-6.2A2 2 0 0 1 12 4h.2A1.8 1.8 0 0 1 14 5.8V9h4.2a2 2 0 0 1 2 2.3l-.8 6A2 2 0 0 1 17.4 19H7"/>',
    gg: '<path d="M10.2 8.2A4 4 0 1 0 10.2 16H12v-3.2H9.6"/><path d="M18.4 8.2A4 4 0 1 0 18.4 16H20.2v-3.2h-2.4"/>',
    trophy: '<path d="M8 4h8v4a4 4 0 0 1-8 0V4z"/><path d="M8 6H5.5A2.5 2.5 0 0 0 8 9.5"/><path d="M16 6h2.5A2.5 2.5 0 0 1 16 9.5"/><path d="M12 12v3"/><path d="M9 19h6"/><path d="M10 15h4v4h-4z"/>',
    fire: '<path d="M12 21c3.6 0 6-2.4 6-5.6 0-3.4-2.6-5.2-3.4-8.4-.2 2.2-1.4 3.4-2.6 4.2C11.2 8.4 10 6.2 10 4c-3.2 2.6-5 5.6-5 9.2C5 17.8 8 21 12 21z"/>',
    laugh: '<circle cx="12" cy="12" r="9"/><path d="M8.5 10h.01M15.5 10h.01"/><path d="M8 14.2c1.2 1.6 2.6 2.3 4 2.3s2.8-.7 4-2.3"/>',
    comment: '<path d="M5 6h14v9H9l-4 3V6z"/>',
    logged: '<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M8 9h8M8 13h5"/>'
  };

  let items = [];
  let loading = false;
  let sheet = null;
  let btn = null;

  function user() {
    try {
      const E = global.TallyItV26HistoryEngine;
      return (E && E.user && E.user()) || null;
    } catch (_) { return null; }
  }
  function client() { return global.sb || null; }
  function online() { return global.navigator ? global.navigator.onLine !== false : true; }
  function seenAt() { try { return global.localStorage.getItem(SEEN_KEY) || ''; } catch (_) { return ''; } }
  function markSeen() { try { global.localStorage.setItem(SEEN_KEY, new Date().toISOString()); } catch (_) {} paintDot(); }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

  function paintDot() {
    if (!btn) return;
    const dot = btn.querySelector('.tt-act-dot');
    if (!dot) return;
    const on = hasUnread(items, seenAt());
    dot.hidden = !on;
    btn.setAttribute('aria-label', on ? 'Activity, unread' : 'Activity');
  }

  function ensureButton() {
    const actions = doc.querySelector('.app-header-actions');
    if (!actions) return null;
    btn = doc.getElementById('btn-activity');
    if (btn) return btn;
    btn = doc.createElement('button');
    btn.type = 'button';
    btn.id = 'btn-activity';
    btn.setAttribute('aria-label', 'Activity');
    btn.setAttribute('aria-haspopup', 'dialog');
    btn.setAttribute('aria-expanded', 'false');
    btn.innerHTML = '<svg ' + S + '>' + IC.bell + '</svg><span class="tt-act-dot" hidden></span>';
    const menu = actions.querySelector('.v20-hmenu-wrap');
    if (menu) actions.insertBefore(btn, menu);
    else actions.appendChild(btn);
    btn.addEventListener('click', (e) => { e.preventDefault(); open(); });
    return btn;
  }

  function ensureSheet() {
    sheet = doc.getElementById('tt-act-sheet');
    if (sheet) return sheet;
    sheet = doc.createElement('div');
    sheet.id = 'tt-act-sheet';
    sheet.hidden = true;
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-modal', 'true');
    sheet.setAttribute('aria-labelledby', 'tt-act-title');
    sheet.innerHTML = '<div class="tt-act-panel"><div class="tt-act-bar">' +
      '<h2 id="tt-act-title" class="tt-act-title">Activity</h2>' +
      '<button type="button" class="tt-act-close" data-tt-act="close" aria-label="Close activity"><svg ' + S + '>' + IC.close + '</svg></button>' +
      '</div><div class="tt-act-body" id="tt-act-body"></div></div>';
    doc.body.appendChild(sheet);
    sheet.addEventListener('click', onSheetClick);
    sheet.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); close(); } });
    return sheet;
  }

  function iconFor(it) {
    if (it.kind === 'reaction') return IC[it.reaction] || IC.trophy;
    if (it.kind === 'comment') return IC.comment;
    return IC.logged;
  }

  function activitySkeleton() {
    const row = '<div class="tt-act-skel" aria-hidden="true"><span class="tt-act-skel-ic"></span><span class="tt-act-skel-copy"><span class="tt-act-skel-bar"></span><span class="tt-act-skel-bar is-sub"></span></span></div>';
    return '<div class="tt-act-skel-list" role="status" aria-label="Loading activity">' + row + row + row + '</div>';
  }

  function renderBody() {
    const body = doc.getElementById('tt-act-body');
    if (!body) return;
    if (loading) { body.innerHTML = activitySkeleton(); return; }
    if (!items.length) { body.innerHTML = '<p class="tt-act-empty" role="status">' + EMPTY + '</p>'; return; }
    body.innerHTML = '<ul class="tt-act-list">' + items.map((it, i) => {
      return '<li><button type="button" class="tt-act-item" data-tt-act="open" data-i="' + i + '">' +
        '<span class="tt-act-ic"><svg ' + S + '>' + iconFor(it) + '</svg></span>' +
        '<span class="tt-act-copy"><p class="tt-act-line">' + esc(it.line) + '</p>' +
        '<p class="tt-act-meta">' + esc(it.when || '') + '</p></span></button></li>';
    }).join('') + '</ul>';
  }

  async function rpc(fn, args) {
    const c = client();
    if (!c || typeof c.rpc !== 'function') return { data: null, error: { message: 'offline' } };
    try { return await c.rpc(fn, args || {}); } catch (e) { return { data: null, error: { message: (e && e.message) || 'offline' } }; }
  }

  async function trySelect(table, build) {
    const c = client();
    if (!c || typeof c.from !== 'function') return null;
    try {
      const q = build(c.from(table));
      const res = await q;
      if (!res || res.error) return null;
      return Array.isArray(res.data) ? res.data : null;
    } catch (_) { return null; }
  }

  async function load() {
    const u = user();
    if (!u || !online()) { items = []; paintDot(); return items; }
    loading = true;
    if (sheet && !sheet.hidden) renderBody();
    const selfId = String(u.id || '');
    let games = [];
    try {
      const feed = await rpc('list_feed_games', { p_limit: 50 });
      if (feed && feed.data && feed.data.ok && Array.isArray(feed.data.games)) games = feed.data.games;
    } catch (_) { games = []; }

    if (!games.length) {
      const rows = await trySelect('games', (q) => q.select('id, created_by, game_type, ended_at, posted_at, is_posted, game_participants(user_id, display_name, deleted_at)').order('ended_at', { ascending: false }).limit(50));
      if (rows) {
        games = rows.map((g) => {
          const parts = g.game_participants || [];
          const played = parts.some((p) => p && String(p.user_id) === selfId && !p.deleted_at);
          return {
            game_id: g.id, game_type: g.game_type, ended_at: g.ended_at, posted_at: g.posted_at,
            is_mine: String(g.created_by) === selfId, i_played: played || String(g.created_by) === selfId,
            recorder_name: null, created_by: g.created_by
          };
        });
      }
    }

    const mineIds = games.filter((g) => g && g.is_mine).map((g) => g.game_id).filter(Boolean).slice(0, 50);
    let reactions = [];
    let comments = [];

    if (mineIds.length) {
      const tableRx = await trySelect('game_reactions', (q) => q.select('game_id, user_id, reaction, created_at').in('game_id', mineIds).order('created_at', { ascending: false }).limit(80));
      if (tableRx && tableRx.length) reactions = tableRx;
      const tableC = await trySelect('game_comments', (q) => q.select('id, game_id, user_id, body, created_at').in('game_id', mineIds).order('created_at', { ascending: false }).limit(80));
      if (tableC && tableC.length) comments = tableC;
    }

    if (!reactions.length && mineIds.length) {
      try {
        const ix = await rpc('list_feed_interactions', { p_game_ids: mineIds });
        const map = ix && ix.data && ix.data.ok && ix.data.items ? ix.data.items : {};
        Object.keys(map).forEach((gid) => {
          const it = map[gid] || {};
          const reactors = it.reactors || {};
          Object.keys(reactors).forEach((rk) => {
            (reactors[rk] || []).forEach((r) => {
              const g = games.find((x) => String(x.game_id) === String(gid));
              reactions.push({ game_id: gid, user_id: r.user_id, display_name: r.display_name, reaction: rk, created_at: r.created_at || (g && (g.posted_at || g.ended_at)) || '' });
            });
          });
          (it.comment_preview || []).forEach((c) => comments.push(c));
        });
      } catch (_) {}
    }

    if (mineIds.length) {
      for (let i = 0; i < mineIds.length; i++) {
        const gid = mineIds[i];
        const g = games.find((x) => String(x.game_id) === String(gid));
        if (g && !(g.comment_count > 0) && comments.some((c) => String(c.game_id) === String(gid))) continue;
        try {
          const r = await rpc('list_game_comments', { p_game_id: gid, p_limit: 20 });
          if (r && r.data && r.data.ok && Array.isArray(r.data.comments)) {
            comments = comments.filter((c) => String(c.game_id) !== String(gid)).concat(r.data.comments);
          }
        } catch (_) {}
      }
    }

    const needNames = reactions.concat(comments).filter((r) => r && r.user_id && !r.display_name).map((r) => r.user_id);
    games.filter((g) => g && !g.is_mine && g.i_played && !g.recorder_name && g.created_by).forEach((g) => needNames.push(g.created_by));
    const uniq = Array.from(new Set(needNames.map(String)));
    if (uniq.length) {
      const profs = await trySelect('profiles', (q) => q.select('id, display_name').in('id', uniq.slice(0, 50)));
      if (profs) {
        const names = {};
        profs.forEach((p) => { if (p && p.id) names[String(p.id)] = p.display_name; });
        reactions.forEach((r) => { if (r && !r.display_name && names[String(r.user_id)]) r.display_name = names[String(r.user_id)]; });
        comments.forEach((c) => { if (c && !c.display_name && names[String(c.user_id)]) c.display_name = names[String(c.user_id)]; });
        games.forEach((g) => { if (g && !g.recorder_name && names[String(g.created_by)]) g.recorder_name = names[String(g.created_by)]; });
      }
    }

    games.forEach((g) => {
      if (!g || g.is_mine || !g.i_played) return;
      if (g.recorder_name) return;
      g.recorder_name = 'A friend';
    });

    items = aggregate({ games: games, reactions: reactions, comments: comments }, { selfId: selfId });
    loading = false;
    paintDot();
    if (sheet && !sheet.hidden) renderBody();
    return items;
  }

  function open() {
    ensureSheet();
    sheet.hidden = false;
    if (btn) btn.setAttribute('aria-expanded', 'true');
    try { doc.documentElement.style.setProperty('overflow', 'hidden'); } catch (_) {}
    renderBody();
    load().catch(() => { loading = false; items = items || []; renderBody(); });
    const t = doc.getElementById('tt-act-title');
    if (t) { t.setAttribute('tabindex', '-1'); try { t.focus({ preventScroll: true }); } catch (_) {} }
  }
  function close() {
    if (!sheet) return;
    sheet.hidden = true;
    if (btn) btn.setAttribute('aria-expanded', 'false');
    try { doc.documentElement.style.removeProperty('overflow'); } catch (_) {}
  }

  function openGame(it) {
    if (!it) return;
    markSeen();
    close();
    const id = it.openId || it.gameId;
    try { if (global.showView) global.showView('history'); } catch (_) {}
    try {
      const E = global.TallyItV26HistoryEngine;
      const entries = E && E.entries ? E.entries() : [];
      const hit = (entries || []).find((g) => g && (String(g.sharedGameId || '') === String(id) || String(g.id) === String(id)));
      const target = hit ? hit.id : id;
      if (global.TallyItV26History && TallyItV26History.open) TallyItV26History.open(target);
    } catch (_) {}
  }

  function onSheetClick(e) {
    if (e.target === sheet) { close(); return; }
    const t = e.target.closest && e.target.closest('[data-tt-act]');
    if (!t) return;
    const k = t.getAttribute('data-tt-act');
    if (k === 'close') { close(); return; }
    if (k === 'open') {
      const i = Number(t.getAttribute('data-i'));
      openGame(items[i]);
    }
  }

  function init() {
    ensureButton();
    ensureSheet();
    paintDot();
    let tries = 0;
    const boot = () => {
      load().catch(() => {}).then(() => {
        if (!user() && tries++ < 25) setTimeout(boot, 400);
      });
    };
    boot();
    global.addEventListener('online', () => { load().catch(() => {}); });
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init, { once: true });
  else init();

  global.TallyItActivityInbox = {
    open, close, load, markSeen, aggregate, hasUnread, pure: PURE,
    _items: () => items.slice(),
    _setItems: (list) => { items = Array.isArray(list) ? list : []; paintDot(); if (sheet && !sheet.hidden) renderBody(); }
  };
})(typeof window !== 'undefined' ? window : globalThis);
