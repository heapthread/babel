// Single source of truth. Array order = in-game order. `id` never changes.
// Every puzzle day draws different choices and numbers: rulesFor(date).
// Words come from Unicode CLDR (src/words.js, generated).
import { SCRIPTS } from './scripts.js';
import { WORDS } from './words.js';
import { dateKey } from './date.js';
import { seeded, sample } from './random.js';

export { SCRIPTS };

/** How many alternatives a "one of these" rule offers each day. */
export const CHOICES = 3;
export const MIN_LENGTH = 230;
export const MAX_LENGTH = 340;
export const ANIMALS = ['🐙', '🦊', '🐝', '🐶', '🐱', '🐸', '🦉', '🐢'];

export function countScripts(t) {
  let rest = t.replace(/[\p{Script=Common}\p{Script=Inherited}]/gu, '');
  let n = 0;
  for (const s of SCRIPTS) {
    const re = new RegExp(`\\p{Script=${s}}`, 'gu');
    if (re.test(t)) n++;
    rest = rest.replace(re, '');
  }
  return n + (rest.length ? 1 : 0); // any unlisted script counts as extra
}

// Deterministic length: code points, combining marks excluded.
// Do NOT use Intl.Segmenter: grapheme rules differ between Unicode versions.
export const length = (t) => [...t.replace(/\p{M}/gu, '')].length;

const isPrime = (n) => {
  if (n < 2) return false;
  for (let i = 2; i * i <= n; i++) if (n % i === 0) return false;
  return true;
};

export function roman(n) {
  const map = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'],
    [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
  let out = '';
  for (const [v, s] of map) while (n >= v) { out += s; n -= v; }
  return out;
}

export function zodiac(d) {
  const md = (d.getMonth() + 1) * 100 + d.getDate();
  // [last day (MMDD), sign]
  const table = [[119, '♑'], [218, '♒'], [320, '♓'], [419, '♈'], [520, '♉'], [620, '♊'],
    [722, '♋'], [822, '♌'], [922, '♍'], [1022, '♎'], [1121, '♏'], [1221, '♐'], [1231, '♑']];
  return table.find(([end]) => md <= end)[1];
}

export const MORSE = { a: '.-', i: '..', k: '-.-', m: '--', n: '-.', o: '---', r: '.-.', s: '...', t: '-', u: '..-' };
export const BRAILLE = { a: '⠁', b: '⠃', c: '⠉', d: '⠙', e: '⠑', f: '⠋', g: '⠛', h: '⠓', i: '⠊', j: '⠚' };
export const HAN = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };

const block = (from, to, script) => {
  const re = new RegExp(`(?=\\p{Script=${script}})\\p{L}`, 'u');
  return Array.from({ length: to - from + 1 }, (_, i) => String.fromCodePoint(from + i)).filter((c) => re.test(c) && c.normalize('NFC') === c);
};
export const GLYPHS = {
  hiragana: block(0x3042, 0x3093, 'Hiragana'), tibetan: block(0x0f40, 0x0f68, 'Tibetan'),
  canadian: block(0x1403, 0x14bb, 'Canadian_Aboriginal'), rune: block(0x16a0, 0x16ea, 'Runic'),
  cuneiform: block(0x12000, 0x120c7, 'Cuneiform'), hiero: block(0x13000, 0x130c7, 'Egyptian_Hieroglyphs'),
};

const latinBase = (t) => (t.match(/\p{Script=Latin}/gu) ?? [])
  .map((c) => c.normalize('NFD')[0].toLowerCase());
const count = (t, re) => (t.match(re) ?? []).length;
const digits = (t) => (t.match(/[0-9]/g) ?? []).map(Number);
const script = (name) => new RegExp(`\\p{Script=${name}}`, 'u');

// Highlighting: a rule may list the exact characters that break it, as [start, end)
// UTF-16 offsets into the NFC text. Only the UI uses this; checks never do.
const spans = (t, re) => [...t.matchAll(re)].map((m) => [m.index, m.index + m[0].length]);
/** Latin letters (with their combining marks) whose lowercase base letter satisfies `bad`. */
const latinSpans = (t, bad) => spans(t, /\p{Script=Latin}\p{M}*/gu)
  .filter(([from, to]) => bad(t.slice(from, to).normalize('NFD')[0].toLowerCase()));
