/* TallyIt v40 - reactions and comments on posted Feed games. window.TallyItV40FeedInteractions
   Five quick reactions (Like, GG, Trophy, Fire, Laugh) and a comment thread on Feed cards and the
   post detail view. One list_feed_interactions RPC per Feed page. Missing RPCs (PGRST202 / 42883)
   hide every control and log nothing. */
(function (global) {
  'use strict';

  const REACTIONS = ['like', 'gg', 'trophy', 'fire', 'laugh'];
  const LABELS = { like: 'Like', gg: 'GG', trophy: 'Trophy', fire: 'Fire', laugh: 'Laugh' };
  const COMMENT_MAX = 500, COMMENT_COUNT_FROM = 450;

  function reactionLabel(k) { return LABELS[k] || ''; }
  function isReaction(k) { return REACTIONS.indexOf(k) >= 0; }
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  function cpLen(s) { return Array.from(String(s == null ? '' : s)).length; }
  function clampComment(s) { const t = String(s == null ? '' : s).replace(/\r\n?/g, '\n'); return cpLen(t) <= COMMENT_MAX ? t : Array.from(t).slice(0, COMMENT_MAX).join(''); }
  function validateComment(s) {
    const body = String(s == null ? '' : s).trim();
    if (!body) return { ok: false, error: 'empty', message: 'Write a comment first.' };
    if (cpLen(body) > COMMENT_MAX) return { ok: false, error: 'too_long', message: 'Comments can be up to 500 characters.' };
    return { ok: true, body };
  }
  function countLeft(len) { len = Number(len) || 0; return len < COMMENT_COUNT_FROM ? '' : Math.max(0, COMMENT_MAX - len) + ' left'; }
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
    return er === 'not_signed_in' || er === 'invalid_input' ? { ok: false, error: er, terminal: true, message: d && d.message } : { ok: false, error: er, retry: true, message: d && d.message };
  }
  function rpcProbe(x) { if (!x) return null; if (x.ok) return true; if (x.unavailable) return false; if (x.terminal) return true; return null; }
  function emptyCounts() { return { like: 0, gg: 0, trophy: 0, fire: 0, laugh: 0 }; }
  function normItem(x) {
    const c = emptyCounts(), src = (x && x.counts) || {};
    REACTIONS.forEach((k) => { c[k] = Math.max(0, Number(src[k]) || 0); });
    const mine = Array.isArray(x && x.my_reactions) ? x.my_reactions.filter(isReaction) : [];
    const reactors = {};
    REACTIONS.forEach((k) => { reactors[k] = Array.isArray(x && x.reactors && x.reactors[k]) ? x.reactors[k] : []; });
    return {
      counts: c,
      my_reactions: mine,
      reactors,
      comment_count: Math.max(0, Number(x && x.comment_count) || 0),
      comment_preview: Array.isArray(x && x.comment_preview) ? x.comment_preview : []
    };
  }
  function optimisticToggle(item, reaction) {
    const n = normItem(item);
    if (!isReaction(reaction)) return n;
    const on = n.my_reactions.indexOf(reaction) >= 0;
    n.counts[reaction] = Math.max(0, n.counts[reaction] + (on ? -1 : 1));
    n.my_reactions = on ? n.my_reactions.filter((k) => k !== reaction) : n.my_reactions.concat([reaction]);
    return n;
  }
  function reactorSummary(names, youFirst) {
    const list = (names || []).map((s) => String(s || '').trim()).filter(Boolean);
    if (!list.length) return '';
    if (list.length === 1) return list[0];
    if (list.length === 2) return list[0] + ' and ' + list[1];
    if (list.length === 3 && !youFirst) return list[0] + ', ' + list[1] + ', and ' + list[2];
    const extra = list.length - 2;
    return list[0] + ', ' + list[1] + ', and ' + extra + (extra === 1 ? ' other' : ' others');
  }
  function commentCountLabel(n) { n = Number(n) || 0; if (n <= 0) return 'Comment'; if (n === 1) return '1 comment'; return n + ' comments'; }
  function emptyThread() { return 'No comments yet. Write the first one.'; }
  function offlineCopy() { return 'You\u2019re offline. Reactions and comments wait until you reconnect.'; }
  function errorCopy() { return 'Could not save that. Check your connection and try again.'; }
  function canSend(body, busy) { return !busy && !!String(body == null ? '' : body).trim(); }
  function enterSends(e, mobile) { return !mobile && e && e.key === 'Enter' && !e.shiftKey; }
  function postedLabel(iso, now) {
    try { if (typeof require === 'function') { const F = require('./v30_feed.js'); if (F && F.postedLabel) return F.postedLabel(iso, now); } } catch (_) {}
    const feed = global.TallyItV30Feed; if (feed && feed.pure && feed.pure.postedLabel) return feed.pure.postedLabel(iso, now);
    return '';
  }

  const PURE = { REACTIONS, reactionLabel, isReaction, esc, cpLen, clampComment, validateComment, countLeft, rpcResult, rpcProbe, emptyCounts, normItem, optimisticToggle, reactorSummary, commentCountLabel, emptyThread, offlineCopy, errorCopy, canSend, enterSends, postedLabel, COMMENT_MAX, COMMENT_COUNT_FROM };
  if (typeof module !== 'undefined' && module.exports) module.exports = PURE;
  const doc = global.document;
  if (!doc || !doc.createElement) return;

  const $ = (s, r) => (r || doc).querySelector(s);
  const $$ = (s, r) => Array.prototype.slice.call((r || doc).querySelectorAll(s));
  const V = () => global.TallyItV30 || null;
  const user = () => { const v = V(); try { return (v && v._user && v._user()) || null; } catch (_) { return null; } };
  const online = () => global.navigator ? global.navigator.onLine !== false : true;
  const mobile = () => !!(global.matchMedia && global.matchMedia('(pointer: coarse)').matches);
  const S = 'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"';
  const IC = {
    like: '<path d="M7 11v9H4v-9h3zm0 0l3.2-6.2A2 2 0 0 1 12 4h.2A1.8 1.8 0 0 1 14 5.8V9h4.2a2 2 0 0 1 2 2.3l-.8 6A2 2 0 0 1 17.4 19H7"/>',
    gg: '<path d="M10.2 8.2A4 4 0 1 0 10.2 16H12v-3.2H9.6"/><path d="M18.4 8.2A4 4 0 1 0 18.4 16H20.2v-3.2h-2.4"/>',
    trophy: '<path d="M8 4h8v4a4 4 0 0 1-8 0V4z"/><path d="M8 6H5.5A2.5 2.5 0 0 0 8 9.5"/><path d="M16 6h2.5A2.5 2.5 0 0 1 16 9.5"/><path d="M12 12v3"/><path d="M9 19h6"/><path d="M10 15h4v4h-4z"/>',
    fire: '<path d="M12 21c3.6 0 6-2.4 6-5.6 0-3.4-2.6-5.2-3.4-8.4-.2 2.2-1.4 3.4-2.6 4.2C11.2 8.4 10 6.2 10 4c-3.2 2.6-5 5.6-5 9.2C5 17.8 8 21 12 21z"/>',
    laugh: '<circle cx="12" cy="12" r="9"/><path d="M8.5 10h.01M15.5 10h.01"/><path d="M8 14.2c1.2 1.6 2.6 2.3 4 2.3s2.8-.7 4-2.3"/>',
    comment: '<path d="M5 6h14v9H9l-4 3V6z"/>'
  };

  let AV = null, AVuid = null, probing = null;
  const CACHE = new Map(); // game_id -> item
  const THREAD = new Map(); // game_id -> { comments, st, err }
  const OPEN = new Set(); // feed cards with comments expanded
  const BUSY = new Set();
  let lastIds = [];

  function live() { const u = user(); return !!(u && AV === true && AVuid === u.id); }
  async function rpc(fn, args) {
    const v = V(), c = v && v._client && v._client();
    if (!c || typeof c.rpc !== 'function') return { ok: false, error: 'offline', retry: true };
    try { return rpcResult(await c.rpc(fn, args || {})); }
    catch (e) { return { ok: false, error: (e && e.message) || 'offline', retry: true }; }
  }
  function probe() {
    const u = user(), v = V();
    if (!u || !v || !v.isOn || !v.isOn()) { AV = null; AVuid = null; return Promise.resolve(false); }
    if (AVuid === u.id && AV !== null) return Promise.resolve(AV);
    if (probing) return probing;
    probing = (async () => {
      const r = await rpc('list_feed_interactions', { p_game_ids: [] });
      probing = null;
      let a = rpcProbe(r);
      if (a === null) return false;
      AV = a; AVuid = u.id;
      return a;
    })();
    return probing;
  }

  function itemOf(id) { return CACHE.get(String(id)) || normItem(null); }
  function namesFor(item) {
    const seen = [], add = (n) => { n = String(n || '').trim(); if (n && seen.indexOf(n) < 0) seen.push(n); };
    const u = user();
    REACTIONS.forEach((k) => {
      (item.reactors[k] || []).forEach((r) => {
        if (u && r && String(r.user_id) === String(u.id)) add('You');
        else add(r && r.display_name);
      });
    });
    if (item.my_reactions.length && seen.indexOf('You') < 0) seen.unshift('You');
    return seen;
  }
  function whoLine(item) {
    const names = namesFor(item);
    const total = REACTIONS.reduce((n, k) => n + (item.counts[k] || 0), 0);
    if (!total) return '';
    if (names.length) {
      const extra = Math.max(0, total - names.length);
      if (extra && names.length >= 2) return names[0] + ', ' + names[1] + ', and ' + (extra + names.length - 2) + ' others';
      return reactorSummary(names, names[0] === 'You');
    }
    return total === 1 ? '1 reaction' : total + ' reactions';
  }

  function rxButtons(id, item) {
    return REACTIONS.map((k) => {
      const on = item.my_reactions.indexOf(k) >= 0, n = item.counts[k] || 0;
      return '<button type="button" class="v40-rx' + (on ? ' is-on' : '') + '" data-v40="1" data-v40-act="react" data-v40-rx="' + k + '" data-game-id="' + esc(id) + '" aria-pressed="' + (on ? 'true' : 'false') + '" aria-label="' + esc(LABELS[k] + (n ? ', ' + n : '')) + '"><svg class="v40-ic" ' + S + '>' + IC[k] + '</svg>' + (n ? '<span class="v40-n">' + n + '</span>' : '') + '</button>';
    }).join('');
  }
  function commentBtn(id, item, expanded) {
    const n = item.comment_count || 0;
    return '<button type="button" class="v40-cbtn' + (expanded ? ' is-on' : '') + '" data-v40="1" data-v40-act="comments" data-game-id="' + esc(id) + '" aria-expanded="' + (expanded ? 'true' : 'false') + '" aria-label="' + esc(commentCountLabel(n)) + '"><svg class="v40-ic" ' + S + '>' + IC.comment + '</svg><span>' + esc(n ? String(n) : 'Comment') + '</span></button>';
  }
  function composerHtml(id, where) {
    return '<form class="v40-compose" data-v40="1" data-v40-form="' + esc(id) + '" data-v40-where="' + where + '">' +
      '<label class="v40-sr" for="v40-in-' + where + '-' + esc(id) + '">Write a comment</label>' +
      '<textarea id="v40-in-' + where + '-' + esc(id) + '" class="v40-in" data-v40="1" maxlength="500" rows="2" placeholder="Write a comment" enterkeyhint="send"></textarea>' +
      '<div class="v40-compose-row"><span class="v40-left" data-v40-left></span>' +
      '<button type="submit" class="v40-send" data-v40="1" disabled>Send comment</button></div></form>';
  }
  function commentRow(c) {
    const when = postedLabel(c.created_at) || '';
    const del = c.can_delete ? '<button type="button" class="v40-del" data-v40="1" data-v40-act="delete" data-v40-cid="' + esc(c.id) + '" data-game-id="' + esc(c.game_id) + '">Delete</button>' : '';
    return '<article class="v40-c" data-v40="1"><header class="v40-c-h"><b>' + esc(c.display_name || 'Player') + '</b><span>' + esc(when) + '</span>' + del + '</header><p class="v40-c-b">' + esc(c.body) + '</p></article>';
  }
  function threadHtml(id, where, offline) {
    const th = THREAD.get(String(id)) || { comments: [], st: 'idle' };
    let body = '';
    if (th.st === 'loading') body = '<p class="v40-msg" role="status">Loading comments\u2026</p>';
    else if (th.st === 'error') body = '<p class="v40-msg" role="alert">' + esc(errorCopy()) + '</p><button type="button" class="v40-retry" data-v40="1" data-v40-act="reload" data-game-id="' + esc(id) + '">Retry</button>';
    else if (offline) body = '<p class="v40-msg" role="status">' + esc(offlineCopy()) + '</p>';
    else if (!th.comments.length) body = '<p class="v40-msg" role="status">' + esc(emptyThread()) + '</p>';
    else body = th.comments.map(commentRow).join('');
    return '<div class="v40-thread" data-v40="1" data-game-id="' + esc(id) + '">' + body + (offline ? '' : composerHtml(id, where)) + '</div>';
  }
  function barHtml(id, item, opts) {
    const o = opts || {}, who = whoLine(item);
    return '<div class="v40-ix" data-v40="1" data-game-id="' + esc(id) + '">' +
      '<div class="v40-bar"><div class="v40-rxs" role="group" aria-label="Reactions">' + rxButtons(id, item) + '</div>' + commentBtn(id, item, !!o.expanded) + '</div>' +
      (who ? '<button type="button" class="v40-who" data-v40="1" data-v40-act="who" data-game-id="' + esc(id) + '" title="' + esc(who) + '">' + esc(who) + '</button>' : '') +
      '<p class="v40-err" data-v40-err hidden></p>' +
      (o.thread ? threadHtml(id, o.where || 'feed', o.offline) : '') +
      '</div>';
  }

  function paintFeedCard(card, game, offline) {
    if (!card || !game) return;
    const id = String(game.game_id || ''); if (!id) return;
    $$('[data-v40]', card).forEach((n) => { if (n.classList.contains('v40-ix')) n.remove(); });
    if (!live()) return;
    const item = itemOf(id), expanded = OPEN.has(id);
    card.insertAdjacentHTML('beforeend', barHtml(id, item, { expanded, thread: expanded, where: 'feed', offline }));
    card.setAttribute('data-v40-ready', '1');
  }
  function decorateFeed(list, games, offline) {
    if (!list || !live()) return;
    $$('.v30-fd-card', list).forEach((c, i) => paintFeedCard(c, games[i], offline));
  }
  async function loadFor(ids) {
    lastIds = (ids || []).map(String).filter(Boolean);
    if (!lastIds.length) return;
    const ready = await probe(); if (!ready) return;
    const r = await rpc('list_feed_interactions', { p_game_ids: lastIds });
    if (r.unavailable) { AV = false; stripAll(); return; }
    if (!r.ok) return;
    const items = r.items || {};
    lastIds.forEach((id) => { CACHE.set(id, normItem(items[id] || items[id.toLowerCase()] || null)); });
    refreshVisible();
  }
  function stripAll() {
    $$('.v40-ix').forEach((n) => n.remove());
    $$('[data-v40-ready]').forEach((n) => n.removeAttribute('data-v40-ready'));
  }
  function refreshVisible() {
    const panel = doc.getElementById('soc-panel-feed');
    const feed = global.TallyItV30Feed;
    if (panel && feed && feed._state) decorateFeed(panel.querySelector('.v30-fd-cards'), feed._state.games || [], feed.mode && feed.mode() === 'offline');
    const sheet = doc.getElementById('v26-hist-sheet');
    if (sheet && !sheet.hidden) {
      const D = global.TallyItV26History, st = D && D._state && D._state();
      if (st && st.data) decorateDetail(sheet, st.data);
    }
  }

  function sidOf(d) { return String((d && (d.sharedId || (d.record && d.record.sharedGameId) || (d.game && d.game.id))) || ''); }
  function isPosted(d) {
    if (d && d.game && typeof d.game.is_posted === 'boolean') return d.game.is_posted;
    const v = V(); try { const f = v && v._flags && v._flags.get(sidOf(d)); if (f && typeof f.is_posted === 'boolean') return f.is_posted; } catch (_) {}
    return false;
  }
  let detGen = 0;
  async function decorateDetail(root, d) {
    if (!root) return;
    const gen = ++detGen;
    $$('.v40-sec, .v40-ix', root).forEach((n) => n.remove());
    const ready = await probe(); if (!ready || !live()) return;
    const sid = sidOf(d); if (!sid || !d || !d.ok || !isPosted(d)) return;
    if (!CACHE.has(sid)) {
      const r = await rpc('list_feed_interactions', { p_game_ids: [sid] });
      if (r.unavailable) { AV = false; return; }
      if (r.ok) CACHE.set(sid, normItem((r.items || {})[sid] || null));
    }
    await loadThread(sid, false);
    if (gen !== detGen) return;
    const col = $('.v26-hist-body .v26-hist-col', root); if (!col) return;
    const wrap = doc.createElement('section');
    wrap.className = 'v26-hist-sec v40-sec';
    wrap.setAttribute('data-v40', '1');
    wrap.setAttribute('aria-label', 'Reactions and comments');
    wrap.innerHTML = '<div class="v26-hist-sec-h"><h3>Reactions and comments</h3></div>' + barHtml(sid, itemOf(sid), { expanded: true, thread: true, where: 'detail', offline: !online() });
    col.appendChild(wrap);
  }
  async function loadThread(id, force) {
    id = String(id);
    const cur = THREAD.get(id);
    if (!force && cur && cur.st === 'ready') return;
    THREAD.set(id, { comments: (cur && cur.comments) || [], st: 'loading' });
    const r = await rpc('list_game_comments', { p_game_id: id, p_limit: 50 });
    if (r.unavailable) { AV = false; stripAll(); return; }
    if (!r.ok) { THREAD.set(id, { comments: (cur && cur.comments) || [], st: online() ? 'error' : 'ready' }); return; }
    THREAD.set(id, { comments: r.comments || [], st: 'ready' });
    const item = itemOf(id); item.comment_count = (r.comments || []).length; CACHE.set(id, item);
  }

  function setErr(root, msg) {
    const p = root && $('[data-v40-err]', root); if (!p) return;
    p.hidden = !msg; p.textContent = msg || '';
  }
  async function toggle(id, reaction, host) {
    if (!live() || !isReaction(reaction) || BUSY.has(id + ':' + reaction)) return;
    if (!online()) { setErr(host, offlineCopy()); return; }
    const prev = itemOf(id);
    CACHE.set(id, optimisticToggle(prev, reaction));
    refreshVisible();
    BUSY.add(id + ':' + reaction);
    const r = await rpc('toggle_game_reaction', { p_game_id: id, p_reaction: reaction });
    BUSY.delete(id + ':' + reaction);
    if (!r.ok) {
      CACHE.set(id, prev);
      refreshVisible();
      const again = $('.v40-ix[data-game-id="' + id + '"]');
      setErr(again, r.unavailable ? '' : (online() ? errorCopy() : offlineCopy()));
      if (r.unavailable) { AV = false; stripAll(); }
      return;
    }
    const next = itemOf(id);
    next.counts = normItem({ counts: r.counts, my_reactions: r.my_reactions }).counts;
    next.my_reactions = Array.isArray(r.my_reactions) ? r.my_reactions.filter(isReaction) : next.my_reactions;
    CACHE.set(id, next);
    const snap = await rpc('list_feed_interactions', { p_game_ids: [id] });
    if (snap.ok && snap.items && snap.items[id]) CACHE.set(id, normItem(snap.items[id]));
    refreshVisible();
  }
  async function send(id, text, host) {
    const v = validateComment(text);
    if (!v.ok) { setErr(host, v.message); return; }
    if (!online()) { setErr(host, offlineCopy()); return; }
    const r = await rpc('add_game_comment', { p_game_id: id, p_body: v.body });
    if (!r.ok) { setErr(host, r.message || errorCopy()); return; }
    await loadThread(id, true);
    const item = itemOf(id); item.comment_count = (THREAD.get(id).comments || []).length; CACHE.set(id, item);
    refreshVisible();
  }
  async function removeComment(cid, gid) {
    if (!online()) return;
    const r = await rpc('delete_game_comment', { p_comment_id: cid });
    if (!r.ok) return;
    await loadThread(gid, true);
    const item = itemOf(gid); item.comment_count = (THREAD.get(gid).comments || []).length; CACHE.set(gid, item);
    refreshVisible();
  }

  function onClick(e) {
    const hit = e.target.closest && e.target.closest('[data-v40]');
    if (!hit) return;
    const actEl = e.target.closest('[data-v40-act]');
    if (!actEl) { if (hit.closest('.v30-fd-card')) e.stopPropagation(); return; }
    e.preventDefault(); e.stopPropagation();
    const act = actEl.getAttribute('data-v40-act');
    const id = actEl.getAttribute('data-game-id');
    const host = actEl.closest('.v40-ix') || actEl.closest('.v40-sec');
    if (act === 'react') toggle(id, actEl.getAttribute('data-v40-rx'), host);
    else if (act === 'comments') {
      if (OPEN.has(id)) OPEN.delete(id); else OPEN.add(id);
      if (OPEN.has(id)) loadThread(id, true).then(refreshVisible);
      else refreshVisible();
    } else if (act === 'who') {
      const line = actEl.textContent;
      setErr(host, line);
    } else if (act === 'reload') loadThread(id, true).then(refreshVisible);
    else if (act === 'delete') {
      const go = () => removeComment(actEl.getAttribute('data-v40-cid'), id);
      if (typeof global.confirm === 'function') { if (global.confirm('Delete this comment?')) go(); }
      else go();
    }
  }
  function onInput(e) {
    const ta = e.target; if (!ta || !ta.classList || !ta.classList.contains('v40-in')) return;
    ta.value = clampComment(ta.value);
    const form = ta.form || ta.closest('form'); if (!form) return;
    const btn = $('.v40-send', form), left = $('[data-v40-left]', form);
    if (btn) btn.disabled = !canSend(ta.value, false);
    if (left) left.textContent = countLeft(cpLen(ta.value));
  }
  function onSubmit(e) {
    const form = e.target; if (!form || !form.classList || !form.classList.contains('v40-compose')) return;
    e.preventDefault(); e.stopPropagation();
    const id = form.getAttribute('data-v40-form');
    const ta = $('.v40-in', form); const host = form.closest('.v40-ix') || form.closest('.v40-sec');
    const btn = $('.v40-send', form); if (btn) btn.disabled = true;
    send(id, ta && ta.value, host).then(() => { if (btn) btn.disabled = !canSend(ta && ta.value, false); });
  }
  function onKey(e) {
    const ta = e.target; if (!ta || !ta.classList || !ta.classList.contains('v40-in')) return;
    if (enterSends(e, mobile())) { e.preventDefault(); const form = ta.form || ta.closest('form'); if (form) form.requestSubmit ? form.requestSubmit() : form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true })); }
  }

  function init() {
    doc.addEventListener('click', onClick, true);
    doc.addEventListener('input', onInput);
    doc.addEventListener('submit', onSubmit, true);
    doc.addEventListener('keydown', onKey);
    const v = V(); if (v && v.onChange) v.onChange(() => { AV = null; AVuid = null; CACHE.clear(); THREAD.clear(); probe(); });
    global.addEventListener('online', () => { if (lastIds.length) loadFor(lastIds); });
    setTimeout(probe, 1600);
  }

  global.TallyItV40FeedInteractions = { probe, live, loadFor, decorateFeed, decorateDetail, refreshVisible, _cache: CACHE, pure: PURE };
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init, { once: true }); else init();
})(typeof window !== 'undefined' ? window : globalThis);
