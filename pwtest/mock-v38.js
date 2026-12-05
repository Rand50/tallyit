// v38 feedback RPC mock layered on mock-social.js. sessionStorage.__v38 = 'on' answers like backend/v38-feedback @ ea0cce5;
// off: falls through (PGRST202). Switches: __v38_fail = 'net' (network error), 'down' (PGRST202 after the probe). Admin: __admin = '1'.
;(function () {
  const mk = window.supabase.createClient;
  window.__v38calls = [];
  window.supabase.createClient = function () {
    const c = mk.apply(this, arguments); const rpc0 = c.rpc;
    const on = () => sessionStorage.getItem('__v38') === 'on';
    const ld = () => JSON.parse(sessionStorage.getItem('__v38db') || '{"rows":[]}');
    const sv = (d) => sessionStorage.setItem('__v38db', JSON.stringify(d));
    window.__v38db = ld; window.__v38seed = (rows) => { const d = ld(); d.rows = d.rows.concat(rows); sv(d); };
    const me = () => { try { const s = JSON.parse(sessionStorage.getItem('__mock_session')); return s && s.user ? s.user : null; } catch (_) { return null; } };
    const admin = () => sessionStorage.getItem('__admin') === '1';
    const item = (r) => ({ id: r.id, game_key: r.game_key, rating: r.rating, message: r.message, build: r.build, device: r.device, game_id: r.game_id, status: r.status, admin_note: r.admin_note, created_at: r.created_at, updated_at: r.updated_at, user_id: r.user_id, display_name: r.display_name, is_test_account: !!r.is_test_account });
    c.rpc = function (fn, args) {
      if (!['submit_game_feedback', 'admin_list_feedback', 'admin_update_feedback'].includes(fn) || !on()) return rpc0.apply(this, arguments);
      window.__v38calls.push({ fn, args: JSON.parse(JSON.stringify(args || {})) });
      const f = sessionStorage.getItem('__v38_fail');
      if (f === 'down') return Promise.resolve({ data: null, error: { code: 'PGRST202', message: 'Could not find the function public.' + fn } });
      if (f === 'net' && !(fn === 'submit_game_feedback' && args && args.p_game_key === '')) return Promise.resolve({ data: null, error: { code: '', message: 'TypeError: Failed to fetch' } });
      const d = ld(), u = me(), now = new Date().toISOString(); let data;
      if (fn === 'submit_game_feedback') {
        const key = String(args.p_game_key || '').trim().toLowerCase(), msg = String(args.p_message || '').trim(), r = args.p_rating;
        if (!u) data = { ok: false, error: 'not_signed_in', message: 'Sign in first.' };
        else if (!/^[a-z0-9_]{1,40}$/.test(key)) data = { ok: false, error: 'invalid_game_key', message: 'Unknown game.' };
        else if (r != null && !(r >= 1 && r <= 5)) data = { ok: false, error: 'invalid_rating', message: 'Rating is 1 to 5.' };
        else if (!Array.from(msg).length) data = { ok: false, error: 'message_required', message: 'Write a message.' };
        else if (Array.from(msg).length > 500) data = { ok: false, error: 'message_too_long', message: 'Max 500.' };
        else {
          const mine = d.rows.filter((x) => x.user_id === u.id && Date.now() - new Date(x.created_at).getTime() < 86400000).sort((a, b) => a.created_at < b.created_at ? -1 : 1);
          if (mine.length >= 10) data = { ok: false, error: 'rate_limited', message: 'Limit reached.', retry_after_seconds: Math.ceil((new Date(mine[0].created_at).getTime() + 86400000 - Date.now()) / 1000) };
          else { const row = { id: 'fb-' + (d.rows.length + 1) + '-' + Math.random().toString(16).slice(2, 8), game_key: key, rating: r == null ? null : r, message: msg, build: args.p_build ? String(args.p_build).slice(0, 80) : null, device: args.p_device || null, game_id: null, status: 'new', admin_note: null, created_at: now, updated_at: now, user_id: u.id, display_name: 'Rand', is_test_account: false };
            d.rows.push(row); sv(d); data = { ok: true, id: row.id, created_at: now, game_linked: false }; }
        }
      } else if (fn === 'admin_list_feedback') {
        if (!u || !admin()) data = { ok: false, error: 'forbidden' };
        else {
          const gk = args.p_game_key ? String(args.p_game_key).trim().toLowerCase() : null, st = args.p_status && args.p_status !== 'all' ? args.p_status : null;
          if (st && !['new', 'read', 'done'].includes(st)) data = { ok: false, error: 'invalid_status' };
          else {
            const lim = Math.min(100, Math.max(1, args.p_limit || 50));
            const all = d.rows.slice().sort((a, b) => (a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : (a.id < b.id ? 1 : -1)));
            const g = all.filter((x) => !gk || x.game_key === gk);
            let rows = g.filter((x) => !st || x.status === st);
            if (args.p_cursor) { const cc = args.p_cursor; rows = rows.filter((x) => x.created_at < cc.created_at || (x.created_at === cc.created_at && x.id < cc.id)); }
            const page = rows.slice(0, lim), more = rows.length > lim;
            const by = {}; all.forEach((x) => { const b = by[x.game_key] = by[x.game_key] || { game_key: x.game_key, total: 0, new: 0, s: 0, n: 0 }; b.total++; if (x.status === 'new') b.new++; if (x.rating) { b.s += x.rating; b.n++; } });
            data = { ok: true, items: page.map(item), next_cursor: more ? { created_at: page[page.length - 1].created_at, id: page[page.length - 1].id } : null,
              counts: { total: g.length, new: g.filter((x) => x.status === 'new').length, read: g.filter((x) => x.status === 'read').length, done: g.filter((x) => x.status === 'done').length },
              by_game: Object.values(by).sort((a, b) => b.new - a.new || b.total - a.total).map((b) => ({ game_key: b.game_key, total: b.total, new: b.new, avg_rating: b.n ? Math.round(b.s / b.n * 100) / 100 : null })) };
          }
        }
      } else {
        if (!u || !admin()) data = { ok: false, error: 'forbidden' };
        else if (!args.p_id || (args.p_status == null && args.p_admin_note == null)) data = { ok: false, error: 'invalid_input' };
        else if (args.p_status != null && !['new', 'read', 'done'].includes(args.p_status)) data = { ok: false, error: 'invalid_status' };
        else if (args.p_admin_note != null && String(args.p_admin_note).length > 1000) data = { ok: false, error: 'note_too_long' };
        else { const r = d.rows.find((x) => x.id === args.p_id); if (!r) data = { ok: false, error: 'not_found' };
          else { if (args.p_status != null) r.status = args.p_status; if (args.p_admin_note != null) r.admin_note = String(args.p_admin_note).trim() ? args.p_admin_note : null; r.updated_at = now; sv(d); data = { ok: true, item: item(r) }; } }
      }
      return Promise.resolve({ data, error: null });
    };
    return c;
  };
})();