const yearSpans = (t, year) => {
  const out = [];
  for (let i = t.indexOf(year); i !== -1; i = t.indexOf(year, i + year.length)) out.push([i, i + year.length]);
  return out;
};
const inside = ([from], ranges) => ranges.some(([a, b]) => from >= a && from < b);
/** Offset where the (n+1)th counted character starts (marks are not counted), or t.length. */
const surplusFrom = (t, n) => {
  let seen = 0;
  let i = 0;
  for (const c of t) {
    if (!/\p{M}/u.test(c)) {
      if (seen === n) return i;
      seen++;
    }
    i += c.length;
  }
  return t.length;
};
/** Same-length stand-in for the Roman year that can never form a triple. */
const maskYear = (t, year) => t.replaceAll(year, (m) => [...m].map((_, i) => (i % 2 ? '\u0002' : '\u0001')).join(''));

const hasPalindrome = (t, scriptName, size) => {
  const runs = t.toLowerCase().match(new RegExp(`(?:\\p{Script=${scriptName}}\\p{M}*)+`, 'gu')) ?? [];
  return runs.some((run) => {
    const c = [...run.replace(/\p{M}/gu, '')];
    return c.some((_, i) => {
      const part = c.slice(i, i + size);
      return part.length === size && new Set(part).size > 1 && part.join('') === [...part].reverse().join('');
    });
  });
};

/** Flag emoji for a two-letter region code (two regional indicator symbols). */
const flagOf = (code) => (/^[A-Z]{2}$/.test(code)
  ? String.fromCodePoint(...[...code].map((ch) => 0x1F1E6 + ch.charCodeAt(0) - 65)) : '');

/** A hint shown next to an option. It never contains the spelling. { text, flag? } or null. */
export const hintFor = (kind, n, code, continent) => {
  if (kind === 'month') return { text: `month ${n} of 12` };
  if (kind === 'day') return { text: `weekday ${n} of 7, Monday is 1` };
  if (kind === 'place') return { text: continent ?? 'country or region', flag: flagOf(code) };
  return null;
};

/**
 * Candidates for the audio word (rule 78): a spelling from the CLDR lists that is plain
 * letters in a writing system the game counts. Latin, Greek and Han are left out (they
 * feed the "e", Greek-count and Chinese-numeral rules), and so are digits and punctuation.
 */
const AUDIO_POOL = Object.entries(WORDS).flatMap(([id, { locale, name, words }]) => words.flatMap(({ l, f }) => f
  .filter((s) => /^[\p{L}\p{M}]{3,8}$/u.test(s) && s === s.normalize('NFC')
    && ![...s].some((c) => /\p{Script=Latin}|\p{Script=Greek}|\p{Script=Han}/u.test(c))
    && [...s].every((c) => SCRIPTS.some((sc) => new RegExp(`\\p{Script=${sc}}`, 'u').test(c))))
  .slice(0, 1)
  .map((s) => ({ id, locale, language: name, label: l, f: s }))));

const cache = new Map();

