import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { claim } from '../src/claim.js';
import { rulesFor } from '../src/rules.js';
import { picks, differences, MIN_DIFFERENT } from '../src/similarity.js';
import { insertedLength } from '../src/guard.js';
import { GROUPS, charsFor } from '../src/picker.js';
import { WORDS } from '../src/words.js';
import { seeded, sample } from '../src/random.js';
import { SHARED } from '../tools/sync.js';
import { buildAnswer } from './build-answer.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const noon = new Date('2026-11-27T11:00:00Z');
const today = new Date(2026, 10, 27, 12);
const day = '2026-11-27';
const solution = buildAnswer(today);

/** A player who picks options at random. */
const player = (n) => { const random = seeded(`player${n}`); return buildAnswer(today, (_, forms) => sample(random, forms, 1)[0]); };

const memory = () => {
  const rows = [];
  return {
    rows,
    all: async (d) => rows.filter((r) => r.day === d),
    insert: async (d, text, p) => { rows.push({ id: rows.length + 1, day: d, picks: p }); return rows.length; },
  };
};

test('first claim wins, the same text again is refused', async () => {
  const db = memory();
  assert.deepEqual(await claim({ text: solution, day }, db, noon), { ok: true, id: 1 });
  assert.deepEqual(await claim({ text: solution, day }, db, noon), { ok: false, reason: 'reused', id: 1, different: 0 });
});

test('reordering and padding do not disguise a copy', async () => {
  const db = memory();
  await claim({ text: solution, day }, db, noon);
  const chunk = solution.slice(20, 60);
  const shuffled = `${solution.replace(chunk, '')}${chunk}♙≠​`;
  assert.equal((await claim({ text: shuffled, day, dryRun: true }, db, noon)).reason, 'reused');
});

test('independent random players almost never collide', async () => {
  const db = memory();
  let refused = 0;
  for (let n = 0; n < 200; n++) {
    const result = await claim({ text: player(n), day }, db, noon);
    if (result.reason === 'reused') refused++;
    else assert.equal(result.ok, true, JSON.stringify(result));
  }
  assert.ok(refused <= 2, `${refused} of 200 refused`);
});

test(`changing ${MIN_DIFFERENT} choices makes an answer new, one fewer does not`, () => {
  const rules = rulesFor(today);
  const base = picks(solution, rules);
  const change = (n) => Object.fromEntries(Object.entries(base).map(([id, v], i) => [id, i < n ? [] : v]));
  assert.equal(differences(change(MIN_DIFFERENT), base), MIN_DIFFERENT);
  assert.equal(differences(change(MIN_DIFFERENT - 1), base), MIN_DIFFERENT - 1);
});

test('only today and yesterday can be claimed', async () => {
  const later = (iso) => claim({ text: solution, day }, memory(), new Date(iso));
  assert.equal((await later('2026-11-28T11:00:00Z')).ok, true);
  assert.equal((await later('2026-11-29T11:00:00Z')).reason, 'expired');
  assert.equal((await later('2026-11-26T11:00:00Z')).reason, 'expired');
});

test('server rejects texts that break rules and never stores dry runs', async () => {
  const db = memory();
  assert.equal((await claim({ text: 'hola', day }, db, noon)).reason, 'rules');
  assert.deepEqual(await claim({ text: 'hola', day, dryRun: true }, db, noon), { ok: true });
  await claim({ text: solution, day, dryRun: true }, db, noon);
  assert.equal(db.rows.length, 0);
});

test('bad input is rejected', async () => {
  for (const body of [null, {}, { text: 5, day }, { text: '', day }, { text: 'a'.repeat(1001), day }]) {
    assert.equal((await claim(body, memory(), noon)).reason, 'invalid');
  }
  assert.equal((await claim({ text: 'a', day: '2026-11-27&id=gt.0' }, memory(), noon)).reason, 'expired');
});

test('a lost race is retried', async () => {
  const db = memory();
  let first = true;
  const { insert } = db;
  db.insert = (...args) => { if (first) { first = false; return Promise.resolve(null); } return insert(...args); };
  assert.equal((await claim({ text: solution, day }, db, noon)).ok, true);
});

test('inserted length detects bulk insertion', () => {
  assert.equal(insertedLength('ab', 'abc'), 1);
  assert.equal(insertedLength('ab', 'a1234567890123b'), 13);
  assert.equal(insertedLength('abcd', 'ab'), 0);
});

test('every word, glyph and answer can be typed with a keyboard plus the picker', () => {
  const keys = new Set(GROUPS.flatMap(charsFor));
  for (let c = 33; c < 127; c++) keys.add(String.fromCharCode(c));
  const texts = Object.values(WORDS).flatMap((l) => l.words.flatMap((w) => w.f));
  for (let n = 0; n < 100; n++) texts.push(buildAnswer(new Date(2026, 10, 27 + n, 12)));
  const needed = [...texts.join('')].flatMap((c) => (/[가-힣]/.test(c) ? [...c.normalize('NFD')] : [c]));
  assert.deepEqual([...new Set(needed.filter((c) => !keys.has(c)))], []);
});

test('Edge Function copies match src (run `npm run sync`)', () => {
  for (const f of SHARED) assert.equal(read(`../supabase/functions/_shared/${f}`), read(`../src/${f}`), f);
});
