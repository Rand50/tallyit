// v24: Qwirkle (Bright Playful Tile Grid: quick points, Qwirkle +6, Went Out +6, bag counter, official MindWare cover art) + link players after a game (creator links a guest to a friend or shares a one-time claim link; signed-in players claim past games); v23: custom Hearts (Ivory & Crimson Ledger) and Oh Hell (Ivory & Emerald Ledger) scoring screens, matching Setup themes, History cloud/local delete fix; v22: game & player search, requested-game built notifications, guest email on Request a Game, Customize Rules (House Rules) + community variations, admin moderation; v21: guided game selection -> setup stepper + sticky Start Scoring, multiple open games (In Progress), universal End / Leave sheet (Save & Finish, Keep Open, End Without Recording) on every game; v20.1: clean header (TallyIt brand, 7px sync dot, Full Screen + Menu only, auto-hide Full Screen in standalone); v20: Request a Game form, game variations & popularity tallies, private admin stats, full screen mode; Score Tracker service worker
// v19: TallyIt branding + tallyit.fun custom domain (CNAME, root index redirect preserving ?query/#hash, PNG favicon/apple-touch/PWA icons, dynamic OAuth redirect); v18: 7 Wonders Illuminated Papyrus Ledger (3–7 players, category-by-category ledger, automatic optimal Science with Wilds, coins→VP + official coin tiebreaker, optional Leaders/Cities/Armada, official Repos Production cover art); v17: Friends sync/visibility fixes (incoming requests, sent requests with Cancel, live refresh, error states) + Friend QR codes (offline SVG QR, scan/paste, ?addFriend= deep links); v16: Rummikub Classic Blue & Ivory Rack (2–6 players, Points Up (Lowest Wins) / Classic +/− modes, Joker ±30, built-in tile calculator, official Pressman cover art); v15: reusable 3D Dice Roller + Roll Tracker (Catan + any dice game: CSS 3D dice, physical-dice quick log, live distribution vs expected, diceStats saved to history); v14: Home & shell redesign (obsidian/alabaster/brass, inline SVG nav icons, no emoji), always land on Home with Resume banner, no false Offline banner on non-network Supabase errors; v13: Flip 7 tile uses official full-bleed The Op Games front cover art; v12: Nertz streamlined to signed round add/subtract (−/+ toggle, quick steppers) + Got Nertz! caller highlight; illustrated Flip 7 tile; v11: Nertz Midnight Parlor & Gold Foil (Solo + unlimited Partners/Teams, body.theme-nertz) + illustrated playing-card tiles for Hearts, Oh Hell, Nertz; v10: Carcassonne aged-parchment texture + tap-to-pick meeple color popover, Finish below + Player/Reset; v9: Friends & Groups social layer (you as default player, friends, group presets + leaderboards, shared history); v8: Carcassonne sunlit meadow final-score tally (body.theme-carcassonne); v7: Flip 7 coastal card theme (body.theme-flip7); v6: no tap-zoom + box art for every game; v5: neutral shell + Catan screen matched to the approved rendering (real cropped art in assets/catan). Network-first for HTML so new builds show up immediately; cache is only an offline fallback. v31: automatic updates (update check on open and on every resume, no-cache HTML shell with a 3.5s cache fallback, install verifies the fresh shell before taking over, versioned cache, worker reports its build to the page).
const CACHE_NAME = 'v127-security-2027-01-01';
const ASSETS = [
  './game_tracker.html',
  './manifest.json',
  './vendor/supabase-js-2.121.0.min.js',
  './privacy.html',
  './terms.html',
  './assets/icons/favicon-32.png',
  './assets/icons/apple-touch-icon.png',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/catan/wood-bg.svg',
  './assets/carcassonne/meadow-bg.svg',
  './assets/catan/shield-red.svg',
  './assets/catan/shield-green.svg',
  './assets/catan/shield-blue.svg',
  './assets/catan/shield-purple.svg',
  './assets/catan/icon-settlements.svg',
  './assets/catan/icon-cities.svg',
  './assets/catan/icon-road.svg',
  './assets/catan/icon-army.svg',
  './assets/catan/icon-vpcard.svg',
  './assets/games/flip7.svg',
  './assets/games/catan.svg',
  './assets/games/carcassonne.svg',
  './assets/games/hearts.svg',
  './assets/games/ohhell.svg',
  './assets/games/nertz.svg',
  './assets/games/rummikub.svg',
  './assets/games/7wonders.svg',
  './assets/7wonders/7wonders-banner-panorama.jpg',
  './assets/7wonders/7wonders-papyrus-texture.jpg',
  './assets/games/qwirkle.svg',
  './assets/games/spoons.svg',
  './assets/spoons/spoons_backdrop.webp',
  './assets/spoons/spoons_silver_spoon.webp',
  './assets/spoons/spoons_cards_5s.webp',
  './assets/games/aeonsend.svg',
  './assets/games/backgammon.svg',
  './assets/backgammon/board.jpg',
  './assets/games/tickettoride.svg',
  './assets/games/terraformingmars.svg',
  './assets/terraformingmars/tm_backdrop.webp',
  './assets/terraformingmars/tm_tr_globe.webp',
  './assets/terraformingmars/tm_greenery_hex.webp',
  './assets/terraformingmars/tm_city_hex.webp',
  './assets/terraformingmars/tm_vp_hex.webp',
  './assets/terraformingmars/tm_mc_hex.webp',
  './assets/terraformingmars/tm_box_tile.webp',
  './assets/euchre/euchre_tile.webp',
  './assets/euchre/euchre-parlor-baize-bg.jpg',
  './assets/euchre/euchre-bowers-header.jpg',
  './assets/euchre/euchre-linen-card-texture.jpg',
  './assets/games/wingspan.svg',
  './assets/wingspan/wingspan_tile.webp',
  './assets/wingspan/wingspan-bluebird.png',
  './assets/wingspan/wingspan-habitat-forest.jpg',
  './assets/wingspan/wingspan-habitat-grassland.jpg',
  './assets/wingspan/wingspan-habitat-wetland.jpg',
  './assets/wingspan/wingspan-box-flat.jpg',
  './assets/harmonies/harmonies-box-flat.jpg',
  './assets/harmonies/harmonies-box-flat.webp',
  './assets/harmonies/harmonies-band-forest-peaks.jpg',
  './assets/harmonies/harmonies-band-forest-peaks.webp',
  './assets/harmonies/harmonies-band-fields-village.jpg',
  './assets/harmonies/harmonies-band-fields-village.webp',
  './assets/harmonies/harmonies-band-river-wildlife.jpg',
  './assets/harmonies/harmonies-band-river-wildlife.webp',
  './assets/games/cascadia.svg',
  './assets/cascadia/cascadia-box-art.jpg',
  './assets/cascadia/cascadia-panorama.jpg',
  './assets/cascadia/cascadia-panorama.webp',
  './assets/cascadia/cascadia-botanical-left.png',
  './assets/cascadia/cascadia-botanical-right.png',
  './assets/cascadia/cascadia-icon-bear.png',
  './assets/cascadia/cascadia-icon-elk.png',
  './assets/cascadia/cascadia-icon-salmon.png',
  './assets/cascadia/cascadia-icon-hawk.png',
  './assets/cascadia/cascadia-icon-fox.png',
  './assets/cascadia/cascadia-icon-mountains.png',
  './assets/cascadia/cascadia-icon-forests.png',
  './assets/cascadia/cascadia-icon-prairies.png',
  './assets/cascadia/cascadia-icon-wetlands.png',
  './assets/cascadia/cascadia-icon-rivers.png',
  './assets/cascadia/cascadia-icon-pinecone.png',
  './assets/games/azul.svg',
  './assets/azul/azul-box-art.jpg',
  './assets/azul/azul-panorama.jpg',
  './assets/azul/azul-panorama.webp',
  './assets/azul/azul-icon-round.png',
  './assets/azul/azul-icon-tile.png',
  './assets/azul/azul-icon-floor.png',
  './assets/azul/azul-icon-rows.png',
  './assets/azul/azul-icon-columns.png',
  './assets/azul/azul-icon-colors.png',
  './assets/games/yahtzee.webp',
  './assets/games/yahtzee.jpg',
  './assets/games/yahtzee-header.webp',
  './assets/yahtzee/yahtzee-box-art.jpg',
  './assets/yahtzee/yahtzee-header.jpg',
  './assets/yahtzee/yahtzee-header.webp',
  './assets/games/liars-dice.jpg',
  './assets/games/liars-dice.webp',
  './assets/games/liars-dice-header.webp',
  './assets/liars-dice/liars-dice-header.jpg',
  './assets/liars-dice/liars-dice-header.webp',
  './assets/games/betweentwocities.jpg',
  './assets/games/betweentwocities.webp',
  './assets/betweentwocities/b2c-box-art.jpg',
  './assets/betweentwocities/b2c-header-a.jpg',
  './assets/betweentwocities/b2c-header-a.webp',
  './assets/games/betweentwocastles.jpg',
  './assets/games/betweentwocastles.webp',
  './assets/betweentwocastles/b2castles-box-art.jpg',
  './assets/betweentwocastles/b2castles-header-a.jpg',
  './assets/betweentwocastles/b2castles-header-a.webp',
  './assets/games/wyrmspan.jpg',
  './assets/games/wyrmspan.webp',
  './assets/wyrmspan/wyrmspan-box-art.jpg',
  './assets/wyrmspan/wyrmspan-header-a.jpg',
  './assets/wyrmspan/wyrmspan-header-a.webp',
  './assets/wyrmspan/wyrmspan-header.webp',
  './assets/games/viticulture.jpg',
  './assets/games/viticulture.webp',
  './assets/viticulture/viticulture-box-art.jpg',
  './assets/viticulture/viticulture-header-a.jpg',
  './assets/viticulture/viticulture-header-a.webp',
  './assets/games/libertalia.jpg',
  './assets/games/libertalia.webp',
  './assets/games/skyjo.svg',
  './assets/games/skyjo.jpg',
  './assets/skyjo/skyjo-box-art.jpg',
  './assets/skyjo/skyjo-sky-header.svg',
  './assets/skyjo/skyjo-sky-header-phone.svg',
  './assets/skyjo/skyjo-live-sky.svg',
  './assets/skyjo/skyjo-balloons.svg',
  './assets/skyjo/skyjo-setup-thumb.svg',
  './assets/libertalia/libertalia-box-art.jpg',
  './assets/libertalia/libertalia-header-a.jpg',
  './assets/libertalia/libertalia-header-a.webp',
  './assets/libertalia/libertalia-parchment.jpg',
  './assets/tickettoride/poster.jpg',
  './assets/tickettoride/loco.jpg',
  './assets/tickettoride/seal.jpg',
  './assets/tickettoride/tabletop.jpg',
  './assets/tickettoride/seal_walnut.jpg',
  './assets/aeonsend/bg_gravehold.svg',
  './assets/aeonsend/mage_adelheim.svg',
  './assets/aeonsend/mage_brama.svg',
  './assets/aeonsend/mage_jian.svg',
  './assets/aeonsend/mage_kadir.svg',
  './assets/aeonsend/mage_lash.svg',
  './assets/aeonsend/mage_mist.svg',
  './assets/aeonsend/mage_phaedraxa.svg',
  './assets/aeonsend/mage_xaxos.svg',
  './assets/aeonsend/nem_carapace.svg',
  './assets/aeonsend/nem_gluttons.svg',
  './assets/aeonsend/nem_maggoth.svg',
  './assets/aeonsend/nem_mask.svg',
  './assets/aeonsend/nem_rageborne.svg',
  './assets/aeonsend/nem_umbra.svg',
  './assets/games/custom.svg'
];

