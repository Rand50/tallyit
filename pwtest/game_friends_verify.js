// Capture co-player friend request UI in History player list at 3 viewports.
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');
const L = require('./lib262.js');
const chromePath = require('./chrome_path');

const ROOT = process.env.ROOT || path.join(__dirname, '..');
const PORT = +(process.env.PORT || 54446);
const ART = '/opt/cursor/artifacts';
const STORE = '/cursor/stores/bot/game_friends_verify';
const VPS = [
  { n: 'phone402', file: 'game_friends_phone402.png', w: 402, h: 874, s: 3, m: true, top: 62, bottom: 34 },
  { n: 'ipadP', file: 'game_friends_ipadP.png', w: 820, h: 1180, s: 2, m: true, top: 24, bottom: 20 },
  { n: 'desk1440', file: 'game_friends_desk1440.png', w: 1440, h: 900, s: 1, m: false, top: 0, bottom: 0 }
];

const ME = 'user-dev-1';
const GAME_ID = 'g-friends-verify-1';

function seedPayload() {
  const now = new Date().toISOString();
  return {
    profiles: [
      { id: ME, display_name: 'Rand', email: 'rand@example.com', friend_code: 'RAND-1001', created_at: now, updated_at: now },
      { id: 'user-ned', display_name: 'Ned', email: 'ned@example.com', friend_code: 'NEDX-1001', created_at: now, updated_at: now },
      { id: 'user-out', display_name: 'Otis', email: 'otis@example.com', friend_code: 'OTIS-1001', created_at: now, updated_at: now },
      { id: 'user-in', display_name: 'Ina', email: 'ina@example.com', friend_code: 'INAX-1001', created_at: now, updated_at: now },
      { id: 'user-friend', display_name: 'Fay', email: 'fay@example.com', friend_code: 'FAYX-1001', created_at: now, updated_at: now }
    ],
    friendships: [
      { id: 'fr-fay', requester_id: ME, addressee_id: 'user-friend', status: 'accepted', created_at: now, updated_at: now },
      { id: 'fr-out', requester_id: ME, addressee_id: 'user-out', status: 'pending', created_at: now, updated_at: now },
      { id: 'fr-in', requester_id: 'user-in', addressee_id: ME, status: 'pending', created_at: now, updated_at: now }
    ]
  };
}

function historyRecord() {
  return {
    id: GAME_ID,
    type: 'other',
    endTime: Date.now(),
    startTime: Date.now() - 3600000,
    winner: 'Rand',
    players: [
      { name: 'Rand', userId: ME, score: 21, isWinner: true },
      { name: 'Ned', userId: 'user-ned', score: 17 },
      { name: 'Otis', userId: 'user-out', score: 14 },
      { name: 'Ina', userId: 'user-in', score: 11 },
      { name: 'Fay', userId: 'user-friend', score: 8 },
      { name: 'Guest', score: 3 }
    ]
  };
}

async function openHist(P) {
  await P.evaluate(() => window.showView && window.showView('history'));
  await L.sleep(600);
  const opened = await P.evaluate(async (id) => {
    if (window.TallyItV26History && window.TallyItV26History.open) return window.TallyItV26History.open(id);
    const card = document.querySelector('[data-game-id="' + id + '"]');
    if (card) { card.click(); return true; }
    return false;
  }, GAME_ID);
  await L.sleep(700);
  return opened;
}

