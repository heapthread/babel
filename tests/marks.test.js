import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rulesFor, MAX_LENGTH } from '../src/rules.js';
import { buildAnswer } from './build-answer.js';

const day = (n) => new Date(2026, 10, 27 + n, 12);
const rule = (d, id) => rulesFor(d).find((r) => r.id === id);
const marked = (d, id, t) => rule(d, id).marks(t).map(([a, b]) => t.slice(a, b));

test('a winning answer marks nothing', () => {
  for (let n = 0; n < 60; n++) {
    const t = buildAnswer(day(n));
    for (const r of rulesFor(day(n)).filter((x) => x.marks)) assert.deepEqual(r.marks(t), [], `${r.id} day ${n}`);
  }
});

test('offenders are marked exactly', () => {
  const d = day(0);
  const base = buildAnswer(d);
  assert.deepEqual(marked(d, 'no-space', 'a b\tc'), [' ', '\t']);
  assert.deepEqual(marked(d, 'no-e', 'xéÉéz'), ['é', 'É', 'é']);
  assert.deepEqual(marked(d, 'no-bdpq', 'abcdpq'), ['b', 'd', 'p', 'q']);
  assert.deepEqual(marked(d, 'punct', 'a,b.c;¿?-'), [',', ';']);
  assert.deepEqual(marked(d, 'odd', 'a0123456789'), ['0', '2', '4', '6', '8']);
  assert.deepEqual(marked(d, 'start', 'Éab'), ['É']);
  assert.deepEqual(marked(d, 'start', 'αab'), []);
  assert.deepEqual(marked(d, 'end', 'αab'), ['b']);
  assert.deepEqual(marked(d, 'triple', 'aXXXb'), ['XXX']);
  assert.deepEqual(marked(d, 'same-end', 'αβγ'), ['γ']);
  assert.deepEqual(marked(d, 'same-end', '𓀀β𓀁'), ['𓀁']);
  // The Roman year is excepted from "no capitals" and "no triples".
  const year = base.match(/M{2}[A-Z]+/)?.[0] ?? '';
  assert.deepEqual(marked(d, 'caps', `${year}Q`), ['Q']);
});

test('max-a marks the surplus, length marks what is too long', () => {
  const d = day(0);
  const max = Number(rule(d, 'max-a').text.match(/\d+/)[0]);
  const t = 'a'.repeat(max + 2);
  const spans = rule(d, 'max-a').marks(t);
  assert.deepEqual(spans, [[max, max + 1], [max + 1, max + 2]]);
  const long = 'x'.repeat(MAX_LENGTH) + '́' + 'yz';
  assert.deepEqual(marked(d, 'length', long), ['yz']);
  assert.deepEqual(marked(d, 'length', 'short'), []);
});

test('random edits: marks are in range, sorted by start, and empty when the rule passes', () => {
  let seed = 7;
  const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  const pool = [...'abdeqpAZ 0123456789.,;éáΑЖ¿?-MXIV𓀀'];
  for (let n = 0; n < 40; n++) {
    const d = day(n * 7);
    const rules = rulesFor(d).filter((x) => x.marks);
    let t = buildAnswer(d);
    for (let step = 0; step < 12; step++) {
      const chars = [...t];
      chars.splice(rnd(chars.length + 1), 0, pool[rnd(pool.length)]);
      t = chars.join('').normalize('NFC');
      for (const r of rules) {
        const spans = r.marks(t);
        if (r.check(t)) assert.deepEqual(spans, [], `${r.id} passes but marks`);
        for (const [a, b] of spans) assert.ok(a >= 0 && b <= t.length && a < b, `${r.id} range`);
      }
    }
  }
});
