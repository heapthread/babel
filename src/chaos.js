// Act 8, the chaos act (rules 75-79). Pure logic, no DOM, no clock: the page feeds in
// elapsed time and edits, so everything here is testable in Node.
//
// The state ("ctx") is plain JSON so it can be saved with the game. rules.js reads it
// through rule.check(text, ctx). The server never has a ctx: it only checks the parts
// of rules 75-79 that live in the text (see docs/BACKEND.md).
//
// Nothing here destroys text for good: burned characters go to `ash` and can be restored.
import { SCRIPTS } from './scripts.js';

export const FIRE_EVERY = 4000; // ms between two spreads of the fire
export const BAN_FOR = 60000; // ms a writing system stays banned
export const MEMORY_SHOW = 10000; // ms the words are shown before the player retypes them

export const idle = () => ({
  paused: false,
  fire: { state: 'idle', ranges: [], left: FIRE_EVERY }, // idle | burning | out
  ash: [], // burned text that can be restored: { pos, text }
  ban: { state: 'idle', script: '', left: BAN_FOR, rounds: 0 }, // idle | active | done
  lock: { state: 'idle', at: 0, char: '' }, // idle | locked | skipped
  retype: { state: 'idle', words: [], left: MEMORY_SHOW, tries: 0 }, // idle | show | ask | done
});

const clone = (x) => JSON.parse(JSON.stringify(x));
const isHigh = (c) => c >= 0xd800 && c <= 0xdbff;
const isLow = (c) => c >= 0xdc00 && c <= 0xdfff;

/** Start of the code point before offset i (never splits a surrogate pair). */
const left = (text, i) => (i <= 0 ? 0 : i - (isLow(text.charCodeAt(i - 1)) && i > 1 && isHigh(text.charCodeAt(i - 2)) ? 2 : 1));
/** End of the code point at offset i. */
const right = (text, i) => (i >= text.length ? text.length : i + (isHigh(text.charCodeAt(i)) && isLow(text.charCodeAt(i + 1)) ? 2 : 1));

/** Where `after` differs from `before`: before[s, oe) became after[s, ne). Never splits a surrogate pair. */
export function diff(before, after) {
  let s = 0;
  const max = Math.min(before.length, after.length);
  while (s < max && before.charCodeAt(s) === after.charCodeAt(s)) s++;
  if (s > 0 && isHigh(before.charCodeAt(s - 1))) s--;
  let oe = before.length;
  let ne = after.length;
  while (oe > s && ne > s && before.charCodeAt(oe - 1) === after.charCodeAt(ne - 1)) { oe--; ne--; }
  if (oe < before.length && isLow(before.charCodeAt(oe)) && oe > 0 && isHigh(before.charCodeAt(oe - 1))) { oe++; ne++; }
  return { s, oe, ne };
}

const mergeRanges = (ranges) => {
  const out = [];
  for (const [a, b] of [...ranges].filter(([x, y]) => x < y).sort((p, q) => p[0] - q[0] || p[1] - q[1])) {
    const last = out.at(-1);
    if (last && a <= last[1]) last[1] = Math.max(last[1], b);
    else out.push([a, b]);
  }
  return out;
};

/**
 * Follow an edit (before -> after) through the state: burning ranges, ash positions and the
 * lock. Returns { ctx, violated }. violated is true when the edit touches the locked
 * character; the caller must then undo the edit.
 */
export function applyEdit(ctx, before, after) {
  if (before === after) return { ctx, violated: false };
  const { s, oe, ne } = diff(before, after);
  const delta = ne - oe;
  const next = clone(ctx);

  if (next.lock.state === 'locked') {
    const p = next.lock.at;
    const q = p + next.lock.char.length;
    if (s < q && oe > p) return { ctx, violated: true };
    if (oe <= p) next.lock.at += delta;
  }

  const point = (p) => {
    if (p <= s) return p;
    if (p >= oe) return p + delta;
    return s;
  };
  next.ash = next.ash.map((a) => ({ ...a, pos: point(a.pos) }));

  if (next.fire.state === 'burning') {
    const ranges = [];
    for (const [a, b] of next.fire.ranges) {
      if (oe <= a) ranges.push([a + delta, b + delta]);
      else if (s >= b) ranges.push([a, b]);
      else {
        if (a < s) ranges.push([a, s]);
        if (b > oe) ranges.push([oe + delta, b + delta]);
        const gone = before.slice(Math.max(a, s), Math.min(b, oe));
        if (gone) next.ash.push({ pos: s, text: gone });
      }
    }
    next.fire.ranges = mergeRanges(ranges);
    if (!next.fire.ranges.length) next.fire.state = 'out';
  }
  return { ctx: next, violated: false };
}

const codePointStarts = (text, ok = () => true) => {
  const out = [];
  for (let i = 0; i < text.length; i = right(text, i)) {
    const c = text.slice(i, right(text, i));
    if (ok(c)) out.push(i);
  }
  return out;
};

/** Light the fire on a random visible character. `random` is a () => [0,1) function. */
export function ignite(ctx, text, random) {
  const next = clone(ctx);
  const starts = codePointStarts(text, (c) => /[^\s\p{M}]/u.test(c));
  next.fire.left = FIRE_EVERY;
  if (!starts.length) { next.fire.state = 'out'; next.fire.ranges = []; return next; }
  const at = starts[Math.floor(random() * starts.length)];
  next.fire = { state: 'burning', ranges: [[at, right(text, at)]], left: FIRE_EVERY };
  return next;
}

