/* TallyIt Game Setup: seating order for adjacent castle/city pairing.
   Used only when a game sets seatingOrderPairing. Preview pairs come from
   the same createGame() path the scoring screens use. */
(function (global) {
  'use strict';

  const lc = (s) => String(s == null ? '' : s).trim().toLowerCase();
  const esc = (s) => String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

  function nameOf(p) {
    return typeof p === 'string' ? p : String((p && (p.name || p.display_name)) || '');
  }

  function usesSeating(game) {
    if (!game) return false;
    if (typeof game === 'string') return false;
    return game.seatingOrderPairing === 'castle' || game.seatingOrderPairing === 'city';
  }

  function participantKey(p) {
    if (!p) return '';
    if (typeof p === 'string') return 'guest:' + lc(p);
    if (p.isSelf) return 'self:' + lc(p.name);
    if (p.userId) return 'friend:' + String(p.userId);
    return 'guest:' + lc(p.name);
  }

  function moveItem(list, index, delta) {
    const src = Array.isArray(list) ? list.slice() : [];
    const from = Number(index);
    const step = Number(delta);
    if (!Number.isInteger(from) || !Number.isInteger(step) || from < 0 || from >= src.length) return src;
    const to = from + step;
    if (to < 0 || to >= src.length) return src;
    const item = src[from];
    src.splice(from, 1);
    src.splice(to, 0, item);
    return src;
  }

  function reconcileOrder(participants, previousOrder) {
    const live = Array.isArray(participants) ? participants : [];
    const keys = live.map(participantKey).filter(Boolean);
    const seen = new Set();
    const next = [];
    (previousOrder || []).forEach((key) => {
      const k = String(key || '');
      if (!k || seen.has(k) || keys.indexOf(k) === -1) return;
      seen.add(k);
      next.push(k);
    });
    keys.forEach((k) => {
      if (seen.has(k)) return;
      seen.add(k);
      next.push(k);
    });
    return next;
  }

  function applyOrder(participants, order) {
    const live = Array.isArray(participants) ? participants.slice() : [];
    const byKey = {};
    live.forEach((p) => { byKey[participantKey(p)] = p; });
    const out = [];
    const used = new Set();
    (order || []).forEach((key) => {
      const p = byKey[key];
      if (!p || used.has(key)) return;
      used.add(key);
      out.push(p);
    });
    live.forEach((p) => {
      const k = participantKey(p);
      if (used.has(k)) return;
      used.add(k);
      out.push(p);
    });
    return out;
  }

  function castleLogic() {
    if (global.BetweenTwoCastlesLogic) return global.BetweenTwoCastlesLogic;
    try { return require('./betweentwocastles_logic.js'); } catch (_) { return null; }
  }
  function cityLogic() {
    if (global.BetweenTwoCitiesLogic) return global.BetweenTwoCitiesLogic;
    try { return require('./betweentwocities_logic.js'); } catch (_) { return null; }
  }

  function castlePreviewItems(state, L) {
    if (!state) return [];
    if (state.twoPlayer) {
      return (state.players || []).map((p, i) => nameOf(p) + ' · Castle ' + (i * 2 + 1) + ' & Castle ' + (i * 2 + 2));
    }
    return (state.castles || []).map((_, i) => L.castleLabel(state, i) + ' · ' + L.castleBuilders(state, i));
  }

  function cityPreviewItems(state) {
    if (!state) return [];
    if ((state.players || []).length === 2) {
      return state.players.map((p) => nameOf(p) + ' · City A & City B');
    }
    return (state.cities || []).map((c) => (c.owners || []).map((i) => nameOf(state.players[i])).filter(Boolean).join(' & '));
  }

  function previewTeams(gameId, names) {
    const list = (Array.isArray(names) ? names : []).map(nameOf).filter(Boolean);
    if (gameId === 'betweentwocastles') {
      const L = castleLogic();
      if (!L) return null;
      const started = L.createGame(list);
      if (!started || !started.ok) return { title: 'Castle teams', items: [] };
      return { title: 'Castle teams', items: castlePreviewItems(started.state, L) };
    }
    if (gameId === 'betweentwocities') {
      const L = cityLogic();
      if (!L) return null;
      const started = L.createGame(list);
      if (!started || !started.ok) return { title: 'City teams', items: [] };
      return { title: 'City teams', items: cityPreviewItems(started.state) };
    }
    return null;
  }

  function renderPreviewHtml(gameId, names) {
    const preview = previewTeams(gameId, names);
    if (!preview || !preview.items.length) return '';
    return '<div class="setup-seating-preview-title">' + esc(preview.title) + '</div>' +
      '<ol class="setup-seating-preview-list">' +
      preview.items.map((item) => '<li>' + esc(item) + '</li>').join('') +
      '</ol>';
  }

  function renderSeatRowHtml(opts) {
    const o = opts || {};
    const player = o.player || {};
    const name = nameOf(player) || 'Player';
    const index = Number(o.index) || 0;
    const total = Number(o.total) || 0;
    const upOff = index <= 0;
    const downOff = index >= total - 1;
    const cls = ['player-chip', 'seat-row', player.isSelf ? 'is-self' : '', (!player.isSelf && (player.isFriend || player.userId)) ? 'is-friend' : ''].filter(Boolean).join(' ');
    return '<div class="' + cls + '" data-seat="' + index + '">' +
      '<span class="seat-num" aria-hidden="true">' + (index + 1) + '</span>' +
      '<span class="seat-identity">' + (o.identityHtml || ('<span>' + esc(name) + '</span>')) + '</span>' +
      '<span class="seat-moves">' +
        '<button type="button" class="seat-move" data-seat-move="' + index + '" data-dir="-1" aria-label="Move ' + esc(name) + ' up" onclick="moveSetupPlayer(' + index + ',-1)"' + (upOff ? ' disabled' : '') + '>↑</button>' +
        '<button type="button" class="seat-move" data-seat-move="' + index + '" data-dir="1" aria-label="Move ' + esc(name) + ' down" onclick="moveSetupPlayer(' + index + ',1)"' + (downOff ? ' disabled' : '') + '>↓</button>' +
      '</span>' +
      (o.removeHtml || '') +
      '</div>';
  }

  const api = {
    usesSeating, participantKey, moveItem, reconcileOrder, applyOrder,
    previewTeams, renderPreviewHtml, renderSeatRowHtml
  };
  global.TallyItSetupSeating = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