(async () => {
  fs.mkdirSync(ART, { recursive: true });
  fs.mkdirSync(STORE, { recursive: true });
  const server = L.serve(ROOT, PORT);
  const browser = await chromium.launch({ executablePath: chromePath(), args: ['--no-sandbox'] });
  let failed = 0;
  try {
    for (const vp of VPS) {
      const ctx = await browser.newContext({
        viewport: { width: vp.w, height: vp.h },
        deviceScaleFactor: vp.s,
        isMobile: vp.m,
        hasTouch: vp.m
      });
      const MOCK = fs.readFileSync(path.join(__dirname, 'mock-social.js'), 'utf8');
      await ctx.route('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2', (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: MOCK }));
      await ctx.addInitScript(({ seed, rec, me }) => {
        sessionStorage.setItem('__social_mode', 'migrated');
        sessionStorage.setItem('__sdb', JSON.stringify({
          profiles: seed.profiles, friendships: seed.friendships, groups: [], group_members: [], games: [], game_participants: []
        }));
        localStorage.setItem('gst_cache', JSON.stringify({ userId: me, players: rec.players.map((p) => p.name), history: [rec], pendingSync: false, updatedAt: new Date().toISOString() }));
      }, { seed: seedPayload(), rec: historyRecord(), me: ME });
      const P = await ctx.newPage();
      const errs = [];
      P.on('pageerror', (e) => errs.push(e.message));
      const cdp = await ctx.newCDPSession(P);
      const inset = () => cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: vp.top || 0, bottom: vp.bottom || 0, left: 0, right: 0 } });
      await inset();
      await P.goto(`http://localhost:${PORT}/game_tracker.html`, { waitUntil: 'networkidle' });
      await inset();
      await P.evaluate(() => window.__fireAuth('SIGNED_IN', { access_token: 'x', user: { id: 'user-dev-1', email: 'rand@example.com' } }));
      await L.sleep(1600);
      const opened = await openHist(P);
      await P.waitForSelector('#gf-hist-players', { timeout: 8000 }).catch(() => null);
      const snap = await P.evaluate(() => {
        const box = document.getElementById('gf-hist-players');
        const text = box ? box.innerText : '';
        const overflow = document.documentElement.scrollWidth > window.innerWidth + 1;
        const sheet = document.getElementById('v26-hist-sheet');
        return {
          hasBox: !!box,
          text,
          overflow,
          sheetHidden: !sheet || sheet.hidden,
          add: !!(box && /Add Friend/.test(text)),
          requested: !!(box && /Requested/.test(text)),
          accept: !!(box && /Accept/.test(text)),
          friends: !!(box && /Friends/.test(text)),
          guestBtn: !!(box && [...box.querySelectorAll('.gf-row')].some((r) => /Guest/.test(r.innerText) && r.querySelector('button, .gf-pill')))
        };
      });
      const dest = path.join(ART, vp.file);
      const box = await P.$('#gf-hist-players');
      if (box) await box.scrollIntoViewIfNeeded();
      await L.sleep(200);
      await P.screenshot({ path: dest, fullPage: false });
      fs.copyFileSync(dest, path.join(STORE, vp.file));
      const ok = opened && snap.hasBox && snap.add && snap.requested && snap.accept && snap.friends && !snap.guestBtn && !snap.overflow && !snap.sheetHidden;
      console.log((ok ? 'PASS' : 'FAIL'), vp.n, JSON.stringify({ opened, ...snap, errs, dest }));
      if (!ok) failed++;

      if (vp.n === 'phone402') {
        const clicked = await P.evaluate(() => {
          const b = document.querySelector('#gf-hist-players [data-gf-act="add"]');
          if (!b) return false;
          b.click();
          return true;
        });
        await L.sleep(900);
        const after = await P.evaluate(() => {
          const box = document.getElementById('gf-hist-players');
          const toast = document.getElementById('gf-toast');
          return { clickedText: box ? box.innerText : '', toast: toast && !toast.hidden ? toast.textContent : '' };
        });
        const sent = clicked && /Requested/.test(after.clickedText) && /Friend request sent to Ned/.test(after.toast);
        console.log((sent ? 'PASS' : 'FAIL'), 'send-request', JSON.stringify(after));
        if (!sent) failed++;
      }
      await ctx.close();
    }
  } finally {
    await browser.close();
    server.close();
  }
  if (failed) { console.log(failed + ' FAILED'); process.exit(1); }
  console.log('ALL PASSED');
})().catch((e) => { console.error(e); process.exit(1); });
