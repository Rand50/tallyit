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

const PROMPT = `You are looking at one finished castle from Between Two Castles: Essential Edition.
Your ONLY job is visual perception. Do NOT calculate points, totals, or category scores.
Return ONLY JSON with this shape:
{
  "confidence": "high" | "medium" | "low",
  "tiles": [{
    "row": 0, "col": 0,
    "category": "food" | "living" | "utility" | "outdoor" | "activity" | "corridor" | "downstairs" | "sleeping" | "ballrooms" | "towers" | "fountains" | "grandFoyers" | "throneRoom" | "secret",
    "name": "Wine Room",
    "wants": "sleeping",
    "axis": "vertical" | "horizontal" | "below2",
    "pointsEach": 2,
    "hanging": "painting" | "sword" | "torch" | "mirror" | null,
    "wantsHanging": "torch" | null,
    "avoids": "sleeping" | null,
    "spots": [{ "row": 0, "col": -1 }],
    "arrow": { "row": 0, "col": 1 },
    "confidence": "high" | "medium" | "low"
  }],
  "attendants": ["painter" | "knight" | "fire juggler" | "beautician"],
  "bonusCard": { "kind": "perType", "type": "food", "each": 2, "text": "visible card text" },
  "warnings": ["short note about a blurry, glared, cropped, or uncertain tile"]
}
Grid rules:
- row 0 is the throne-room / ground floor. Positive rows go up. Negative rows go downstairs.
- The throne room is two tiles wide. Emit both halves with category throneRoom, the printed wanted types in wants, the two marked adjacent spots, and the throne wall hanging.
- Identify every visible tile: (row, col), category, printed room name, scoring condition icons, wall hanging, royal attendants in the throne, and any kept bonus card.
- Food axis is vertical when the tile wants rooms above and below, horizontal when it wants left and right, below2 for Chocolate/Spice rooms that want downstairs rooms in the two spaces below.
- Secret rooms include arrow pointing at the adjacent tile they copy.
- If the photo is blurry, cropped, or glared, lower confidence and add warnings. Never invent rooms you cannot see.
- Never include point totals, arithmetic, or a categories object.`;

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
