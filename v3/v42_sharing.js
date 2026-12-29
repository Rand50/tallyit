/* TallyIt v42 - per-player game sharing. window.TallyItV42Sharing
   Creator posting stays games.is_posted (Share with friends / Players only).
   Each linked participant can turn Share with my friends ON or OFF for one game.
   Missing RPC (PGRST202 / 42883) hides the participant toggle. */
(function (global) {
  'use strict';

  const LOG_POST = 'Share with friends';
  const LOG_PRIVATE = 'Players only';
  const LOG_SAVE = 'Save to History';
  const LOG_SHARE = 'Also share with friends';

  function creatorTitle(posted) { return posted ? 'Share with friends' : 'Players only'; }
  function creatorAction(posted) { return posted ? 'Players only' : 'Share with friends'; }
  function shareToggleLabel() { return 'Share with my friends'; }
  function hiddenHint(shareOn) { return shareOn ? '' : 'Hidden from your friends'; }
  function liveSeat(s) { return !!(s && s.user_id && !s.deleted_at); }
  function mySeat(uid, game) {
    return ((game && game.seats) || []).find((s) => liveSeat(s) && s.user_id === uid) || null;
  }
  function playerCanSee(uid, game) {
    if (!uid || !game) return false;
    if (game.created_by === uid) return true;
    return !!mySeat(uid, game);
  }
  // Feed membership for a posted game:
  //   viewer recorded it, OR viewer is a live participant, OR an accepted friend recorded it,
  //   OR an accepted friend has a live seat with share_with_friends = true.
  // Players only (is_posted false) never appears in anyone's Feed.
  function feedVisible(uid, game, isFriend) {
    if (!uid || !game || game.is_posted !== true) return false;
    if (game.created_by === uid) return true;
    if (mySeat(uid, game)) return true;
    const friend = typeof isFriend === 'function' ? isFriend : () => false;
    if (game.created_by && friend(uid, game.created_by)) return true;
    return ((game.seats) || []).some((s) => liveSeat(s) && s.user_id !== uid && s.share_with_friends !== false && friend(uid, s.user_id));
  }
  function feedFlags(uid, game) {
    const seat = mySeat(uid, game);
    return { is_participant: !!seat, my_share_with_friends: seat ? seat.share_with_friends !== false : true };
  }
  function showShareToggle(x) { return !!(x && x.is_participant === true && x.is_posted === true); }
  function rpcResult(r) {
    if (!r) return { ok: false, error: 'offline', retry: true };
    const e = r.error;
    if (e) {
      const code = String(e.code || '').toUpperCase(), msg = String(e.message || '').toLowerCase();
      if (code === 'PGRST202' || code === '42883' || msg.includes('could not find the function')) return { ok: false, unavailable: true };
      return { ok: false, error: e.message || 'error', retry: true };
    }
    const d = r.data;
    if (d && d.ok === true) return Object.assign({ ok: true }, d);
    const er = (d && d.error) || 'error';
    return er === 'not_signed_in' || er === 'invalid_input' || er === 'forbidden' || er === 'not_found'
      ? { ok: false, error: er, terminal: true, message: d && d.message }
      : { ok: false, error: er, retry: true, message: d && d.message };
  }

  const PURE = { LOG_POST, LOG_PRIVATE, LOG_SAVE, LOG_SHARE, creatorTitle, creatorAction, shareToggleLabel, hiddenHint, playerCanSee, feedVisible, feedFlags, showShareToggle, rpcResult };
  if (typeof module !== 'undefined' && module.exports) module.exports = PURE;
  const doc = global.document;
  if (!doc || !doc.createElement) return;

  const $ = (s, r) => (r || doc).querySelector(s);
  const $$ = (s, r) => Array.prototype.slice.call((r || doc).querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const S = 'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"';
  const IC_PEOPLE = '<svg class="v42-ic" ' + S + '><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14.2a5 5 0 0 1 5.5 5"/></svg>';
  const IC_HIDE = '<svg class="v42-ic" ' + S + '><path d="M3 3l18 18"/><path d="M10.6 10.6A3 3 0 0 0 12 15a3 3 0 0 0 2.4-4.8"/><path d="M9.9 5.1A10.8 10.8 0 0 1 12 5c5 0 9.3 3.1 11 7-.5 1.2-1.2 2.3-2.1 3.2"/><path d="M6.1 6.1C4.2 7.4 2.7 9.1 2 12c1.7 3.9 6 7 11 7 1.4 0 2.7-.3 3.9-.7"/></svg>';

  let AV = null, probing = null;
  const STATE = new Map(); // game id -> { is_participant, my_share_with_friends, is_posted }

  const client = () => global.sb || (global.TallyItV30 && TallyItV30._client && TallyItV30._client()) || null;
  const user = () => {
    try { const E = global.TallyItV26HistoryEngine; return (E && E.user && E.user()) || null; } catch (_) { return null; }
  };

  async function rpc(name, args) {
    const c = client(); if (!c) return { ok: false, error: 'offline', retry: true };
    try { return rpcResult(await c.rpc(name, args)); } catch (e) { return { ok: false, error: (e && e.message) || 'offline', retry: true }; }
  }
  async function probe() {
    if (!user()) { AV = null; return false; }
    if (AV !== null) return AV;
    if (probing) return probing;
    probing = (async () => {
      const r = await rpc('set_participant_feed_share', { p_game_id: '00000000-0000-0000-0000-000000000000', p_share: true });
      if (r.unavailable) AV = false;
      else if (r.ok || r.terminal || r.error === 'not_found' || r.error === 'forbidden' || r.error === 'invalid_input') AV = true;
      probing = null;
      return AV;
    })();
    return probing;
  }

  function remember(id, patch) {
    const k = String(id || ''); if (!k) return;
    STATE.set(k, Object.assign({}, STATE.get(k) || {}, patch));
  }
  function fromFeedItem(x) {
    if (!x) return null;
    const id = String(x.game_id || x.id || '');
    if (!id) return null;
    const part = x.is_participant === true || x.i_played === true;
    const share = x.my_share_with_friends !== false;
    remember(id, { is_participant: part, my_share_with_friends: share, is_posted: x.is_posted !== false });
    return STATE.get(id);
  }

  async function loadSeat(sid) {
    const u = user(); const c = client(); if (!u || !c || !sid) return null;
    try {
      const { data, error } = await c.from('game_participants').select('user_id,share_with_friends,deleted_at').eq('game_id', sid).eq('user_id', u.id).maybeSingle();
      if (error) {
        const msg = String(error.message || '').toLowerCase();
        if (error.code === 'PGRST204' || error.code === '42703' || msg.includes('share_with_friends')) { AV = false; return null; }
        return STATE.get(String(sid)) || null;
      }
      if (!data || data.deleted_at) { remember(sid, { is_participant: false, my_share_with_friends: true }); return STATE.get(String(sid)); }
      remember(sid, { is_participant: true, my_share_with_friends: data.share_with_friends !== false });
      return STATE.get(String(sid));
    } catch (_) { return STATE.get(String(sid)) || null; }
  }

  function pillHtml(id, st, posted) {
    const on = st.my_share_with_friends !== false;
    const hint = hiddenHint(on);
    return '<div class="v42-share" data-v42="1" data-game-id="' + esc(id) + '">' +
      '<button type="button" class="v42-pill' + (on ? ' is-on' : '') + '" data-v42="1" data-v42-act="toggle" data-game-id="' + esc(id) + '" aria-pressed="' + (on ? 'true' : 'false') + '" aria-label="Share with my friends">' +
      (on ? IC_PEOPLE : IC_HIDE) + '<span>Share with my friends</span><b>' + (on ? 'On' : 'Off') + '</b></button>' +
      (hint ? '<p class="v42-hint">' + esc(hint) + '</p>' : '') +
      (posted ? '' : '') +
      '</div>';
  }

  function paint(host, id, st, posted) {
    if (!host || !st || !showShareToggle({ is_participant: st.is_participant, is_posted: posted })) {
      if (host) $$('[data-v42]', host).forEach((n) => n.remove());
      return;
    }
    $$('[data-v42]', host).forEach((n) => n.remove());
    host.insertAdjacentHTML('beforeend', pillHtml(id, st, posted));
  }

  async function decorateFeed(list, games) {
    if (!list) return;
    const ready = await probe(); if (ready === false) return;
    $$('.v30-fd-card', list).forEach((card, i) => {
      const g = games[i]; if (!g) return;
      const st = fromFeedItem(g);
      paint(card, String(g.game_id), st, g.is_posted !== false);
    });
  }

  function sidOf(d) { return String((d && (d.sharedId || (d.record && d.record.sharedGameId) || (d.game && d.game.id))) || ''); }
  function postedOf(d) {
    if (d && d.game && typeof d.game.is_posted === 'boolean') return d.game.is_posted;
    try { const f = global.TallyItV30 && TallyItV30._flags && TallyItV30._flags.get(sidOf(d)); if (f && typeof f.is_posted === 'boolean') return f.is_posted; } catch (_) {}
    return false;
  }

  async function decorateDetail(root, d) {
    if (!root) return;
    $$('[data-v42]', root).forEach((n) => n.remove());
    const ready = await probe(); if (ready === false) return;
    const sid = sidOf(d); if (!sid || !d || !d.ok) return;
    const posted = postedOf(d);
    let st = STATE.get(sid);
    if (!st || typeof st.is_participant !== 'boolean') st = await loadSeat(sid);
    if (d.game && typeof d.game.is_participant === 'boolean') remember(sid, { is_participant: d.game.is_participant, my_share_with_friends: d.game.my_share_with_friends !== false });
    st = STATE.get(sid) || st;
    const col = $('.v26-hist-body .v26-hist-col', root); if (!col) return;
    const anchor = $('[data-v30="vis"]', root) || $('.v26-hist-winner', col);
    if (!anchor) return;
    if (!showShareToggle({ is_participant: !!(st && st.is_participant), is_posted: posted })) return;
    const wrap = doc.createElement('section');
    wrap.className = 'v26-hist-sec v42-sec';
    wrap.setAttribute('data-v42', '1');
    wrap.setAttribute('aria-label', 'Share with my friends');
    wrap.innerHTML = pillHtml(sid, st, posted);
    anchor.after(wrap);
  }

  async function toggle(id, btn) {
    const sid = String(id || ''); if (!sid) return;
    const st = STATE.get(sid) || { is_participant: true, my_share_with_friends: true };
    const next = st.my_share_with_friends === false;
    if (btn) { btn.disabled = true; btn.setAttribute('aria-busy', 'true'); }
    const r = await rpc('set_participant_feed_share', { p_game_id: sid, p_share: next });
    if (btn) { btn.disabled = false; btn.removeAttribute('aria-busy'); }
    if (r.unavailable) { AV = false; $$('[data-v42]').forEach((n) => n.remove()); return; }
    if (!r.ok) return;
    remember(sid, { my_share_with_friends: r.share_with_friends !== false, is_participant: true });
    try {
      const Fd = global.TallyItV30Feed;
      if (Fd && Fd._state && Array.isArray(Fd._state.games)) {
        Fd._state.games.forEach((g) => { if (String(g.game_id) === sid) { g.my_share_with_friends = r.share_with_friends !== false; g.is_participant = true; } });
        if (typeof Fd.sync === 'function') Fd.sync();
      }
    } catch (_) {}
    const sheet = doc.getElementById('v26-hist-sheet');
    if (sheet && !sheet.hidden) {
      const D = global.TallyItV26History, s = D && D._state && D._state();
      if (s && s.data) decorateDetail(sheet, s.data);
    }
  }

  function onClick(e) {
    const b = e.target.closest && e.target.closest('[data-v42-act="toggle"]');
    if (!b) return;
    e.preventDefault(); e.stopPropagation();
    toggle(b.getAttribute('data-game-id'), b);
  }

  function hookDetail() {
    const V = global.TallyItV30; if (!V || typeof V.decorateDetail !== 'function' || V.decorateDetail.__v42) return;
    const orig = V.decorateDetail.bind(V);
    const w = function (root, d) { const out = orig(root, d); try { decorateDetail(root, d); } catch (_) {} return out; };
    w.__v42 = true; V.decorateDetail = w;
  }
  function init() {
    hookDetail();
    doc.addEventListener('click', onClick, true);
    const V = global.TallyItV30; if (V && V.onChange) V.onChange(() => { hookDetail(); });
    setTimeout(() => { hookDetail(); probe(); }, 1600);
  }

  global.TallyItV42Sharing = { probe, decorateFeed, decorateDetail, toggle, _state: STATE, pure: PURE };
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init, { once: true }); else init();
})(typeof window !== 'undefined' ? window : globalThis);