/** The fire grows by one character on each side. */
export function spread(ctx, text) {
  const next = clone(ctx);
  if (next.fire.state !== 'burning') return next;
  next.fire.ranges = mergeRanges(next.fire.ranges.map(([a, b]) => [left(text, a), right(text, b)]));
  return next;
}

/** Ranges [from, to) of the text written in one writing system. */
export const scriptRanges = (text, script) => [...text.matchAll(new RegExp(`\\p{Script=${script}}`, 'gu'))]
  .map((m) => [m.index, m.index + m[0].length]);

/** Writing systems the text uses right now. */
export const scriptsIn = (text) => SCRIPTS.filter((s) => new RegExp(`\\p{Script=${s}}`, 'u').test(text));

export function startBan(ctx, text, random) {
  const next = clone(ctx);
  const present = scriptsIn(text);
  if (!present.length) { next.ban = { state: 'done', script: '', left: 0, rounds: 0 }; return next; }
  next.ban = { state: 'active', script: present[Math.floor(random() * present.length)], left: BAN_FOR, rounds: 1 };
  return next;
}

/** Lock one character that is neither the first nor the last. */
export function lockOne(ctx, text, random) {
  const next = clone(ctx);
  const starts = codePointStarts(text, (c) => /[\p{L}\p{N}\p{S}]/u.test(c)).slice(1, -1);
  if (!starts.length) { next.lock = { state: 'skipped', at: 0, char: '' }; return next; }
  const at = starts[Math.floor(random() * starts.length)];
  next.lock = { state: 'locked', at, char: text.slice(at, right(text, at)) };
  return next;
}

/** The player's Act 1 words as written in the text, one per Act 1 word rule. */
export function actOneWords(text, rules) {
  const lower = text.toLowerCase();
  return rules.filter((r) => r.act === 1 && r.options).flatMap((r) => {
    const form = r.options.flatMap((o) => (o.present(text) ? o.forms : [])).find((f) => text.includes(f) || lower.includes(f));
    return form ? [form] : [];
  });
}

export function startRetype(ctx, words) {
  const next = clone(ctx);
  next.retype = words.length ? { state: 'show', words, left: MEMORY_SHOW, tries: 0 } : { state: 'done', words: [], left: 0, tries: 0 };
  return next;
}

/** Two code point lists differ by at most one insertion, deletion or substitution. */
export function withinOne(a, b) {
  const x = [...a];
  const y = [...b];
  if (Math.abs(x.length - y.length) > 1) return false;
  let i = 0;
  while (i < x.length && i < y.length && x[i] === y[i]) i++;
  if (x.length === y.length) return x.slice(i + 1).join('') === y.slice(i + 1).join('');
  const [long, short] = x.length > y.length ? [x, y] : [y, x];
  return long.slice(i + 1).join('') === short.slice(i).join('');
}

const tidy = (s) => s.normalize('NFC').toLowerCase().split(/\s+/u).filter(Boolean).join(' ');

/** Check what the player typed from memory. One mistake in the whole text is allowed. */
export function submitRetype(ctx, answer) {
  const next = clone(ctx);
  if (next.retype.state !== 'ask') return { ctx, ok: false };
  const ok = withinOne(tidy(next.retype.words.join(' ')), tidy(answer));
  if (ok) next.retype.state = 'done';
  else next.retype.tries += 1;
  return { ctx: next, ok };
}

/** Give up on remembering: show the words again. */
export function reshow(ctx) {
  const next = clone(ctx);
  if (next.retype.state === 'ask') next.retype = { ...next.retype, state: 'show', left: MEMORY_SHOW };
  return next;
}

/** Advance the timers by dt ms. Does nothing while paused. */
export function tick(ctx, dt, text) {
  if (ctx.paused || dt <= 0) return ctx;
  let next = clone(ctx);
  if (next.fire.state === 'burning') {
    next.fire.left -= dt;
    while (next.fire.left <= 0) {
      const left0 = next.fire.left;
      next = spread(next, text);
      next.fire.left = left0 + FIRE_EVERY;
    }
  }
  if (next.ban.state === 'active') {
    next.ban.left -= dt;
    if (next.ban.left <= 0) {
      // Done only if the writing system is really gone; otherwise the ban starts over.
      if (scriptRanges(text, next.ban.script).length) next.ban = { ...next.ban, left: BAN_FOR, rounds: next.ban.rounds + 1 };
      else next.ban = { ...next.ban, state: 'done', left: 0 };
    }
  }
  if (next.retype.state === 'show') {
    next.retype.left -= dt;
    if (next.retype.left <= 0) next.retype = { ...next.retype, state: 'ask', left: 0 };
  }
  return next;
}

/** Put burned text back. Returns { text, ctx, restored }. */
export function restore(ctx, text) {
  let next = ctx;
  let out = text;
  let restored = 0;
  while (next.ash.length) {
    const i = next.ash.reduce((best, a, k, all) => (a.pos > all[best].pos ? k : best), 0);
    const { pos, text: lost } = next.ash[i];
    next = { ...next, ash: next.ash.filter((_, k) => k !== i) };
    const after = out.slice(0, pos) + lost + out.slice(pos);
    const result = applyEdit(next, out, after);
    if (result.violated) continue;
    next = result.ctx;
    out = after;
    restored += [...lost].length;
  }
  return { text: out, ctx: next, restored };
}

/** True while a timer runs, so the page knows to keep ticking and to offer Pause. */
export const running = (ctx) => ctx.fire.state === 'burning' || ctx.ban.state === 'active' || ctx.retype.state === 'show';
/** True once any chaos has begun. */
export const started = (ctx) => ctx.fire.state !== 'idle';
