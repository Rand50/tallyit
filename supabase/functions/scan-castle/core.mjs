// TallyIt scan-castle Edge Function: pure core (no Deno, no network).
// Node-testable: tests/scan_castle_fn.test.js imports this file.
//
// POST  Authorization: Bearer <user access token>
//   body { image, mimeType?, castleName? }
//   200 {ok:true, confidence, categories, rooms, warnings, total, counts, grid}
//   400 {ok:false, error:'bad_request'}
//   401 {ok:false, error:'not_signed_in'}
//   405 {ok:false, error:'method_not_allowed'}
//   429 {ok:false, error:'rate_limited'}
//   500 {ok:false, error:'misconfigured'}
//   502 {ok:false, error:'scan_failed'}
//   503 {ok:false, error:'unavailable'}

import { scoreCastle, sanitizeGrid } from './scorer.mjs';

export const DAILY_LIMIT = 15;
export const MAX_ROW = 99;
export const ALL_KEYS = [
  'food', 'living', 'utility', 'outdoor', 'activity', 'corridor', 'downstairs',
  'sleeping', 'ballrooms', 'towers', 'fountains', 'grandFoyers', 'bonusCards',
  'royalAttendants', 'throneRoom'
];
const KEY_SET = new Set(ALL_KEYS);
const LABELS = {
  food: 'Food', living: 'Living', utility: 'Utility', outdoor: 'Outdoor',
  activity: 'Activity', corridor: 'Corridor', downstairs: 'Downstairs',
  sleeping: 'Sleeping', ballrooms: 'Ballrooms', towers: 'Towers',
  fountains: 'Fountains', grandFoyers: 'Grand Foyers', bonusCards: 'Bonus Cards',
  royalAttendants: 'Royal Attendants', throneRoom: 'Throne Room'
};

export const ALLOWED_ORIGINS = ['https://tallyit.fun'];

export function isAllowedOrigin(origin) {
  const o = String(origin || '');
  if (ALLOWED_ORIGINS.includes(o)) return true;
  return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o);
}

export function corsHeaders(origin) {
  return {
    'Access-Control-Allow-Origin': isAllowedOrigin(origin) ? origin : 'https://tallyit.fun',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  };
}

function requestOrigin(req) {
  const h = (req && req.headers) || {};
  return h.origin || h.Origin || '';
}

export function bearerToken(headerValue) {
  const m = /^Bearer\s+(.+)$/i.exec(String(headerValue || '').trim());
  return m ? m[1].trim() : null;
}

function scanInt(v) {
  const n = Math.trunc(Number(v));
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(MAX_ROW, n));
}

export function sanitizeScan(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const conf = String(src.confidence || '').toLowerCase();
  const confidence = conf === 'high' || conf === 'medium' || conf === 'low' ? conf : 'low';
  const warnings = [];
  (Array.isArray(src.warnings) ? src.warnings : []).forEach((w) => {
    if (typeof w !== 'string') return;
    const text = w.trim();
    if (text) warnings.push(text);
  });
  const hasGrid = Array.isArray(src.tiles) || (src.grid && (Array.isArray(src.grid) || Array.isArray(src.grid.tiles)));
  if (hasGrid) {
    const scored = scoreCastle({
      tiles: Array.isArray(src.tiles) ? src.tiles : (src.grid && src.grid.tiles) || src.grid,
      attendants: src.attendants || (src.grid && src.grid.attendants),
      bonusCard: src.bonusCard || (src.grid && src.grid.bonusCard),
      adjacentCastles: src.adjacentCastles || (src.grid && src.grid.adjacentCastles),
      includeSecrets: src.includeSecrets,
      confidence: confidence
    });
    scored.warnings.forEach((w) => { if (warnings.indexOf(w) < 0) warnings.push(w); });
    const guarded = scored.total === 0 && scored.rooms.length === 0 ? 'low' : (scored.confidence || confidence);
    return {
      confidence: guarded,
      categories: scored.categories,
      rooms: scored.rooms,
      warnings: warnings,
      total: scored.total,
      counts: scored.counts,
      grid: scored.grid
    };
  }
  const catsIn = src.categories && typeof src.categories === 'object' ? src.categories : {};
  const categories = {};
  ALL_KEYS.forEach((k) => { categories[k] = scanInt(catsIn[k]); });
  const rooms = [];
  (Array.isArray(src.rooms) ? src.rooms : []).forEach((room) => {
    if (!room || typeof room !== 'object') return;
    const category = KEY_SET.has(room.category) ? room.category : null;
    if (!category) return;
    rooms.push({
      name: String(room.name || '').trim() || (LABELS[category] + ' room'),
      category,
      points: scanInt(room.points),
      note: String(room.note == null ? '' : room.note).trim()
    });
  });
  if (rooms.length > 0) {
    const roomSums = {};
    ALL_KEYS.forEach((k) => { roomSums[k] = 0; });
    rooms.forEach((room) => { roomSums[room.category] += room.points; });
    ALL_KEYS.forEach((k) => {
      const roomCount = rooms.filter((room) => room.category === k).length;
      if (k === 'bonusCards' && categories.bonusCards > 0 && roomCount === 0) return;
      if (roomCount > 0 || categories[k] > 0) categories[k] = scanInt(roomSums[k]);
    });
  }
  const total = ALL_KEYS.reduce((s, k) => s + categories[k], 0);
  const guarded = total === 0 && rooms.length === 0 ? 'low' : confidence;
  return { confidence: guarded, categories, rooms, warnings, total, counts: null, grid: sanitizeGrid(src) };
}

