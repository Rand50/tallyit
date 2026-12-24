// TallyIt scan-castle Edge Function (Supabase, Deno).
// Deploy (Release & QA only, after Rand saves GEMINI_API_KEY):
//   supabase functions deploy scan-castle --project-ref lezfdnqqfejqyxqwlcfg
// Secrets come ONLY from the function environment. Never commit or log them.
//   SUPABASE_URL, SUPABASE_ANON_KEY   injected by Supabase
//   GEMINI_API_KEY                    set once: supabase secrets set GEMINI_API_KEY=...
//
// Gateway JWT check: supabase/config.toml sets [functions.scan-castle] verify_jwt = true.
// This file also verifies the caller via supabase.auth.getUser() on the Bearer token.
import { createClient } from 'jsr:@supabase/supabase-js@2.119.2';
import { createHandler, parseGeminiJson } from './core.mjs';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
const GEMINI_API_KEY = Deno.env.get('GEMINI_API_KEY') ?? '';
const misconfigured = !SUPABASE_URL || !ANON_KEY;
const RATE_STORE = new Map<string, number>();

const PROMPT = `You score one finished castle from the board game Between Two Castles: Essential Edition (including Secrets rows: Activity, Ballrooms, Grand Foyers).
Return ONLY JSON with this shape:
{
  "confidence": "high" | "medium" | "low",
  "categories": {
    "food": 0, "living": 0, "utility": 0, "outdoor": 0, "activity": 0,
    "corridor": 0, "downstairs": 0, "sleeping": 0, "ballrooms": 0, "towers": 0,
    "fountains": 0, "grandFoyers": 0, "bonusCards": 0, "royalAttendants": 0, "throneRoom": 0
  },
  "rooms": [{ "name": "Wine Room", "category": "food", "points": 4, "note": "short reason" }],
  "warnings": ["short note about a blurry, glared, or uncertain tile"]
}
Rules:
- categories values are the POINT totals for that scorepad row, not tile counts. Use the exact keys above. Integers 0-99.
- Score every visible room. If a Secrets row is not in the photo, use 0.
- Food: 2 pts per wanted room directly above/below OR left/right (max 4). Chocolate/Spice: 2 pts per downstairs room in the two spaces below.
- Living: 1 or 2 pts per surrounding wanted type (max 8; outdoor/downstairs wants max 6). Throne counts as a specialty room.
- Utility: 1 pt per connected room of the wanted type (path of that type only). No max.
- Outdoor: 1 pt per wanted type anywhere in the castle. No max. Nothing sits above outdoor rooms.
- Sleeping: 4 pts each if the castle has all 6 other regular types, else 1 pt each.
- Corridor: 1 pt per surrounding wanted wall hanging (max 8).
- Downstairs: 1 or 2 pts per wanted type in the same vertical column above. No max.
- Activity: score as printed on the tile.
- Throne Room: 2 pts for each of two marked adjacent spots that hold either wanted type (max 4).
- Towers: 1 pt per room below the tower, including below the throne. Fountains: 5 pts each. Grand Foyers: 1 pt per surrounding room (max 8).
- Royal Attendants: 1 pt per matching wall hanging in the castle, per attendant.
- Ballrooms: score as printed. Bonus Cards: points from the kept bonus card.
- rooms[].category must be one of the category keys. notes are short plain English.
- If the photo is blurry, cropped, or glared, lower confidence and add warnings. Never invent rooms you cannot see.`;

function asUser(token: string) {
  return createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

const PRIMARY_URL = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent';
const FALLBACK_URL = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent';
const BUSY = { ok: false, status: 503, message: 'Scan Castle is busy. Try again in a moment or enter scores by hand.' };
const SCAN_FAIL = { ok: false, status: 502, message: 'Could not read that castle photo. Try again or enter scores by hand.' };

async function callGemini(url: string, payload: { mimeType: string; data: string; castleName: string; apiKey: string }) {
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': payload.apiKey,
    },
    body: JSON.stringify({
      contents: [{
        role: 'user',
        parts: [
          { text: PROMPT + '\nActive castle name: ' + payload.castleName },
          { inline_data: { mime_type: payload.mimeType, data: payload.data } },
        ],
      }],
      generationConfig: { responseMimeType: 'application/json', temperature: 0.1 },
    }),
  });
  if (res.status === 429 || res.status === 503) return { ok: false, httpStatus: res.status, ...BUSY };
  if (!res.ok) return { ok: false, httpStatus: res.status, ...SCAN_FAIL };
  const json = await res.json();
  const text = json?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text || '').join('') || '';
  const parsed = parseGeminiJson(text);
  if (!parsed) return { ok: false, httpStatus: res.status, ...SCAN_FAIL };
  return { ok: true, data: parsed };
}

async function scanImage(payload: { mimeType: string; data: string; castleName: string; apiKey: string }) {
  const first = await callGemini(PRIMARY_URL, payload);
  if (first.ok) return first;
  if (first.httpStatus === 429 || first.httpStatus === 503) {
    const second = await callGemini(FALLBACK_URL, payload);
    if (second.ok) return second;
    if (second.httpStatus === 429 || second.httpStatus === 503) return BUSY;
    return second;
  }
  return first;
}

const handle = createHandler({
  misconfigured,
  geminiKey: GEMINI_API_KEY,
  rateStore: RATE_STORE,
  getUser: async (token: string) => {
    const { data, error } = await asUser(token).auth.getUser(token);
    return { user: data?.user ?? null, error };
  },
  scanImage,
});

Deno.serve(async (req: Request) => {
  let body: unknown = null;
  if (req.method === 'POST') {
    try { body = await req.text(); } catch (_) { body = null; }
  }
  const headers: Record<string, string> = {};
  req.headers.forEach((v, k) => { headers[k.toLowerCase()] = v; });
  const out = await handle({ method: req.method, headers, body });
  return new Response(out.body === null ? null : JSON.stringify(out.body), { status: out.status, headers: out.headers });
});
