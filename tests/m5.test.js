import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { makeChallenge, solve, verifyProof, corsHeaders, originAllowed, gate, LIMITS, CHALLENGE_TTL, POW_BITS } from '../src/abuse.js';
import * as S from '../src/stats.js';
import { strings, t, detect, ACT_NAMES, keyTitle } from '../src/i18n.js';
import { claim } from '../src/claim.js';
import { buildAnswer } from './build-answer.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const today = new Date(2026, 10, 27, 12);
const noon = new Date('2026-11-27T11:00:00Z');

// ---- proof of work -----------------------------------------------------------------------
test('a proof works for its own text only, once fresh, and only if signed by the server', async () => {
  const now = 1_000_000_000_000;
  const c = await makeChallenge('secret', now);
  const counter = await solve(c, 'my text');
  const proof = { ...c, counter };
  assert.equal(await verifyProof('secret', proof, 'my text', now + 1000), true);
  assert.equal(await verifyProof('secret', proof, 'other text', now + 1000), false);
  assert.equal(await verifyProof('other secret', proof, 'my text', now + 1000), false);
  assert.equal(await verifyProof('secret', { ...proof, ts: now + 1 }, 'my text', now + 1000), false, 'timestamp is signed');
  assert.equal(await verifyProof('secret', proof, 'my text', now + CHALLENGE_TTL + 1), false, 'expired');
  assert.equal(await verifyProof('secret', { ...proof, counter: -1 }, 'my text', now), false);
  for (const junk of [null, {}, { ...proof, sig: 5 }, { ...proof, counter: 'x' }]) assert.equal(await verifyProof('secret', junk, 'my text', now), false);
  assert.ok(POW_BITS >= 12);
});

// ---- gate: rate limit and bot check ------------------------------------------------------
function limiter() {
  const hits = new Map();
  return { hits, rate: async (key, max) => { const n = (hits.get(key) ?? 0) + 1; hits.set(key, n); return n <= max; } };
}

test('a real claim without a proof is refused as a bot, a dry run needs none', async () => {
  const { rate } = limiter();
  const deps = { secret: 's', rate };
  assert.deepEqual(await gate({ text: 'a', day: 'd' }, '1.2.3.4', deps), { ok: false, reason: 'bot' });
  assert.deepEqual(await gate({ text: 'a', day: 'd', proof: { counter: 1 } }, '1.2.3.4', deps), { ok: false, reason: 'bot' });
  assert.equal(await gate({ text: 'a', day: 'd', dryRun: true }, '1.2.3.4', deps), null);
});

test('challenge, solve, claim: the whole flow passes the gate', async () => {
  const { rate } = limiter();
  const deps = { secret: 's', rate };
  const got = await gate({ action: 'challenge' }, 'ip', deps);
  assert.equal(got.ok, true);
  const counter = await solve(got.challenge, 'hello');
  assert.equal(await gate({ text: 'hello', day: 'd', proof: { ...got.challenge, counter } }, 'ip', deps), null);
});

test('rate limit counts per visitor and per kind, and the key holds no address', async () => {
  const { rate, hits } = limiter();
  const deps = { secret: 's', rate };
  let refused = 0;
  for (let i = 0; i < LIMITS.claim.max + 3; i++) {
    if ((await gate({ text: 'a', day: 'd' }, '9.9.9.9', deps))?.reason === 'rate') refused++;
  }
  assert.equal(refused, 3);
  assert.equal((await gate({ text: 'a', day: 'd' }, '8.8.8.8', deps)).reason, 'bot', 'another visitor is unaffected');
  for (const key of hits.keys()) assert.ok(!key.includes('9.9.9.9') && !key.includes('8.8.8.8'), key);
  for (let i = 0; i < LIMITS.check.max; i++) assert.equal(await gate({ text: 'a', day: 'd', dryRun: true }, '9.9.9.9', deps), null);
  assert.equal((await gate({ text: 'a', day: 'd', dryRun: true }, '9.9.9.9', deps)).reason, 'rate');
});

test('a won claim gets through the gate and is stored; a copy of the proof cannot claim another text', async () => {
  const { rate } = limiter();
  const deps = { secret: 's', rate };
  const solution = buildAnswer(today);
  const got = await gate({ action: 'challenge' }, 'ip', deps);
  const proof = { ...got.challenge, counter: await solve(got.challenge, solution) };
  assert.equal(await gate({ text: solution, day: '2026-11-27', proof }, 'ip', deps), null);
  assert.equal((await gate({ text: `${solution}x`, day: '2026-11-27', proof }, 'ip', deps)).reason, 'bot');
  const rows = [];
  const db = { all: async () => rows, insert: async (d, text, p) => { rows.push({ id: rows.length + 1, picks: p }); return rows.length; } };
  assert.equal((await claim({ text: solution, day: '2026-11-27' }, db, noon)).ok, true);
});

