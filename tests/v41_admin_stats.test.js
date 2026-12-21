// v41: Admin Stats count only logged games, never unlogged start events.
// Usage: node tests/v41_admin_stats.test.js
'use strict';
const fs = require('fs');
const vm = require('vm');
const assert = require('assert');

const src = fs.readFileSync(__dirname + '/../v3/v20_backend.js', 'utf8');
const adminSrc = fs.readFileSync(__dirname + '/../v3/v25_admin_backend.js', 'utf8');

function store(init) {
  const m = new Map(Object.entries(init || {}));
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    _m: m
  };
}

function isoDaysAgo(days) {
  return new Date(Date.now() - days * 86400000).toISOString();
}

function loggedGame( partial) {
  return Object.assign({
    id: 'g-' + Math.random().toString(36).slice(2, 8),
    type: 'nertz',
    version: 'Classic',
    players: [{ name: 'Rand', score: 10 }, { name: 'Bruce', score: 8 }],
    endTime: isoDaysAgo(1),
    startTime: isoDaysAgo(1),
    winner: 'Rand',
    v22VariationKey: 'standard'
  }, partial);
}

function makeBackend({ history = [], plays = [], user = { id: 'admin', email: 'randw50@gmail.com' } } = {}) {
  const ctx = {
    localStorage: store({
      gst_cache: JSON.stringify({ userId: user && user.id, players: [], history, pendingSync: false }),
      gst_v20_play_events: JSON.stringify(plays),
      gst_v20_game_requests: JSON.stringify([])
    }),
    ScoreAuth: { getUser: async () => user },
    sb: null
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(src, ctx);
  vm.runInContext(adminSrc, ctx);
  return ctx;
}

const tests = [];
const t = (n, f) => tests.push([n, f]);

t('local fallback ignores unlogged start events and counts only logged history', async () => {
  const history = [
    loggedGame({ id: 'logged-1', type: 'nertz', endTime: isoDaysAgo(1), players: [{ name: 'Rand' }, { name: 'Bruce' }] }),
    loggedGame({ id: 'logged-2', type: 'catan', endTime: isoDaysAgo(2), v22VariationKey: 'cities_knights', players: [{ name: 'Christian' }, { name: 'A' }, { name: 'B' }, { name: 'C' }] })
  ];
  const plays = [];
  for (let i = 0; i < 40; i++) {
    plays.push({ id: 'start-' + i, game_key: 'nertz', variation_key: 'standard', player_count: 2, created_at: isoDaysAgo(i % 10) });
  }
  const ctx = makeBackend({ history, plays });
  const res = await ctx.TallyItBackend.getAdminStats();
  assert.strictEqual(res.ok, true);
  assert.strictEqual(res.isFallback, true);
  assert.strictEqual(res.stats.totals.total_plays, 2, 'only the two logged games count');
  assert.strictEqual(res.stats.totals.plays_7d, 2);
  assert.strictEqual(res.stats.totals.plays_30d, 2);
  const byGameSum = (res.stats.by_game || []).reduce((n, r) => n + Number(r.play_count || 0), 0);
  const byVarSum = (res.stats.by_variation || []).reduce((n, r) => n + Number(r.play_count || 0), 0);
  const dailySum = (res.stats.daily_plays_30d || []).reduce((n, r) => n + Number(r.play_count || 0), 0);
  assert.strictEqual(byGameSum, 2, 'by_game reconciles with total_plays');
  assert.strictEqual(byVarSum, 2, 'by_variation reconciles with total_plays');
  assert.strictEqual(dailySum, 2, 'daily_plays_30d reconciles with plays_30d');
  assert.ok(res.stats.by_game.some((r) => r.game_key === 'nertz' && r.play_count === 1));
  assert.ok(res.stats.by_game.some((r) => r.game_key === 'catan' && r.play_count === 1));
  assert.ok(res.stats.by_variation.some((r) => r.game_key === 'catan' && r.variation_key === 'cities_knights'));
});

t('local fallback with zero logged games reports zero even when starts exist', async () => {
  const plays = [
    { id: 's1', game_key: 'nertz', variation_key: 'standard', player_count: 2, created_at: isoDaysAgo(0) },
    { id: 's2', game_key: 'catan', variation_key: 'standard', player_count: 4, created_at: isoDaysAgo(1) }
  ];
  const ctx = makeBackend({ history: [], plays });
  const res = await ctx.TallyItBackend.getAdminStats();
  assert.strictEqual(res.stats.totals.total_plays, 0);
  assert.strictEqual(res.stats.totals.plays_7d, 0);
  assert.strictEqual((res.stats.by_game || []).length, 0);
});

t('7d / 30d windows use logged game timestamps, not start events', async () => {
  const history = [
    loggedGame({ id: 'recent', type: 'nertz', endTime: isoDaysAgo(2) }),
    loggedGame({ id: 'month', type: 'nertz', endTime: isoDaysAgo(20) }),
    loggedGame({ id: 'old', type: 'nertz', endTime: isoDaysAgo(40) })
  ];
  const plays = [{ id: 'start-today', game_key: 'nertz', variation_key: 'standard', player_count: 2, created_at: isoDaysAgo(0) }];
  const ctx = makeBackend({ history, plays });
  const res = await ctx.TallyItBackend.getAdminStats();
  assert.strictEqual(res.stats.totals.total_plays, 3);
  assert.strictEqual(res.stats.totals.plays_7d, 1);
  assert.strictEqual(res.stats.totals.plays_30d, 2);
});

t('local drill-down listPlays reconciles with logged-only KPI totals', async () => {
  const history = [
    loggedGame({ id: 'logged-1', type: 'nertz', endTime: isoDaysAgo(1) }),
    loggedGame({ id: 'logged-2', type: 'catan', endTime: isoDaysAgo(2), v22VariationKey: 'seafarers' })
  ];
  const plays = Array.from({ length: 12 }, (_, i) => ({ id: 's' + i, game_key: 'flip7', variation_key: 'standard', player_count: 3, created_at: isoDaysAgo(0) }));
  const ctx = makeBackend({ history, plays });
  const stats = (await ctx.TallyItBackend.getAdminStats()).stats;
  const all = await ctx.TallyItV25Admin.listPlays({ window: 'all', limit: 50 });
  const d7 = await ctx.TallyItV25Admin.listPlays({ window: '7d', limit: 50 });
  const d30 = await ctx.TallyItV25Admin.listPlays({ window: '30d', limit: 50 });
  assert.strictEqual(all.ok, true);
  assert.strictEqual(all.total, stats.totals.total_plays);
  assert.strictEqual(all.total, 2);
  assert.strictEqual(d7.total, stats.totals.plays_7d);
  assert.strictEqual(d30.total, stats.totals.plays_30d);
  assert.ok(all.rows.every((r) => r.game_key === 'nertz' || r.game_key === 'catan'));
  const top = await ctx.TallyItV25Admin.listGameBreakdown({ limit: 50 });
  assert.strictEqual(top.ok, true);
  assert.strictEqual(top.rows.reduce((n, r) => n + Number(r.play_count || 0), 0), 2);
  const vars = await ctx.TallyItV25Admin.listVariationBreakdown({ limit: 50 });
  assert.strictEqual(vars.rows.reduce((n, r) => n + Number(r.play_count || 0), 0), 2);
  const daily = await ctx.TallyItV25Admin.listDailyPlays({ days: 30, limit: 50 });
  assert.strictEqual(daily.total, 30);
  assert.strictEqual(daily.rows.reduce((n, r) => n + Number(r.play_count || 0), 0), 2);
});

t('v41 SQL migration counts public.games and does not grant anon', async () => {
  const sqlPath = __dirname + '/../supabase_v41_admin_stats_logged_only.sql';
  assert.ok(fs.existsSync(sqlPath), 'supabase_v41_admin_stats_logged_only.sql exists');
  const sql = fs.readFileSync(sqlPath, 'utf8');
  assert.ok(/create or replace function public\.get_admin_stats\(\)/i.test(sql));
  assert.ok(/from public\.games g/i.test(sql), 'stats read logged games');
  assert.ok(/created_by is not null/i.test(sql));
  assert.ok(/_v27_is_test_only_game/i.test(sql));
  assert.ok(!/grant execute on function public\.get_admin_stats\(\) to anon/i.test(sql));
  assert.ok(/grant execute on function public\.get_admin_stats\(\) to authenticated/i.test(sql));
  assert.ok(/revoke all on function public\.get_admin_stats\(\) from public, anon/i.test(sql));
  assert.ok(/58ca09d7-35c6-4ff5-a849-94e5bc1b4ad4/.test(sql), 'deletes leftover QA row');
  // Play KPIs must not be sourced from start events.
  const statsFn = sql.split(/create or replace function public\.get_admin_stats\(\)/i)[1].split(/create or replace function/i)[0];
  assert.ok(!/from public\.game_play_events/i.test(statsFn), 'get_admin_stats play counts do not read game_play_events');
  const playsFn = sql.split(/create or replace function public\.admin_list_plays\(/i)[1].split(/create or replace function/i)[0];
  assert.ok(/from public\.games/i.test(playsFn));
  assert.ok(!/from public\.game_play_events/i.test(playsFn));
});

(async () => {
  let pass = 0, fail = 0;
  for (const [name, fn] of tests) {
    try { await fn(); pass++; console.log('PASS ' + name); }
    catch (e) { fail++; console.log('FAIL ' + name + '\n   ' + (e && e.stack || e)); }
  }
  console.log(`\n${pass}/${pass + fail} passed`);
  process.exit(fail ? 1 : 0);
})();
