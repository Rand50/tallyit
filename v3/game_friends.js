/* TallyIt: send a friend request to a signed-in co-player.
   Status helper + request/accept flow are pure and unit-tested.
   UI: History game detail player list, and an active-game Players sheet
   (header menu) so the scoring table stays clean.
   Reuses send_friend_request(identifier) with the co-player friend_code,
   which participants can already read via profiles RLS (can_view_profile). */
(function (global) {
  'use strict';

  const sameId = (a, b) => {
    const x = String(a == null ? '' : a).trim().toLowerCase();
    const y = String(b == null ? '' : b).trim().toLowerCase();
    return !!x && x === y;
  };
  const playerUserId = (p) => {
    if (!p) return null;
    const id = p.userId || p.user_id || null;
    return id == null || String(id).trim() === '' ? null : String(id);
  };
  const playerName = (p) => String((p && (p.name || p.displayName || p.display_name)) || 'Player');
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

  function findFriend(list, uid) {
    return (list || []).find((f) => f && sameId(f.userId || f.user_id || f.other_user_id, uid)) || null;
  }

  function coPlayerFriendStatus(opts) {
    const o = opts || {};
    const meId = o.meId || null;
    const uid = playerUserId(o.player);
    if (!meId || !uid) return 'guest';
    if (sameId(uid, meId)) return 'self';
    const friends = o.friends || {};
    if (findFriend(friends.accepted, uid)) return 'friends';
    if (findFriend(friends.outgoing, uid)) return 'requested';
    if (findFriend(friends.incoming, uid)) return 'accept';
    return 'add';
  }

  function flattenGamePlayers(game) {
    const out = [];
    const seen = new Set();
    const push = (p) => {
      if (!p) return;
      const name = playerName(p);
      const uid = playerUserId(p);
      const key = (uid || '') + '|' + name.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      out.push({ name, userId: uid, user_id: uid });
    };
    ((game && game.players) || []).forEach((p) => {
      if (p && Array.isArray(p.members) && p.members.length) p.members.forEach(push);
      else push(p);
    });
    return out;
  }

  function actionHtml(status, player) {
    const name = playerName(player);
    const uid = playerUserId(player) || '';
    if (status === 'add') {
      return `<button type="button" class="gf-btn gf-btn-add" data-gf-act="add" data-gf-uid="${esc(uid)}" data-gf-name="${esc(name)}" aria-label="Add Friend: ${esc(name)}">+ Add Friend</button>`;
    }
    if (status === 'requested') {
      return `<button type="button" class="gf-pill gf-pill-requested" disabled aria-label="Friend request sent to ${esc(name)}">Requested</button>`;
    }
    if (status === 'accept') {
      return `<button type="button" class="gf-btn gf-btn-accept" data-gf-act="accept" data-gf-uid="${esc(uid)}" data-gf-name="${esc(name)}" aria-label="Accept friend request from ${esc(name)}">Accept</button>`;
    }
    if (status === 'friends') {
      return `<span class="gf-pill gf-pill-friends">Friends</span>`;
    }
    return '';
  }

  function knownFriendCode(friends, uid) {
    const all = [].concat((friends && friends.accepted) || [], (friends && friends.outgoing) || [], (friends && friends.incoming) || []);
    const f = findFriend(all, uid);
    return (f && (f.friendCode || f.friend_code)) || '';
  }

  async function sendCoPlayerFriendRequest(ctx) {
    const c = ctx || {};
    const status = coPlayerFriendStatus(c);
    if (status === 'requested') return { ok: true, status: 'already_pending' };
    if (status === 'friends') return { ok: true, status: 'already_friends' };
    if (status === 'accept') return { ok: false, error: 'This player already sent you a request.', status };
    if (status !== 'add') return { ok: false, error: 'This seat cannot receive a friend request.', status };
    const uid = playerUserId(c.player);
    const name = playerName(c.player);
    let code = knownFriendCode(c.friends, uid);
    try {
      if (!code && typeof c.lookupFriendCode === 'function') code = await c.lookupFriendCode(uid);
    } catch (e) {
      return { ok: false, error: (e && e.message) || 'Could not look up that player.' };
    }
    if (!code) return { ok: false, error: 'Could not look up that player.' };
    let r;
    try {
      r = await c.sendFriendRequest(code);
    } catch (e) {
      return { ok: false, error: (e && e.message) || 'Could not send friend request.' };
    }
    if (!r || !r.ok) return { ok: false, error: (r && r.error) || 'Could not send friend request.' };
    try { if (typeof c.refreshFriends === 'function') await c.refreshFriends(); } catch (_) {}
    const who = (r.target && (r.target.display_name || r.target.displayName)) || name;
    return { ok: true, status: r.status || 'pending', toast: 'Friend request sent to ' + who, result: r };
  }

  async function acceptCoPlayerFriendRequest(ctx) {
    const c = ctx || {};
    const status = coPlayerFriendStatus(c);
    if (status !== 'accept') return { ok: false, error: 'No incoming friend request from this player.', status };
    const uid = playerUserId(c.player);
    const row = findFriend((c.friends && c.friends.incoming) || [], uid);
    if (!row || !(row.friendshipId || row.friendship_id || row.id)) return { ok: false, error: 'Friend request not found.' };
    let r;
    try {
      r = await c.respondFriendRequest(row.friendshipId || row.friendship_id || row.id, 'accept');
    } catch (e) {
      return { ok: false, error: (e && e.message) || 'Could not accept that request.' };
    }
    if (!r || !r.ok) return { ok: false, error: (r && r.error) || 'Could not accept that request.' };
    try { if (typeof c.refreshFriends === 'function') await c.refreshFriends(); } catch (_) {}
    return { ok: true, status: 'accepted', toast: 'You are now friends with ' + playerName(c.player), result: r };
  }

  const api = {
    coPlayerFriendStatus,
    flattenGamePlayers,
    actionHtml,
    sendCoPlayerFriendRequest,
    acceptCoPlayerFriendRequest,
    playerUserId
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.TallyItGameFriends = api;

  const doc = global.document;
  if (!doc) return;

  const $ = (sel, root) => (root || doc).querySelector(sel);
  const stateNow = () => {
    try { return (global.ScoreTracker && global.ScoreTracker.getState && global.ScoreTracker.getState()) || {}; } catch (_) { return {}; }
  };
  const meId = () => {
    const st = stateNow();
    const eng = global.TallyItV26HistoryEngine;
    const u = (eng && eng.user && eng.user()) || null;
    return (u && u.id) || (st.selfPlayer && st.selfPlayer.userId) || null;
  };
  const friendsNow = () => {
    const st = stateNow();
    return (st.social && st.social.friends) || { accepted: [], incoming: [], outgoing: [] };
  };

  async function lookupFriendCode(uid) {
    const known = knownFriendCode(friendsNow(), uid);
    if (known) return known;
    const S = global.SocialAPI;
    if (S && typeof S.lookupProfileById === 'function') {
      const p = await S.lookupProfileById(uid);
      return (p && (p.friend_code || p.friendCode)) || '';
    }
    return '';
  }

  async function refreshFriends() {
    if (typeof global.refreshSocial === 'function') await global.refreshSocial(true, true);
    else if (global.TallyItV26HistoryEngine && global.TallyItV26HistoryEngine.refreshSocial) global.TallyItV26HistoryEngine.refreshSocial();
  }

  function toast(msg, kind) {
    let el = doc.getElementById('gf-toast');
    if (!el) {
      el = doc.createElement('div');
      el.id = 'gf-toast';
      el.className = 'gf-toast';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      doc.body.appendChild(el);
    }
    el.textContent = msg || '';
    el.dataset.kind = kind || 'ok';
    el.hidden = !msg;
    clearTimeout(toast._t);
    if (msg) toast._t = setTimeout(() => { el.hidden = true; }, 2800);
  }

  function rowHtml(player, friends, me) {
    const status = coPlayerFriendStatus({ meId: me, player, friends });
    const action = actionHtml(status, player);
    return `<li class="gf-row" data-gf-status="${esc(status)}"><span class="gf-name">${esc(playerName(player))}</span>${action}</li>`;
  }

  function listHtml(players, friends, me) {
    const seats = flattenGamePlayers({ players });
    if (!seats.length) return '<p class="gf-empty">No players in this game.</p>';
    return `<ul class="gf-list" role="list">${seats.map((p) => rowHtml(p, friends, me)).join('')}</ul>`;
  }

  function historyPlayers(st) {
    const rec = st && st.data && st.data.record;
    if (!rec) return [];
    return rec.players || [];
  }

  let decorating = false;
  function decorateHistory() {
    if (decorating) return;
    const sheet = doc.getElementById('v26-hist-sheet');
    if (!sheet || sheet.hidden) return;
    const H = global.TallyItV26History;
    const st = H && H._state ? H._state() : null;
    if (!st || st.mode !== 'view' || !st.data || !st.data.ok) return;
    const body = sheet.querySelector('.v26-hist-body') || sheet;
    const html = `<section id="gf-hist-players" class="gf-hist" aria-label="Players"><div class="gf-hist-h"><h3>Players</h3></div>${listHtml(historyPlayers(st), friendsNow(), meId())}</section>`;
    const box = sheet.querySelector('#gf-hist-players');
    if (box && box.outerHTML === html) return;
    decorating = true;
    try {
      if (box) box.outerHTML = html;
      else {
        const standings = sheet.querySelector('.v26-hist-standings, .v26-hist-ae');
        const host = standings ? standings.closest('section') : null;
        const col = sheet.querySelector('.v26-hist-col') || body;
        if (host && host.parentNode) host.insertAdjacentHTML('afterend', html);
        else col.insertAdjacentHTML('beforeend', html);
      }
    } finally { decorating = false; }
  }

  function activePlayers() {
    const st = stateNow();
    const g = st.currentGame;
    if (!g) return [];
    if (Array.isArray(g.nzRoster) && g.nzRoster.length) return g.nzRoster;
    return g.players || [];
  }

  function gameIsOpen() {
    const st = stateNow();
    return !!(st.currentGame && (st.currentView === 'active' || st.currentView === 'game'));
  }

  function ensureMenuItem() {
    const menu = doc.getElementById('v20-header-menu');
    if (!menu) return;
    let b = doc.getElementById('gf-menu-players');
    if (!b) {
      b = doc.createElement('button');
      b.type = 'button';
      b.id = 'gf-menu-players';
      b.className = 'v20-hmenu-item';
      b.setAttribute('role', 'menuitem');
      b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="8.5" r="3.25"/><path d="M3.5 19.5c0-3 2.5-5 5.5-5s5.5 2 5.5 5"/><circle cx="16.5" cy="9.5" r="2.5"/><path d="M16.5 14.5c2.2 0 4 1.5 4 4.5"/></svg><span>Players</span>';
      const signout = doc.getElementById('btn-signout');
      if (signout) menu.insertBefore(b, signout);
      else menu.appendChild(b);
      b.addEventListener('click', () => {
        if (typeof global.closeHeaderMenu === 'function') global.closeHeaderMenu();
        openPlayersSheet();
      });
    }
    const hidePlayers = !(gameIsOpen() && meId());
    if (b.hidden !== hidePlayers) b.hidden = hidePlayers;
  }

  function sheetEl() {
    let el = doc.getElementById('gf-players-sheet');
    if (el) return el;
    el = doc.createElement('div');
    el.id = 'gf-players-sheet';
    el.className = 'gf-sheet';
    el.hidden = true;
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-labelledby', 'gf-players-title');
    el.innerHTML = '<div class="gf-sheet-card"><header class="gf-sheet-head"><h2 id="gf-players-title" tabindex="-1">Players</h2><button type="button" class="gf-icon-btn" data-gf-close="1" aria-label="Close"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></header><div id="gf-players-body" class="gf-sheet-body"></div></div>';
    doc.body.appendChild(el);
    el.addEventListener('click', (e) => { if (e.target === el || e.target.closest('[data-gf-close]')) closePlayersSheet(); });
    el.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); closePlayersSheet(); } });
    return el;
  }

  function renderPlayersSheet() {
    const body = doc.getElementById('gf-players-body');
    if (!body) return;
    body.innerHTML = listHtml(activePlayers(), friendsNow(), meId());
  }

  function openPlayersSheet() {
    const el = sheetEl();
    renderPlayersSheet();
    el.hidden = false;
    const t = doc.getElementById('gf-players-title');
    if (t) { try { t.focus({ preventScroll: true }); } catch (_) { t.focus(); } }
  }
  function closePlayersSheet() {
    const el = doc.getElementById('gf-players-sheet');
    if (el) el.hidden = true;
  }

  async function onAction(btn) {
    const act = btn.getAttribute('data-gf-act');
    const uid = btn.getAttribute('data-gf-uid');
    const name = btn.getAttribute('data-gf-name') || 'Player';
    const player = { name, userId: uid };
    const S = global.SocialAPI;
    if (!S) { toast('Friends are not available right now.', 'err'); return; }
    btn.disabled = true;
    btn.setAttribute('aria-busy', 'true');
    try {
      if (act === 'add') {
        const r = await sendCoPlayerFriendRequest({
          meId: meId(), player, friends: friendsNow(),
          lookupFriendCode,
          sendFriendRequest: (code) => S.sendFriendRequest(code),
          refreshFriends
        });
        if (!r.ok) { toast(r.error || 'Could not send friend request.', 'err'); btn.disabled = false; btn.removeAttribute('aria-busy'); return; }
        toast(r.toast || ('Friend request sent to ' + name), 'ok');
      } else if (act === 'accept') {
        const r = await acceptCoPlayerFriendRequest({
          meId: meId(), player, friends: friendsNow(),
          respondFriendRequest: (id, action) => S.respondFriendRequest(id, action),
          refreshFriends
        });
        if (!r.ok) { toast(r.error || 'Could not accept that request.', 'err'); btn.disabled = false; btn.removeAttribute('aria-busy'); return; }
        toast(r.toast || ('You are now friends with ' + name), 'ok');
      }
    } catch (e) {
      toast((e && e.message) || 'Could not update friends.', 'err');
      btn.disabled = false;
      btn.removeAttribute('aria-busy');
      return;
    }
    decorateHistory();
    if (doc.getElementById('gf-players-sheet') && !doc.getElementById('gf-players-sheet').hidden) renderPlayersSheet();
  }

  function onClick(e) {
    const btn = e.target && e.target.closest && e.target.closest('[data-gf-act]');
    if (!btn || btn.disabled) return;
    e.preventDefault();
    onAction(btn);
  }

  function tick() {
    ensureMenuItem();
    decorateHistory();
  }

  function init() {
    doc.addEventListener('click', onClick);
    const sheet = doc.getElementById('v26-hist-sheet');
    if (sheet && global.MutationObserver) new MutationObserver(() => decorateHistory()).observe(sheet, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
    global.addEventListener('tallyit:game-edited', () => decorateHistory());
    const wrapRefresh = () => {
      if (typeof global.refreshSocial !== 'function' || global.refreshSocial.__gfWrapped) return;
      const orig = global.refreshSocial;
      const wrapped = async function () {
        const r = await orig.apply(this, arguments);
        try { tick(); } catch (_) {}
        return r;
      };
      wrapped.__gfWrapped = true;
      global.refreshSocial = wrapped;
    };
    wrapRefresh();
    setInterval(() => { wrapRefresh(); tick(); }, 800);
    tick();
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})(typeof window !== 'undefined' ? window : globalThis);
