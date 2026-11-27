// POST { text, day, dryRun? } -> see src/claim.js
// Files in ../_shared are copies of src/. Run `npm run sync` after editing them.
import { claim } from '../_shared/claim.js';
import { corsHeaders, originAllowed, gate } from '../_shared/abuse.js';

const url = Deno.env.get('SUPABASE_URL')!;
const secret: string = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS')!)['default'];

// Comma separated list of the real site origins, e.g. https://babel.example. Set it as a function secret
// (npx supabase secrets set ALLOWED_ORIGINS=...). Empty means no browser origin is allowed.
const allowed = Deno.env.get('ALLOWED_ORIGINS') ?? '';

async function rest(path: string, init: RequestInit = {}) {
  const res = await fetch(`${url}/rest/v1/${path}`, {
    ...init,
    headers: { apikey: secret, 'content-type': 'application/json' },
  });
  if (!res.ok) throw new Error(`database ${res.status}: ${await res.text()}`);
  return res.json();
}

const db = {
  async all(day: string) {
    const rows: { id: number; picks: Record<string, number[]> }[] = [];
    for (let last = 0; ;) {
      const page = await rest(`answers?select=id,picks&puzzle_date=eq.${day}&order=id&id=gt.${last}&limit=1000`);
      if (!page.length) return rows;
      rows.push(...page);
      last = page[page.length - 1].id;
    }
  },
  insert(day: string, text: string, picks: Record<string, number[]>, seenMaxId: number) {
    return rest('rpc/claim_answer', {
      method: 'POST',
      body: JSON.stringify({ p_date: day, p_text: text, p_picks: picks, p_seen_max: seenMaxId }),
    });
  },
};

const rate = async (key: string, max: number, windowSec: number): Promise<boolean> =>
  (await rest('rpc/rate_hit', { method: 'POST', body: JSON.stringify({ p_key: key, p_max: max, p_window_sec: windowSec }) })) === true;

// The address as the platform saw it; it is only ever hashed (see src/abuse.js).
// x-forwarded-for: the client can prepend entries, so only the LAST one (added by the trusted proxy) counts.
const addressOf = (req: Request) => req.headers.get('cf-connecting-ip') ?? req.headers.get('x-forwarded-for')?.split(',').pop()?.trim() ?? '';

Deno.serve(async (req) => {
  const origin = req.headers.get('origin');
  const cors = corsHeaders(origin, allowed);
  const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: cors });
  if (!originAllowed(origin, allowed)) return reply({ ok: false, reason: 'origin' }, 403);
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
  if (req.method !== 'POST') return reply({ ok: false, reason: 'invalid' }, 405);
  try {
    const raw = await req.text();
    if (raw.length > 5000) return reply({ ok: false, reason: 'invalid' }, 413);
    let body;
    try { body = JSON.parse(raw); } catch { return reply({ ok: false, reason: 'invalid' }, 400); }
    const stop = await gate(body, addressOf(req), { secret, rate });
    if (stop) return reply(stop, stop.reason === 'rate' ? 429 : stop.reason === 'bot' ? 403 : 200);
    return reply(await claim(body, db));
  } catch (err) {
    console.error(err);
    return reply({ ok: false, reason: 'server' }, 500);
  }
});