// ---- CORS --------------------------------------------------------------------------------
test('CORS names only the listed origins', () => {
  const allowed = 'https://babel.example, https://www.babel.example';
  assert.equal(corsHeaders('https://babel.example', allowed)['Access-Control-Allow-Origin'], 'https://babel.example');
  assert.equal(corsHeaders('https://evil.example', allowed)['Access-Control-Allow-Origin'], undefined);
  assert.equal(corsHeaders('https://babel.example', '')['Access-Control-Allow-Origin'], undefined, 'empty list allows nobody');
  assert.equal(corsHeaders('https://babel.example', undefined)['Access-Control-Allow-Origin'], undefined);
  assert.equal(corsHeaders('https://babel.example', '*')['Access-Control-Allow-Origin'], undefined, 'no wildcard');
  assert.equal(originAllowed('https://evil.example', allowed), false);
  assert.equal(originAllowed('https://babel.example', allowed), true);
  assert.equal(originAllowed(null, allowed), true, 'non-browser callers send no origin; they face the rate limit and proof of work');
});

test('the Edge Function uses the gate and no wildcard CORS', () => {
  const src = read('../supabase/functions/claim/index.ts');
  assert.match(src, /gate\(/);
  assert.match(src, /ALLOWED_ORIGINS/);
  assert.doesNotMatch(src, /Allow-Origin'?\s*:\s*'\*'/);
  const sql = read('../supabase/migrations/20261127000002_rate_limit.sql');
  assert.match(sql, /rate_hit/);
  assert.match(sql, /enable row level security/);
});

// ---- stats -------------------------------------------------------------------------------
test('stats: wins count once per day, streaks follow consecutive days', () => {
  let s = S.empty();
  s = S.recordWin(s, '2026-11-25', 800);
  s = S.recordWin(s, '2026-11-26', 700);
  s = S.recordWin(s, '2026-11-26', 100); // same day again: ignored
  s = S.recordWin(s, '2026-11-27', 900);
  assert.equal(s.wins, 3);
  assert.equal(s.shortest, 700);
  assert.equal(s.longest, 900);
  assert.deepEqual(S.streaks(s, '2026-11-27'), { current: 3, best: 3 });
  assert.deepEqual(S.streaks(s, '2026-11-28'), { current: 3, best: 3 }, 'still alive the day after');
  assert.deepEqual(S.streaks(s, '2026-11-29'), { current: 0, best: 3 }, 'broken after a missed day');
  s = S.recordWin(s, '2026-12-01', 500);
  assert.deepEqual(S.streaks(s, '2026-12-01'), { current: 1, best: 3 });
  assert.deepEqual(S.streaks(S.empty(), '2026-12-01'), { current: 0, best: 0 });
});

test('stats: month and year boundaries count as consecutive', () => {
  let s = S.empty();
  for (const d of ['2026-12-30', '2026-12-31', '2027-01-01']) s = S.recordWin(s, d, 1);
  assert.equal(S.streaks(s, '2027-01-01').current, 3);
});

test('stats: progress keeps the furthest rule and the days played', () => {
  let s = S.recordPlay(S.empty(), '2026-11-27', 12);
  s = S.recordPlay(s, '2026-11-27', 5);
  s = S.recordPlay(s, '2026-11-28', 30);
  assert.equal(s.bestRule, 30);
  assert.deepEqual(s.playDays, ['2026-11-27', '2026-11-28']);
});

// ---- language ----------------------------------------------------------------------------
test('German has every English string, with the same placeholders', () => {
  const ph = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join();
  const missing = Object.keys(strings.en).filter((k) => !(k in strings.de));
  assert.deepEqual(missing, [], 'untranslated');
  for (const k of Object.keys(strings.en)) assert.equal(ph(strings.de[k]), ph(strings.en[k]), k);
  for (const k of Object.keys(strings.de)) if (!k.startsWith('title:')) assert.ok(k in strings.en, `German-only key ${k}`);
});

test('every act has a German name and German is picked for German browsers only', () => {
  for (const a of Object.keys(ACT_NAMES.en)) assert.ok(ACT_NAMES.de[a], `act ${a}`);
  assert.equal(detect({ language: 'de-AT' }), 'de');
  assert.equal(detect({ language: 'fr-FR' }), 'en');
  assert.equal(detect({}), 'en');
  assert.equal(t('won', { id: 7 }, 'de'), 'Gewonnen! Deine Antwort ist Nr. 7.');
  assert.equal(keyTitle('Question marks'), 'Question marks'); // current language is English in tests
});

test('every t() key and data-i18n key used in the code exists', () => {
  const used = new Set();
  for (const f of ['../src/main.js', '../src/answers.js', '../src/api.js', '../src/picker.js', '../src/share.js']) {
    for (const m of read(f).matchAll(/\bt\(\s*'(\w+)'/g)) used.add(m[1]);
    for (const m of read(f).matchAll(/\bt\([^'`)]*\?\s*'(\w+)'\s*:\s*'(\w+)'/g)) { used.add(m[1]); used.add(m[2]); }
  }
  for (const f of ['../index.html', '../answers.html', '../privacy.html', '../imprint.html', '../terms.html']) {
    for (const m of read(f).matchAll(/data-i18n="(\w+)"/g)) used.add(m[1]);
    for (const m of read(f).matchAll(/data-i18n-attr="([^"]+)"/g)) for (const p of m[1].split(',')) used.add(p.split(':')[1]);
  }
  assert.deepEqual([...used].filter((k) => !(k in strings.en)), []);
});

// ---- release files -----------------------------------------------------------------------
test('privacy page and legal notice exist in both languages, link back, and are filled in', () => {
  for (const f of ['../privacy.html', '../imprint.html']) {
    const html = read(f);
    assert.match(html, /data-lang="en"/);
    assert.match(html, /data-lang="de"/);
    assert.doesNotMatch(html, /\[[A-ZÄÖÜ -]{3,}[^\]]*\]/, `${f} still has an owner placeholder`);
    // Operator name, address and contact in each language.
    for (const lang of ['en', 'de']) {
      const part = html.split(`data-lang="${lang}"`)[1].split('</article>')[0];
      for (const s of ['Leano Ludwig', 'Sudetenstraße 22', '89426 Wittislingen', 'tuftle@proton.me']) {
        assert.ok(part.includes(s), `${f} (${lang}) is missing ${s}`);
      }
    }
  }
  for (const f of ['../index.html', '../answers.html']) {
    assert.match(read(f), /privacy\.html/);
    assert.match(read(f), /imprint\.html/);
    assert.match(read(f), /terms\.html/);
  }
});

test('public answers: notice at the claim button, report link per answer, rules page, DSA contact', () => {
  const index = read('../index.html');
  assert.match(index, /id="claim-note"[^>]*>.*data-i18n="claimPublic"/s);
  assert.match(read('../src/main.js'), /claimNote\.hidden = button\.hidden/);
  const ans = read('../src/answers.js');
  assert.match(ans, /mailto:\$\{CONTACT_EMAIL\}/);
  assert.match(ans, /a\.textContent = t\('report'\)/);
  const terms = read('../terms.html');
  for (const lang of ['en', 'de']) {
    const part = terms.split(`data-lang="${lang}"`)[1].split('</article>')[0];
    assert.match(part, /tuftle@proton\.me/);
    assert.match(part, /Art\. 11 und 12|Art\. 11 and 12/);
  }
  assert.match(read('../imprint.html'), /Art\. 11 and 12[^]*Art\. 11 und 12/);
  for (const f of ['../privacy.html', '../imprint.html']) assert.doesNotMatch(read(f), /<!--/, `${f} has an HTML comment`);
});

test('vercel.json sets a strict CSP and caches fonts; no inline script or style attributes in pages', () => {
  const v = JSON.parse(read('../vercel.json'));
  const all = v.headers.flatMap((h) => h.headers.map((x) => [h.source, x.key, x.value]));
  const csp = all.find((x) => x[1] === 'Content-Security-Policy')[2];
  assert.match(csp, /script-src 'self'(;|$)/);
  assert.doesNotMatch(csp, /unsafe-inline|unsafe-eval|\*/);
  assert.ok(all.some((x) => x[0] === '/fonts/(.*)' && /immutable/.test(x[2])));
  for (const f of ['../index.html', '../answers.html', '../privacy.html', '../imprint.html', '../terms.html']) {
    const html = read(f);
    assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)/, f);
    assert.doesNotMatch(html, /\sstyle=|\sonclick=/, f);
  }
});

test('the share card never carries the player text', () => {
  const src = read('../src/share.js');
  assert.doesNotMatch(src, /input|textarea|\.text\b/);
});
