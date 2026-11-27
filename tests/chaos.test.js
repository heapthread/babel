import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../src/chaos.js';
import { evaluate } from '../src/engine.js';
import { rulesFor } from '../src/rules.js';
import { seeded } from '../src/random.js';
import { buildAnswer } from './build-answer.js';

const date = new Date(2026, 10, 27, 12);
const rnd = () => seeded('t');

test('server view: chaos rules without a ctx pass, only the audio word is in the text', () => {
  const t = buildAnswer(date);
  assert.equal(evaluate(t, 79, date).won, true);
  const word = rulesFor(date).find((r) => r.id === 'audio').word.f;
  assert.equal(evaluate(t.replace(word, ''), 79, date).results.find((r) => r.id === 'audio').ok, false);
});

test('with a ctx the chaos rules are not met until played', () => {
  const t = buildAnswer(date);
  const state = evaluate(t, 79, date, undefined, C.idle());
  assert.equal(state.won, false);
  assert.ok(!state.results.find((r) => r.id === 'fire').ok);
});

test('fire spreads every 4 s, deleting burning text puts it out and ash can be restored', () => {
  const text = 'abcdefghij';
  let ctx = C.ignite(C.idle(), text, () => 0.5);
  const [[a, b]] = ctx.fire.ranges;
  assert.equal(b - a, 1);
  ctx = C.tick(ctx, 3999, text);
  assert.equal(ctx.fire.ranges[0][1] - ctx.fire.ranges[0][0], 1);
  ctx = C.tick(ctx, 1, text);
  assert.equal(ctx.fire.ranges[0][1] - ctx.fire.ranges[0][0], 3);
  const [from, to] = ctx.fire.ranges[0];
  const after = text.slice(0, from) + text.slice(to);
  const r = C.applyEdit(ctx, text, after);
  assert.equal(r.ctx.fire.state, 'out');
  assert.equal(r.ctx.ash[0].text, text.slice(from, to));
  const back = C.restore(r.ctx, after);
  assert.equal(back.text, text);
  assert.equal(back.restored, 3);
});

test('typing inside the fire does not burn the new text; ranges follow edits', () => {
  const text = 'abcdefghij';
  let ctx = C.ignite(C.idle(), text, () => 0.5);
  ctx = C.tick(ctx, 8000, text); // 5 burning
  const [from, to] = ctx.fire.ranges[0];
  const mid = from + 2;
  const typed = text.slice(0, mid) + 'ZZ' + text.slice(mid);
  const r = C.applyEdit(ctx, text, typed);
  assert.equal(r.ctx.fire.ranges.length, 2);
  assert.equal(typed.slice(...r.ctx.fire.ranges[0]) + typed.slice(...r.ctx.fire.ranges[1]), text.slice(from, to));
});

test('fire never splits an emoji', () => {
  const text = 'a🐙b🐙c';
  let ctx = C.ignite(C.idle(), text, () => 0.4);
  ctx = C.tick(ctx, 12000, text);
  for (const [a, b] of ctx.fire.ranges) assert.equal(text.slice(a, b), [...text.slice(a, b)].join(''));
  const [a, b] = ctx.fire.ranges[0];
  assert.ok(!/[\udc00-\udfff]/.test(text[a]) && !/[\ud800-\udbff]/.test(text[b - 1]));
});

test('ban: script chosen from the text, ends only when the script is gone, else restarts', () => {
  const text = 'abc αβγ';
  let ctx = C.startBan(C.idle(), text, () => 0.99);
  assert.ok(['Latin', 'Greek'].includes(ctx.ban.script));
  const script = ctx.ban.script;
  const stillThere = C.tick(ctx, 60000, text);
  assert.equal(stillThere.ban.state, 'active');
  assert.equal(stillThere.ban.rounds, 2);
  const gone = script === 'Latin' ? ' αβγ' : 'abc ';
  const done = C.tick(ctx, 60000, gone);
  assert.equal(done.ban.state, 'done');
  // rules pause while banned
  const rules = rulesFor(date);
  const st = evaluate('x', 79, date, rules, ctx);
  assert.ok(st.results.filter((r) => r.id !== 'ban').every((r) => r.ok && r.paused));
});

test('pause freezes every timer', () => {
  let ctx = C.ignite(C.idle(), 'abcdef', () => 0.5);
  ctx = { ...ctx, paused: true };
  assert.equal(C.tick(ctx, 60000, 'abcdef'), ctx);
});

test('lock: never first or last, edits that touch it are refused, others shift it', () => {
  const text = 'abcdefg';
  for (let i = 0; i < 20; i++) {
    const c = C.lockOne(C.idle(), text, seeded(`l${i}`));
    assert.ok(c.lock.at > 0 && c.lock.at < text.length - 1);
  }
  const ctx = C.lockOne(C.idle(), text, () => 0.5);
  const { at, char } = ctx.lock;
  assert.equal(text[at], char);
  assert.equal(C.applyEdit(ctx, text, text.slice(0, at) + text.slice(at + 1)).violated, true);
  assert.equal(C.applyEdit(ctx, text, text.slice(0, at) + 'Z' + text.slice(at + 1)).violated, true);
  const before = C.applyEdit(ctx, text, `XY${text}`);
  assert.equal(before.violated, false);
  assert.equal(before.ctx.lock.at, at + 2);
  assert.equal(C.applyEdit(ctx, text, `${text}Q`).ctx.lock.at, at);
  const rules = rulesFor(date);
  assert.ok(rules.find((r) => r.id === 'lock').check(`XY${text}`, before.ctx));
  assert.ok(!rules.find((r) => r.id === 'lock').check(text, before.ctx));
});

test('retype: one mistake allowed on NFC code points, two are not', () => {
  assert.ok(C.withinOne('marzo', 'marzo'));
  assert.ok(C.withinOne('marzo', 'marz'));
  assert.ok(C.withinOne('marzo', 'marzoo'));
  assert.ok(C.withinOne('marzo', 'marxo'));
  assert.ok(!C.withinOne('marzo', 'marxx'));
  assert.ok(!C.withinOne('marzo', 'mar'));
  let ctx = C.startRetype(C.idle(), ['marzo', 'ułan']);
  assert.equal(C.tick(ctx, 9999, '').retype.state, 'show');
  ctx = C.tick(ctx, 10000, '');
  assert.equal(ctx.retype.state, 'ask');
  let r = C.submitRetype(ctx, 'marzo  xxan');
  assert.equal(r.ok, false);
  r = C.submitRetype(ctx, 'Marzo ułan'.normalize('NFD'));
  assert.equal(r.ok, true);
  assert.equal(r.ctx.retype.state, 'done');
});

test('Act 1 words come from the text', () => {
  const t = buildAnswer(date);
  const words = C.actOneWords(t, rulesFor(date));
  assert.equal(words.length, 4);
  for (const w of words) assert.ok(t.includes(w));
});

test('audio word is plain, in a counted script, and the same for a date', () => {
  for (let n = 0; n < 200; n++) {
    const d = new Date(2026, 10, 27 + n, 12);
    const w = rulesFor(d).find((r) => r.id === 'audio').word;
    assert.match(w.f, /^[\p{L}\p{M}]+$/u);
    assert.ok(w.f.length >= 3);
  }
});
