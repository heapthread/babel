import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluate } from '../src/engine.js';
import { rulesFor, SCRIPTS, CHOICES, length, hintFor } from '../src/rules.js';
import { WORDS } from '../src/words.js';
import { gameDate, dateKey } from '../src/date.js';
import { buildAnswer } from './build-answer.js';

const day = (n) => new Date(2026, 10, 27 + n, 12);
const DAYS = 800; // covers two new years and every zodiac sign

test('79 rules with unique ids', () => {
  const rules = rulesFor(day(0));
  assert.equal(rules.length, 79);
  assert.equal(new Set(rules.map((r) => r.id)).size, 79);
  assert.equal(SCRIPTS.length, 34);
});

test(`every puzzle for ${DAYS} days is solvable`, () => {
  const failures = [];
  for (let n = 0; n < DAYS; n++) {
    const state = evaluate(buildAnswer(day(n)), 79, day(n));
    if (!state.won) failures.push(`${dateKey(day(n))}: ${state.results.filter((r) => !r.ok).map((r) => r.id)}`);
  }
  assert.deepEqual(failures, []);
});

test('every word passes the restrictions on its own', () => {
  const rules = rulesFor(day(0));
  const alone = ['no-space', 'no-e', 'no-bdpq', 'punct', 'caps', 'odd', 'triple'].map((id) => rules.find((r) => r.id === id));
  for (const [id, { words }] of Object.entries(WORDS)) {
    for (const { f: forms } of words) {
      for (const f of forms) {
        for (const rule of alone) assert.ok(rule.check(f), `${id} ${f} breaks ${rule.id}`);
        assert.equal(f, f.normalize('NFC'));
      }
    }
  }
});

test('word rules accept each offered option and show them', () => {
  for (let n = 0; n < 60; n++) {
    for (const rule of rulesFor(day(n)).filter((r) => r.options)) {
      assert.equal(rule.options.length, CHOICES);
      for (const o of rule.options) for (const f of o.forms) assert.ok(rule.check(`x${f}x`), `${rule.id} ${f}`);
      assert.ok(!rule.check(''));
    }
  }
});

test('same day same puzzle, next day a different one', () => {
  const text = () => rulesFor(day(0)).map((r) => r.text);
  const first = text();
  for (let n = 1; n < 20; n++) rulesFor(day(n)); // evicts the cache
  assert.deepEqual(text(), first);
  for (let n = 0; n < 100; n++) {
    assert.equal(evaluate(buildAnswer(day(n)), 79, day(n + 1)).won, false, dateKey(day(n)));
  }
});

test('answers stay typeable in length', () => {
  for (let n = 0; n < 100; n++) assert.ok(length(buildAnswer(day(n))) <= 340);
});

test('empty input reveals only rule 1', () => {
  assert.equal(evaluate('', 1, day(0)).revealed, 1);
});

test('a space breaks the no-space rule', () => {
  const state = evaluate(`${buildAnswer(day(0))} x`, 79, day(0));
  assert.equal(state.results.find((r) => r.id === 'no-space').ok, false);
});

test('game date follows Berlin', () => {
  assert.equal(dateKey(gameDate(new Date('2026-12-31T23:30:00Z'))), '2027-01-01');
});

test('M2: no spelling is shared with, or contained in, another spelling of the same script', () => {
  const bad = [];
  const all = Object.entries(WORDS).flatMap(([id, l]) => l.words.flatMap((e, ei) => e.f.map((f) => ({ id, ei, f, s: l.words[0].f[0].normalize('NFD')[0] }))));
  const script = (f) => (/[a-z]/i.test(f.normalize('NFD')[0]) ? 'latin' : f.codePointAt(0) >> 7);
  for (const a of all) {
    for (const b of all) {
      if (a === b || (a.id === b.id && a.ei === b.ei) || script(a.f) !== script(b.f)) continue;
      if (a.f.includes(b.f)) bad.push(`${a.id}:${a.f} contains ${b.id}:${b.f}`);
    }
  }
  assert.deepEqual(bad.slice(0, 10), []);
});

test('M2: a word offered for one option never passes another option of the same rule or day', () => {
  for (let n = 0; n < 120; n++) {
    const rules = rulesFor(day(n)).filter((r) => r.options);
    for (const rule of rules) {
      rule.options.forEach((o, i) => {
        for (const f of o.forms) {
          rule.options.forEach((p, j) => assert.ok(i === j || !p.present(f), `${rule.id} ${f} also passes ${p.label}`));
        }
      });
    }
  }
});

test('M2: hints exist for months, weekdays and places and never reveal a spelling', () => {
  const seen = new Set();
  for (const [id, { words }] of Object.entries(WORDS)) {
    for (const e of words) {
      seen.add(e.k);
      const hint = hintFor(e.k, e.n, e.c, e.g);
      if (e.k === 'language') { assert.equal(hint, null); continue; }
      assert.ok(hint?.text, `${id} ${e.l}`);
      const shown = `${hint.text} ${hint.flag ?? ''}`.toLowerCase();
      for (const f of e.f) assert.ok(!shown.includes(f), `${id}: hint for ${e.l} contains ${f}`);
      if (e.k === 'place') assert.match(hint.flag, /^[\u{1F1E6}-\u{1F1FF}]{2}$/u, `${id} ${e.l} ${e.c}`);
    }
  }
  assert.deepEqual([...seen].sort(), ['day', 'language', 'month', 'place']);
});

test('M2: obscure territories and genitive language names are gone', () => {
  const labels = (id) => WORDS[id].words.map((e) => e.l);
  for (const id of Object.keys(WORDS)) for (const l of labels(id)) assert.ok(!/Svalbard|Antarctica|Pitcairn|Bouvet/.test(l), `${id} ${l}`);
  assert.ok(!labels('lt').some((l) => l.includes('language')));
});