// Files the app cannot start without. If either cannot be fetched fresh, the install fails and the old worker keeps running (retry on the next check).
const REQUIRED = ['./game_tracker.html', './manifest.json'];
const HTML_TIMEOUT_MS = 3500;

// GitHub Pages sends max-age=600, so every fetch here revalidates with the server instead of trusting the browser's 10 minute copy.
const fresh = url => new Request(url, { cache: 'reload' });

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await Promise.all(ASSETS.map(async url => {
      try {
        const res = await fetch(fresh(url));
        if (!res || !res.ok) throw new Error('bad ' + url);
        if (url === './game_tracker.html') {
          // A half-finished Pages deploy can serve a new sw.js with the old page. Do not take over until the page says it is this build.
          const text = await res.clone().text();
          if (!text.includes(CACHE_NAME)) throw new Error('stale shell');
        }
        await cache.put(new URL(url, self.location.href).pathname, res);
      } catch (err) {
        if (REQUIRED.includes(url)) throw err;
      }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.map(k => (k !== CACHE_NAME ? caches.delete(k) : null))))
      .then(() => self.clients.claim())
  );
});

// The page asks which build is running so it can tell it is out of date (see v3/auto_update.js).
self.addEventListener('message', event => {
  const d = event.data || {};
  if (d.type === 'GET_BUILD' && event.ports && event.ports[0]) event.ports[0].postMessage({ build: CACHE_NAME });
  else if (d.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Never intercept cross-origin traffic (Supabase auth/API, CDNs, fonts).
  if (url.origin !== self.location.origin) return;

  const isHTML = req.mode === 'navigate' ||
    (req.headers.get('accept') || '').includes('text/html') ||
    url.pathname.endsWith('.html') || url.pathname.endsWith('/');

  if (isHTML) {
    // Network-first: revalidate with the server (never the 10 minute browser copy). If the network is slow (>3.5s) or down,
    // answer from the cache now and let the fetch finish in the background to refresh the cache.
    const net = fetch(url.href, { cache: 'no-cache', credentials: 'same-origin', redirect: req.mode === 'navigate' ? 'manual' : 'follow' }).then(res => {
      if (res && res.ok) {
        const copy = res.clone();
        caches.open(CACHE_NAME).then(c => c.put(url.pathname, copy)).catch(() => {});
      }
      return res;
    });
    const fallback = () => caches.open(CACHE_NAME)
      .then(c => c.match(url.pathname).then(r => r || c.match('/game_tracker.html')))
      .then(r => r || net);
    const timed = new Promise(resolve => setTimeout(() => resolve(null), HTML_TIMEOUT_MS));
    event.waitUntil(net.catch(() => null));
    event.respondWith(
      Promise.race([net.catch(() => null), timed]).then(res => (res && res.status < 500 ? res : fallback()))
    );
    return;
  }

  // Static assets: this build's own cache first, then the network (revalidated); what loads is kept for offline starts.
  event.respondWith(
    caches.open(CACHE_NAME).then(c => c.match(url.pathname).then(cached => cached || fetch(req, { cache: 'no-cache' }).then(res => {
      if (res && res.ok && res.type !== 'opaque' && res.type !== 'error') c.put(url.pathname, res.clone()).catch(() => {});
      return res;
    })))
  );
});
