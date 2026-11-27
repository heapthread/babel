// Abuse protection for the claim function: origin check, rate limit, proof-of-work "bot check".
// Pure and shared (browser solves, Edge Function verifies, tests run both). No third-party service:
// a visitor's browser does a small hash puzzle bound to the exact text, so a bot has to pay CPU per claim.
// It slows mass claiming; it does not stop a determined, patient script (see docs/BACKEND.md).

export const POW_BITS = 15; // about 33,000 hashes on average, well under a second in a browser
export const CHALLENGE_TTL = 5 * 60 * 1000;
export const LIMITS = {
  claim: { max: 10, windowSec: 3600 }, // real claims and challenges per visitor and hour
  check: { max: 300, windowSec: 3600 }, // dry-run reuse checks (the page sends one every 2 s while typing)
};

const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
export const sha256Hex = async (s) => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));

async function hmacHex(secret, msg) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, enc.encode(msg)));
}

function zeroBits(bytes) {
  let n = 0;
  for (const b of bytes) {
    if (b === 0) { n += 8; continue; }
    return n + Math.clz32(b) - 24;
  }
  return n;
}
const work = async (c, textHash, counter) => zeroBits(new Uint8Array(
  await crypto.subtle.digest('SHA-256', enc.encode(`${c.salt}.${c.ts}.${textHash}.${counter}`))));

/** Server: a stateless, signed challenge. */
export async function makeChallenge(secret, now = Date.now()) {
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  return { salt, ts: now, bits: POW_BITS, sig: await hmacHex(secret, `${salt}.${now}`) };
}

/** Browser: find the counter for this text. */
export async function solve(challenge, text) {
  const textHash = await sha256Hex(text);
  for (let counter = 0; ; counter++) {
    if (await work(challenge, textHash, counter) >= challenge.bits) return counter;
  }
}

/** Server: is the proof valid, fresh and made for this text? */
export async function verifyProof(secret, proof, text, now = Date.now()) {
  const { salt, ts, sig, counter } = proof ?? {};
  if (typeof salt !== 'string' || typeof sig !== 'string' || !Number.isSafeInteger(ts) || !Number.isSafeInteger(counter) || counter < 0) return false;
  if (now - ts > CHALLENGE_TTL || ts - now > 60_000) return false;
  if (sig !== await hmacHex(secret, `${salt}.${ts}`)) return false;
  return await work({ salt, ts }, await sha256Hex(text), counter) >= POW_BITS;
}

/** CORS headers for one request. `allowed` is a comma separated list; empty means no browser origin. */
export function corsHeaders(origin, allowed) {
  const list = String(allowed ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  const base = { Vary: 'Origin', 'Access-Control-Allow-Headers': 'apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
  return origin && list.includes(origin) ? { ...base, 'Access-Control-Allow-Origin': origin } : base;
}
/** A request that names a foreign origin is refused outright (non-browser callers send none). */
export const originAllowed = (origin, allowed) => !origin || Boolean(corsHeaders(origin, allowed)['Access-Control-Allow-Origin']);

/** Visitor key: the address mixed with a secret and hashed, so the table holds no IP address. */
export const visitorKey = (secret, ip) => hmacHex(secret, `visitor.${ip || 'unknown'}`);

/**
 * Runs before `claim`. deps: { secret, rate(key, max, windowSec) -> Promise<boolean allowed>, now }.
 * Returns a finished reply, or null to carry on to `claim`.
 */
export async function gate(body, ip, deps) {
  const { secret, rate, now = Date.now() } = deps;
  const who = await visitorKey(secret, ip);
  if (body?.action === 'challenge') {
    if (!await rate(`${who}:claim`, LIMITS.claim.max * 3, LIMITS.claim.windowSec)) return { ok: false, reason: 'rate' };
    return { ok: true, challenge: await makeChallenge(secret, now) };
  }
  const dry = body?.dryRun === true;
  const limit = dry ? LIMITS.check : LIMITS.claim;
  if (!await rate(`${who}:${dry ? 'check' : 'claim'}`, limit.max, limit.windowSec)) return { ok: false, reason: 'rate' };
  if (!dry && !(typeof body?.text === 'string' && await verifyProof(secret, body.proof, body.text, now))) return { ok: false, reason: 'bot' };
  return null;
}