/** The rules of the puzzle for a calendar date (see gameDate). */
export function rulesFor(date) {
  const day = dateKey(date);
  if (cache.has(day)) return cache.get(day);

  const random = (id) => seeded(`babel:${day}:${id}`);
  const between = (id, lo, hi) => lo + Math.floor(random(id)() * (hi - lo + 1));

  // r(id, act, text, check, breaker, marks?)
  const r = (id, act, text, check, breaker = false, marks) => ({ id, act, text, check, breaker, marks });

  /** A rule with options: any one of them passes. Options also identify reused answers. */
  const choice = (id, act, intro, options) => ({
    id, act, intro, options, breaker: false,
    text: `${intro} ${options.map((o) => o.label).join(' · ')}`,
    check: (t) => options.some((o) => o.present(t)),
  });

  const word = (id, act) => {
    const { name, locale, signature, words } = WORDS[id];
    const latin = /[a-z]/.test(words[0].f[0].normalize('NFD')[0]);
    const options = sample(random(id), words, CHOICES).map(({ l: label, f: forms, k, n, c, g }) => ({
      label,
      forms,
      hint: hintFor(k, n, c, g),
      // Capitals are accepted here; the later "no capitals" rule handles them.
      present: (t) => forms.some((f) => (latin ? t.toLocaleLowerCase(locale) : t).includes(f)),
    }));
    const hint = signature ? ` (these words use ${[...signature].join(' ')})` : '';
    return choice(id, act, `Write one of these in ${name}${hint}:`, options);
  };

  const glyph = (id, act, intro, list = GLYPHS[id], n = CHOICES) => choice(id, act, intro,
    sample(random(id), list, n).map((g) => ({ label: g, forms: [g], present: (t) => t.includes(g) })));

  const letters = (id, table) => sample(random(id), Object.keys(table), 3);
  const morse = letters('morse', MORSE);
  const braille = letters('braille', BRAILLE);
  const hanSum = between('han-sum', 15, 30);
  const digitSum = between('digit-sum', 19, 31);
  const maxA = between('max-a', 15, 19);
  const hebrewSize = between('he-pal', 3, 4);
  const latinSize = between('latin-pal', 0, 1) ? 5 : 3;
  const animals = sample(random('animals'), ANIMALS, 5);
  const currencies = between('currency', 2, 4);
  const sign = zodiac(date);
  const year = roman(date.getFullYear());
  const pieces = Array.from({ length: 12 }, (_, i) => String.fromCodePoint(0x2654 + i));

  const rules = [
    word('es', 1),
    r('question', 1, 'Wrap a question in ¿ ?', (t) => /¿[^¿?]+\?/u.test(t)),
    word('de', 1),
    r('no-space', 1, 'Must not contain any spaces', (t) => !/\s/u.test(t), true,
      (t) => spans(t, /\s/gu)),
    word('pl', 1),
    word('hr', 1),

    word('el', 2),
    word('ru', 2),
    word('ar', 2),
    word('he', 2),
    word('ko', 2),
    r('no-e', 2, 'Must not contain the Latin letter "e", accented forms included', (t) => !latinBase(t).includes('e'), true,
      (t) => latinSpans(t, (c) => c === 'e')),
    word('eo', 2),
    glyph('hiragana', 2, 'Include one of these hiragana:'),
    word('ja', 2),
    word('hi', 2),
    r('no-bdpq', 2, 'Must not contain b, d, p or q', (t) => !latinBase(t).some((c) => 'bdpq'.includes(c)), true,
      (t) => latinSpans(t, (c) => 'bdpq'.includes(c))),

    word('tr', 3),
    word('is', 3),
    r('han-sum', 3, `Include Chinese numerals (一 to 十) that add up to exactly ${hanSum}`, (t) => [...t].reduce((s, c) => s + (HAN[c] ?? 0), 0) === hanSum),
    word('zh', 3),
    r('morse', 3, `Write the letters ${morse.join(' ').toUpperCase()} in Morse code, without gaps`, (t) => t.includes(morse.map((c) => MORSE[c]).join(''))),
    r('punct', 3, 'The only punctuation allowed is: ¿ ? . -', (t) => (t.match(/\p{P}/gu) ?? []).every((c) => '¿?.-'.includes(c)), true,
      (t) => spans(t, /\p{P}/gu).filter(([a, b]) => !'¿?.-'.includes(t.slice(a, b)))),
    glyph('rune', 3, 'Include one of these runes:'),
    r('he-pal', 3, `Include a Hebrew palindrome of ${hebrewSize} letters`, (t) => hasPalindrome(t, 'Hebrew', hebrewSize)),
    r('latin-pal', 3, `Include a palindrome of ${latinSize} Latin letters (not all the same)`, (t) => hasPalindrome(t, 'Latin', latinSize)),
    r('year', 3, 'Write the current year in Roman numerals', (t) => t.includes(year)),
    r('caps', 3, 'No capital Latin letters, except in the Roman year', (t) => !/(?=\p{Script=Latin})\p{Lu}/u.test(t.replaceAll(year, '')), true,
      (t) => spans(t, /(?=\p{Script=Latin})\p{Lu}/gu).filter((m) => !inside(m, yearSpans(t, year)))),

    r('digit-sum', 4, `All digits must add up to ${digitSum}`, (t) => digits(t).reduce((a, b) => a + b, 0) === digitSum),
    r('odd', 4, 'Only odd digits are allowed', (t) => digits(t).every((d) => d % 2 === 1), true,
      (t) => spans(t, /[02468]/g)),
    r('start', 4, 'Must start with a non-Latin character', (t) => t !== '' && !/^\p{Script=Latin}/u.test(t), true,
      (t) => spans(t, /^\p{Script=Latin}\p{M}*/gu)),
    r('end', 4, 'Must end with a non-Latin character', (t) => t !== '' && !/\p{Script=Latin}$/u.test(t), true,
      (t) => spans(t, /\p{Script=Latin}$/gu)),
    r('rtl', 4, 'Arabic, Hebrew and Syriac characters must outnumber Greek ones', (t) => count(t, /[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}]/gu) > count(t, new RegExp(script('Greek'), 'gu'))),
    r('max-a', 4, `No more than ${maxA} of the letter "a"`, (t) => count(t, /a/g) <= maxA, true,
      (t) => spans(t, /a/g).slice(maxA)),
    r('o-u', 4, 'More "o" than "u"', (t) => count(t, /o/g) > count(t, /u/g)),

    word('th', 5),
    word('ka', 5),
    word('hy', 5),
    word('am', 5),
    word('ta', 5),
    word('bn', 5),
    word('te', 5),
    word('kn', 5),
    word('ml', 5),
    word('syr', 5),
    word('gu', 5),
    word('pa', 5),
    word('si', 5),
    word('km', 5),
    word('lo', 5),
    word('my', 5),
    glyph('tibetan', 5, 'Include one of these Tibetan letters:'),
    word('zgh', 5),
    word('chr', 5),
    glyph('canadian', 5, 'Include one of these Canadian Aboriginal syllabics:'),
    glyph('cuneiform', 5, 'Include one of these cuneiform signs:'),
    glyph('hiero', 5, 'Include one of these Egyptian hieroglyphs:'),
    r('braille', 5, `Write the letters ${braille.join(' ').toUpperCase()} in Braille`, (t) => t.includes(braille.map((c) => BRAILLE[c]).join(''))),

    word('vi', 6),
    word('hu', 6),
    word('ro', 6),
    word('cs', 6),
    word('lt', 6),
    word('mt', 6),
    word('yo', 6),

    r('scripts', 7, 'Use exactly 34 writing systems (Braille counts, emoji do not)', (t) => countScripts(t) === 34),
    r('length', 7, `Length must be between ${MIN_LENGTH} and ${MAX_LENGTH} (combining marks not counted)`, (t) => length(t) >= MIN_LENGTH && length(t) <= MAX_LENGTH, true,
      // Too long: mark the surplus. Too short cannot be marked.
      (t) => (length(t) > MAX_LENGTH ? [[surplusFrom(t, MAX_LENGTH), t.length]] : [])),
    r('animals', 7, `Include three different animals from: ${animals.join(' ')}`, (t) => animals.filter((a) => t.includes(a)).length >= 3),
    r('zodiac', 7, `Include the zodiac sign of the puzzle date (${sign})`, (t) => t.includes(sign)),
    glyph('chess', 7, 'Include one of these chess pieces:', pieces),
    r('currency', 7, `Include ${currencies} different currency symbols`, (t) => new Set(t.match(/\p{Sc}/gu)).size >= currencies),
    r('triple', 7, 'No character three times in a row (Morse and the Roman year excepted)', (t) => !/([^.\-])\1\1/u.test(t.replaceAll(year, '|')), true,
      (t) => spans(maskYear(t, year), /([^.\-])\1\1/gu)),
    r('same-end', 7, 'End with the character you started with', (t) => t.length > 1 && [...t][0] === [...t].at(-1), true,
      (t) => (t.length > 1 && [...t][0] !== [...t].at(-1) ? [[t.length - [...t].at(-1).length, t.length]] : [])),
    r('prime', 7, 'The length must be a prime number', (t) => isPrime(length(t)), true),
  ];

  // Act 8, the chaos act. Rules 75-77 and 79 depend on what happens in the page (ctx, see
  // src/chaos.js). Without a ctx, as on the server, they pass: only the audio word is
  // a property of the text.
  const taken = new Set(rules.filter((x) => x.options).flatMap((x) => x.options.flatMap((o) => o.forms)));
  const secret = sample(random('audio'), AUDIO_POOL.filter((c) => !taken.has(c.f)), 1)[0];
  rules.push(
    r('fire', 8, 'Fire! A character burns and the flames spread every few seconds. Delete the burning characters to put it out, then repair what broke. Burned text can be restored.',
      (t, c) => !c || c.fire.state === 'out', true),
    r('ban', 8, 'One writing system is banned for 60 seconds. It must not appear in your text, and all other rules pause for that time.',
      (t, c) => !c || c.ban.state === 'done', true,
      (t, c) => (c?.ban.state === 'active' ? spans(t, new RegExp(`\\p{Script=${c.ban.script}}`, 'gu')) : [])),
    r('lock', 8, 'One character is locked: it cannot be moved or deleted.',
      (t, c) => !c || c.lock.state === 'skipped'
        || (c.lock.state === 'locked' && t.slice(c.lock.at, c.lock.at + c.lock.char.length) === c.lock.char)),
    { ...r('audio', 8, 'Listen to the word and add it to your text, written in its own script. Cannot listen? Use "Show the word".',
      (t) => t.includes(secret.f), true), word: secret },
    r('retype', 8, 'Retype your Act 1 words from memory. One mistake is allowed.',
      (t, c) => !c || c.retype.state === 'done'),
  );
  cache.set(day, rules);
  if (cache.size > 8) cache.delete(cache.keys().next().value);
  return rules;
}
