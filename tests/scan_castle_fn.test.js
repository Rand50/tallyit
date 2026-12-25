// Tests for supabase/functions/scan-castle/core.mjs (pure core of the Edge Function).
const assert = require('assert');
const path = require('path');
const { pathToFileURL } = require('url');
const fs = require('fs');

const KEYS = [
  'food', 'living', 'utility', 'outdoor', 'activity', 'corridor', 'downstairs',
  'sleeping', 'ballrooms', 'towers', 'fountains', 'grandFoyers', 'bonusCards',
  'royalAttendants', 'throneRoom'
];

(async () => {
  const core = await import(pathToFileURL(path.join(__dirname, '../supabase/functions/scan-castle/core.mjs')).href);
  const { createHandler, sanitizeScan, corsHeaders, isAllowedOrigin, DAILY_LIMIT } = core;
  const tests = [];
  const t = (n, f) => tests.push([n, f]);

  function make(over = {}) {
    const calls = [];
    const user = over.user === undefined ? { id: 'u1' } : over.user;
    const deps = {
      now: over.now || (() => Date.parse('2026-12-23T18:00:00Z')),
      getUser: async (tok) => { calls.push(['getUser', tok]); return over.getUser ? over.getUser(tok) : { user, error: null }; },
      geminiKey: over.geminiKey === undefined ? 'test-key' : over.geminiKey,
      scanImage: async (payload) => {
        calls.push(['scanImage', payload]);
        return over.scanImage ? over.scanImage(payload) : {
          ok: true,
          data: {
            confidence: 'high',
            tiles: [
              { row: 0, col: 0, category: 'throneRoom', name: 'Throne Room', wants: ['food', 'living'], spots: [{ row: 0, col: -1 }, { row: 0, col: 2 }], hanging: 'painting' },
              { row: 0, col: 1, category: 'throneRoom', name: 'Throne Room', wants: ['food', 'living'], spots: [{ row: 0, col: -1 }, { row: 0, col: 2 }], hanging: 'painting' },
              { row: 0, col: -1, category: 'food', name: 'Wine Room', wants: 'sleeping', axis: 'vertical', pointsEach: 2 },
              { row: 1, col: -1, category: 'sleeping', name: 'Solar' },
              { row: 0, col: 2, category: 'living', name: 'Map Room', wants: 'sleeping', pointsEach: 1 }
            ],
            warnings: ['Check the fountain']
          }
        };
      },
      misconfigured: !!over.misconfigured,
      rateStore: over.rateStore || new Map()
    };
    return { handle: createHandler(deps), calls, deps };
  }
  const post = (body, token = 'user-jwt') =>
    ({ method: 'POST', headers: token ? { authorization: 'Bearer ' + token, origin: 'https://tallyit.fun' } : { origin: 'https://tallyit.fun' }, body: typeof body === 'string' ? body : JSON.stringify(body) });

  t('sanitizeScan clamps categories, strips unknown keys, and keeps warnings', () => {
    const scan = sanitizeScan({
      confidence: 'medium',
      categories: { food: 4.2, living: -1, utility: '6', outdoor: 200, alcove: 9 },
      rooms: [{ name: 'Map Room', category: 'living', points: 3, note: 'surrounded by sleeping rooms' }],
      warnings: ['blurry outdoor tile']
    });
    assert.deepStrictEqual(Object.keys(scan.categories), KEYS);
    assert.strictEqual(scan.categories.food, 0);
    assert.strictEqual(scan.categories.living, 3);
    assert.strictEqual(scan.categories.utility, 0);
    assert.strictEqual(scan.categories.outdoor, 0);
    assert.ok(!('alcove' in scan.categories));
    assert.strictEqual(scan.confidence, 'medium');
    assert.strictEqual(scan.rooms[0].name, 'Map Room');
    assert.deepStrictEqual(scan.warnings, ['blurry outdoor tile']);
  });

  t('sanitizeScan drops phantom category totals when rooms are present and keeps bonusCards', () => {
    const scan = sanitizeScan({
      confidence: 'high',
      categories: { food: 7, living: 8, grandFoyers: 8, bonusCards: 4, throneRoom: 4 },
      rooms: [
        { name: 'Wine Room', category: 'food', points: 4, note: 'sleeping rooms above and below' },
        { name: 'Kitchen', category: 'food', points: 3, note: 'utility rooms left and right' }
      ],
      warnings: []
    });
    assert.strictEqual(scan.rooms.length, 2);
    assert.strictEqual(scan.categories.food, 7);
    assert.strictEqual(scan.categories.living, 0);
    assert.strictEqual(scan.categories.grandFoyers, 0);
    assert.strictEqual(scan.categories.throneRoom, 0);
    assert.strictEqual(scan.categories.bonusCards, 4);
    assert.strictEqual(scan.total, 11);
  });

  t('sanitizeScan forces low confidence when total and rooms are both empty', () => {
    const scan = sanitizeScan({
      confidence: 'medium',
      categories: { food: 0, living: 0 },
      rooms: [],
      warnings: ['blurry photo']
    });
    assert.strictEqual(scan.total, 0);
    assert.strictEqual(scan.rooms.length, 0);
    assert.strictEqual(scan.confidence, 'low');
  });

  t('OPTIONS preflight 204, GET 405', async () => {
    const h = make();
    assert.strictEqual((await h.handle({ method: 'OPTIONS', headers: { origin: 'https://tallyit.fun' } })).status, 204);
    assert.strictEqual((await h.handle({ method: 'GET', headers: {} })).status, 405);
    assert.strictEqual(h.calls.length, 0);
  });

  t('no bearer token -> 401, Gemini is not called', async () => {
    const h = make();
    const r = await h.handle(post({ image: 'abc', castleName: 'Castle 1' }, null));
    assert.strictEqual(r.status, 401);
    assert.strictEqual(r.body.error, 'not_signed_in');
    assert.strictEqual(h.calls.length, 0);
  });

  t('invalid JWT -> 401', async () => {
    const h = make({ getUser: () => ({ user: null, error: { message: 'invalid JWT' } }) });
    const r = await h.handle(post({ image: 'abc', castleName: 'Castle 1' }));
    assert.strictEqual(r.status, 401);
    assert.deepStrictEqual(h.calls.map((c) => c[0]), ['getUser']);
  });

  t('missing GEMINI_API_KEY -> 503', async () => {
    const h = make({ geminiKey: '' });
    const r = await h.handle(post({ image: 'abc', castleName: 'Castle 1' }));
    assert.strictEqual(r.status, 503);
    assert.strictEqual(r.body.error, 'unavailable');
  });

  t('happy path scores the vision grid deterministically and ignores LLM arithmetic', async () => {
    const h = make();
    const r = await h.handle(post({ image: 'data:image/jpeg;base64,abc123', mimeType: 'image/jpeg', castleName: 'Castle 1' }));
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.body.ok, true);
    assert.strictEqual(r.body.categories.food, 2);
    assert.strictEqual(r.body.categories.throneRoom, 4);
    assert.strictEqual(r.body.categories.sleeping, 1);
    assert.ok(!('alcove' in r.body.categories));
    assert.ok(r.body.rooms.some((room) => room.name === 'Wine Room' && room.points === 2));
    assert.ok(r.body.grid && Array.isArray(r.body.grid.tiles));
    assert.strictEqual(h.calls[1][0], 'scanImage');
    assert.strictEqual(h.calls[1][1].castleName, 'Castle 1');
    assert.strictEqual(r.headers['Access-Control-Allow-Origin'], 'https://tallyit.fun');
  });

  t('sanitizeScan still accepts a legacy category payload', () => {
    const scan = sanitizeScan({
      confidence: 'high',
      categories: { food: 7, living: 8, throneRoom: 4 },
      rooms: [{ name: 'Wine Room', category: 'food', points: 4, note: 'sleeping rooms above and below' }],
      warnings: []
    });
    assert.strictEqual(scan.categories.food, 4);
    assert.strictEqual(scan.rooms[0].name, 'Wine Room');
  });

  t('16th scan in a UTC day -> 429, Gemini is not called again', async () => {
    const store = new Map();
    const h = make({ rateStore: store });
    for (let i = 0; i < DAILY_LIMIT; i++) {
      const r = await h.handle(post({ image: 'abc', castleName: 'Castle 1' }));
      assert.strictEqual(r.status, 200, 'scan ' + (i + 1));
    }
    const blocked = await h.handle(post({ image: 'abc', castleName: 'Castle 1' }));
    assert.strictEqual(blocked.status, 429);
    assert.strictEqual(blocked.body.error, 'rate_limited');
    assert.strictEqual(h.calls.filter((c) => c[0] === 'scanImage').length, DAILY_LIMIT);
  });

  t('localhost origin is allowed; unknown origin falls back to tallyit.fun', () => {
    assert.ok(isAllowedOrigin('http://localhost:54575'));
    assert.ok(isAllowedOrigin('https://tallyit.fun'));
    assert.strictEqual(corsHeaders('http://localhost:3000')['Access-Control-Allow-Origin'], 'http://localhost:3000');
    assert.strictEqual(corsHeaders('https://evil.example')['Access-Control-Allow-Origin'], 'https://tallyit.fun');
  });

  t('index.ts reads GEMINI_API_KEY from env and verifies the Bearer token itself', () => {
    const src = fs.readFileSync(path.join(__dirname, '../supabase/functions/scan-castle/index.ts'), 'utf8');
    assert.ok(/Deno\.env\.get\('GEMINI_API_KEY'\)/.test(src));
    assert.ok(/Deno\.env\.get\('SUPABASE_URL'\)/.test(src));
    assert.ok(/Deno\.env\.get\('SUPABASE_ANON_KEY'\)/.test(src));
    assert.ok(/auth\.getUser\(token\)/.test(src));
    assert.ok(/gemini-3\.5-flash-lite/.test(src));
    assert.ok(/gemini-3\.1-flash-lite/.test(src));
    assert.ok(/generativelanguage\.googleapis\.com\/v1beta\/models\/gemini-3\.5-flash-lite:generateContent/.test(src));
    assert.ok(/status === 429/.test(src) && /status === 503/.test(src));
    assert.ok(/Scan Castle is busy/.test(src));
    assert.ok(/responseMimeType/.test(src));
    assert.ok(/Do NOT calculate points/.test(src));
    assert.ok(/"tiles"/.test(src));
    assert.ok(!/categories values are the POINT totals/.test(src));
    assert.ok(!/gemini-2\.5-flash/.test(src));
    assert.ok(!/eyJ[A-Za-z0-9_-]{10,}/.test(src), 'no hard-coded JWT-looking keys');
    const cfg = fs.readFileSync(path.join(__dirname, '../supabase/config.toml'), 'utf8');
    assert.ok(/\[functions\.scan-castle\]/.test(cfg) && /verify_jwt\s*=\s*true/.test(cfg));
  });

  let pass = 0, fail = 0;
  for (const [name, fn] of tests) {
    try { await fn(); pass++; console.log('PASS', name); }
    catch (e) { fail++; console.log('FAIL', name, '-', e.message); }
  }
  console.log(`scan-castle core: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