export function parseGeminiJson(text) {
  const raw = String(text || '').trim();
  if (!raw) return null;
  const stripped = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try {
    const obj = JSON.parse(stripped);
    return obj && typeof obj === 'object' ? obj : null;
  } catch (_) {
    const start = stripped.indexOf('{');
    const end = stripped.lastIndexOf('}');
    if (start < 0 || end <= start) return null;
    try {
      const obj = JSON.parse(stripped.slice(start, end + 1));
      return obj && typeof obj === 'object' ? obj : null;
    } catch (__) {
      return null;
    }
  }
}

export function utcDay(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

export function takeRateSlot(store, userId, nowMs, limit = DAILY_LIMIT) {
  const map = store || new Map();
  const key = String(userId || '') + ':' + utcDay(nowMs);
  const used = Number(map.get(key) || 0);
  if (used >= limit) return { ok: false, used, remaining: 0 };
  map.set(key, used + 1);
  return { ok: true, used: used + 1, remaining: Math.max(0, limit - used - 1) };
}

function reply(status, body, origin) {
  return { status, body, headers: { ...corsHeaders(origin), 'Content-Type': 'application/json' } };
}

function readBody(req) {
  if (!req) return null;
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body !== 'string' || !req.body.trim()) return null;
  try { return JSON.parse(req.body); } catch (_) { return null; }
}

function imagePayload(body) {
  const image = body && typeof body.image === 'string' ? body.image.trim() : '';
  if (!image) return null;
  const m = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/.exec(image);
  const mimeType = m ? m[1] : (typeof body.mimeType === 'string' && body.mimeType.indexOf('image/') === 0 ? body.mimeType : 'image/jpeg');
  const data = m ? m[2] : image.replace(/\s+/g, '');
  if (!data || data.length > 2_000_000) return null;
  return { mimeType, data };
}

/**
 * deps:
 *   getUser(token) -> {user, error}
 *   scanImage({mimeType, data, castleName, apiKey}) -> {ok, data?, error?}
 *   geminiKey
 *   now()
 *   rateStore Map
 *   misconfigured
 */
export function createHandler(deps) {
  const now = deps.now || (() => Date.now());
  const store = deps.rateStore || new Map();
  return async function handle(req) {
    const origin = requestOrigin(req);
    try {
      const method = String((req && req.method) || '').toUpperCase();
      if (method === 'OPTIONS') return { status: 204, body: null, headers: { ...corsHeaders(origin) } };
      if (method !== 'POST') return reply(405, { ok: false, error: 'method_not_allowed' }, origin);
      if (deps.misconfigured) return reply(500, { ok: false, error: 'misconfigured', message: 'Server is missing configuration.' }, origin);

      const token = bearerToken(req.headers && (req.headers.authorization || req.headers.Authorization));
      if (!token) return reply(401, { ok: false, error: 'not_signed_in', message: 'Sign in to scan a castle.' }, origin);

      const auth = await deps.getUser(token);
      const user = auth && auth.user;
      if (!user || !user.id) return reply(401, { ok: false, error: 'not_signed_in', message: 'Sign in to scan a castle.' }, origin);

      if (!deps.geminiKey) return reply(503, { ok: false, error: 'unavailable', message: 'Scan Castle is not configured yet. Enter scores by hand.' }, origin);

      const body = readBody(req);
      if (!body || typeof body !== 'object') return reply(400, { ok: false, error: 'bad_request', message: 'Send a castle photo to scan.' }, origin);
      const image = imagePayload(body);
      if (!image) return reply(400, { ok: false, error: 'bad_request', message: 'Send a castle photo to scan.' }, origin);

      const slot = takeRateSlot(store, user.id, now());
      if (!slot.ok) return reply(429, { ok: false, error: 'rate_limited', message: 'Scan Castle is limited to 15 scans per day. Enter scores by hand or try tomorrow.' }, origin);

      const castleName = String(body.castleName || 'Castle').slice(0, 80);
      let scanned;
      try {
        scanned = await deps.scanImage({ mimeType: image.mimeType, data: image.data, castleName, apiKey: deps.geminiKey });
      } catch (e) {
        return reply(502, { ok: false, error: 'scan_failed', message: 'Could not read that castle photo. Try again or enter scores by hand.' }, origin);
      }
      if (!scanned || scanned.ok !== true) {
        const status = scanned && scanned.status === 503 ? 503 : 502;
        return reply(status, { ok: false, error: status === 503 ? 'unavailable' : 'scan_failed', message: (scanned && scanned.message) || 'Could not read that castle photo. Try again or enter scores by hand.' }, origin);
      }
      const clean = sanitizeScan(scanned.data);
      return reply(200, { ok: true, ...clean }, origin);
    } catch (_) {
      return reply(500, { ok: false, error: 'scan_failed', message: 'Could not read that castle photo. Try again or enter scores by hand.' }, origin);
    }
  };
}
