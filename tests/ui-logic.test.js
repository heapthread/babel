import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeRanges } from '../src/editor.js';
import { parseSearch, charsFrom, charsFor, GROUPS } from '../src/picker.js';
import { ruleKeys } from '../src/rulekeys.js';
import { WORDS } from '../src/words.js';
import { rulesFor, GLYPHS, SCRIPTS } from '../src/rules.js';
import { actName } from '../src/acts.js';

const rules = rulesFor(new Date(2026, 10, 27, 12));

test('merging highlight ranges', () => {
  assert.deepEqual(mergeRanges([[5, 7], [1, 3], [3, 4], [6, 9]], 100), [[1, 4], [5, 9]]);
  assert.deepEqual(mergeRanges([[-3, 2], [8, 50]], 10), [[0, 2], [8, 10]]);
  assert.deepEqual(mergeRanges([[4, 4], [9, 3]], 10), []);
});

test('every act has a name', () => {
  for (const act of new Set(rules.map((r) => r.act))) assert.ok(actName(act), `act ${act}`);
});

test('picker search understands code points and script names', () => {
  assert.deepEqual(parseSearch('1F419'), { cp: 0x1f419 });
  assert.deepEqual(parseSearch('u+12000'), { cp: 0x12000 });
  assert.deepEqual(parseSearch('cunei'), { group: 'Cuneiform' });
  assert.deepEqual(parseSearch('egyptian hiero'), { group: 'Egyptian_Hieroglyphs' });
  assert.deepEqual(parseSearch('canadian aboriginal'), { group: 'Canadian_Aboriginal' });
  assert.equal(parseSearch(''), null);
  assert.equal(parseSearch('zzzz'), null);
  assert.equal(parseSearch('110000'), null);
  assert.equal(charsFrom(0x12000, 16).length, 16);
});

test('keys cover whole Cuneiform and hieroglyph blocks', () => {
  assert.ok(charsFor('Cuneiform').length > 1000);
  assert.ok(charsFor('Egyptian_Hieroglyphs').length > 1000);
  for (const cp of [0x12000, 0x12399, 0x12400, 0x13000, 0x1342e]) {
    const all = [...charsFor('Cuneiform'), ...charsFor('Egyptian_Hieroglyphs')];
    assert.ok(all.includes(String.fromCodePoint(cp)), cp.toString(16));
  }
});

test('every character of every word can be typed with the keys', () => {
  const keys = new Set(GROUPS.flatMap(charsFor));
  const jamo = (c) => c.normalize('NFD');
  const missing = [];
  for (const [id, { words }] of Object.entries(WORDS)) {
    for (const { f: forms } of words) {
      for (const c of forms.join('')) {
        // Hangul syllables are built from jamo; NFC joins them.
        const ok = keys.has(c) || [...jamo(c)].every((j) => keys.has(j) || j === c.normalize('NFC'));
        if (!ok) missing.push(`${id}:${c}`);
      }
    }
  }
  assert.deepEqual(missing, []);
});

test('every glyph option and every script has keys', () => {
  const keys = new Set(GROUPS.flatMap(charsFor));
  for (const [name, list] of Object.entries(GLYPHS)) {
    assert.deepEqual(list.filter((c) => !keys.has(c)), [], name);
  }
  for (const s of SCRIPTS) assert.ok(charsFor(s).length > 0, s);
});

test('per-rule keys: options list exactly their characters, other rules map to helpful keys', () => {
  for (const rule of rules.filter((r) => r.options)) {
    const k = ruleKeys(rule);
    assert.ok(k.chars.length > 0);
    for (const o of rule.options) for (const f of o.forms) for (const c of f) assert.ok(k.chars.includes(c), `${rule.id} ${c}`);
  }
  const byId = (id) => ruleKeys(rules.find((r) => r.id === id));
  assert.deepEqual(byId('morse').chars, ['.', '-']);
  assert.equal(byId('he-pal').group, 'Hebrew');
  assert.equal(byId('han-sum').chars.length, 10);
  assert.equal(byId('zodiac').chars.length, 12);
  assert.equal(byId('braille').chars.length, 10);
  assert.equal(byId('length'), null);
});
