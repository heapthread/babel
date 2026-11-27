// Builds src/words.js from Unicode CLDR data. Never edit src/words.js by hand.
// Run: npm install && npm run words
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { baseChars, GROUPS } from '../src/keys.js';

// Corrections from native speakers: { "es": ["spelling to remove", ...] }. Removal only, never new words.
const EXCLUDE_URL = new URL('./word-exclude.json', import.meta.url);
const EXCLUDE = existsSync(EXCLUDE_URL) ? JSON.parse(readFileSync(EXCLUDE_URL, 'utf8')) : {};

const MODULES = new URL('../node_modules/', import.meta.url);
const read = (pkg, lang, file) => {
  const url = new URL(`${pkg}/main/${lang}/${file}.json`, MODULES);
  return existsSync(url) ? JSON.parse(readFileSync(url, 'utf8')).main[lang] : null;
};
const version = JSON.parse(readFileSync(new URL('cldr-localenames-full/package.json', MODULES))).version;

// rule id: [CLDR locale, English language name, script, signature letters]
// Signature letters are required only if enough words contain them (MIN_SIGNATURE).
export const LANGUAGES = {
  es: ['es', 'Spanish', 'Latin'], de: ['de', 'German', 'Latin', 'äöüß'], pl: ['pl', 'Polish', 'Latin', 'ąćłńóśźż'],
  hr: ['hr', 'Croatian', 'Latin', 'čćđšž'], eo: ['eo', 'Esperanto', 'Latin', 'ĉĝĥĵŝŭ'],
  tr: ['tr', 'Turkish', 'Latin', 'çğışöü'], is: ['is', 'Icelandic', 'Latin', 'áíóúýþðæö'],
  vi: ['vi', 'Vietnamese', 'Latin'], hu: ['hu', 'Hungarian', 'Latin', 'áíóúöőüű'],
  ro: ['ro', 'Romanian', 'Latin', 'șțăâî'], cs: ['cs', 'Czech', 'Latin', 'áíýúůčďňřšťžě'],
  lt: ['lt', 'Lithuanian', 'Latin', 'ūčšžįų'], mt: ['mt', 'Maltese', 'Latin', 'ħġżċ'], yo: ['yo', 'Yoruba', 'Latin', 'ọṣ'], el: ['el', 'Greek', 'Greek'], ru: ['ru', 'Russian', 'Cyrillic'], ar: ['ar', 'Arabic', 'Arabic'],
  he: ['he', 'Hebrew', 'Hebrew'], ko: ['ko', 'Korean', 'Hangul'], ja: ['ja', 'Japanese (katakana)', 'Katakana'],
  zh: ['zh', 'Chinese', 'Han'], hi: ['hi', 'Hindi', 'Devanagari'], th: ['th', 'Thai', 'Thai'],
  ka: ['ka', 'Georgian', 'Georgian'], hy: ['hy', 'Armenian', 'Armenian'], am: ['am', 'Amharic', 'Ethiopic'],
  ta: ['ta', 'Tamil', 'Tamil'], bn: ['bn', 'Bengali', 'Bengali'], te: ['te', 'Telugu', 'Telugu'],
  kn: ['kn', 'Kannada', 'Kannada'], ml: ['ml', 'Malayalam', 'Malayalam'], syr: ['syr', 'Syriac', 'Syriac'],
  gu: ['gu', 'Gujarati', 'Gujarati'], pa: ['pa', 'Punjabi', 'Gurmukhi'], si: ['si', 'Sinhala', 'Sinhala'],
  km: ['km', 'Khmer', 'Khmer'], lo: ['lo', 'Lao', 'Lao'], my: ['my', 'Burmese', 'Myanmar'],
  zgh: ['zgh', 'Tamazight (Tifinagh)', 'Tifinagh'], chr: ['chr', 'Cherokee', 'Cherokee'],
};
export const MAX_LENGTH = 7; // without combining marks
export const POOL = 60;
const MIN_SIGNATURE = 8;
const SKIP = new Set(['TW', 'PS', 'XK', 'EH', 'HK', 'MO', 'ZZ', 'CQ']);
// Dependencies, uninhabited islands and special codes: hard to look up, rarely known by name.
const OBSCURE = new Set(('AC AQ AS AW AX BL BM BQ BV CC CK CP CW CX DG EA EU EZ FK FO GF GG GI GL GP GS GU HM IC IM IO '
  + 'JE KY MF MP MQ MS NC NF NU PF PM PN PR RE SH SJ SX TA TC TF TK UM UN VG VI WF XA XB YT').split(' '));
// Languages whose CLDR language names are not dictionary forms (Lithuanian uses the genitive).
const NO_LANGUAGE_NAMES = new Set(['lt']);
const WEEKDAY = { mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6, sun: 7 };
const NUMERAL = /[一二三四五六七八九十]/;
// Only language names a player can reasonably look up.
const COMMON = new Set(('af am ar az bg bn ca cs cy da de el en eo es et eu fa fi fr ga gu he hi hr hu hy id is it '
  + 'ja ka kk km kn ko la lo lt lv mk ml mn mr ms mt my ne nl no pa pl pt ro ru si sk sl sq sr sv sw ta te th tl tr '
  + 'uk ur uz vi yi zh zu').split(' '));

const sections = (lang) => {
  const t = read('cldr-localenames-full', lang, 'territories')?.localeDisplayNames.territories ?? {};
  const g = read('cldr-localenames-full', lang, 'languages')?.localeDisplayNames.languages ?? {};
  const d = read('cldr-dates-full', lang, 'ca-gregorian')?.dates.calendars.gregorian;
  // Months and weekdays: the dictionary (stand-alone) form is the main one. The form
  // used inside dates (e.g. a genitive) is accepted as an alternative.
  return {
    month: d?.months['stand-alone'].wide ?? {}, day: d?.days['stand-alone'].wide ?? {}, place: t, language: g,
    inDates: { month: d?.months.format.wide ?? {}, day: d?.days.format.wide ?? {} },
  };
};
const english = sections('en');
// Region -> continent (CLDR territory containment), used only for the hint next to a country.
const containment = JSON.parse(readFileSync(new URL('cldr-core/supplemental/territoryContainment.json', MODULES), 'utf8'))
  .supplemental.territoryContainment;
const CONTINENTS = ['002', '019', '142', '150', '009'];
const parentOf = {};
for (const [parent, { _contains }] of Object.entries(containment)) for (const c of _contains) parentOf[c] ??= parent;
const continentOf = (code) => {
  for (let c = code, i = 0; c && i < 6; c = parentOf[c], i++) if (CONTINENTS.includes(c)) return english.place[c];
  return undefined;
};
const keys = new Set(GROUPS.flatMap(baseChars));
for (let c = 33; c < 127; c++) keys.add(String.fromCharCode(c));
const typeable = (w) => [...w].every((c) => keys.has(c)
  || (/[가-힣]/.test(c) && [...c.normalize('NFD')].every((j) => keys.has(j))));

function usable(word, script, letters) {
  const n = [...word.replace(/\p{M}/gu, '')].length;
  if (n < 2 || n > MAX_LENGTH || NUMERAL.test(word) || /\p{P}/u.test(word) || word.includes('་') || /(.)\1\1/u.test(word)) return false;
  if (!new RegExp(`^[\\p{Script=${script}}\\p{M}ー]+$`, 'u').test(word)) return false;
  if (script === 'Latin' && [...word].some((c) => 'ebdpq'.includes(c.normalize('NFD')[0]))) return false;
  if (letters && ![...letters].some((c) => word.includes(c))) return false;
  return script === 'Han' || typeable(word); // picker.js adds Han keys from the list
}

const isLatin = (script) => script === 'Latin';
const lower = (script, word, locale) => (isLatin(script) ? word.toLocaleLowerCase(locale) : word);

/** Every usable entry of one language. required: letters at least one of which each word must contain. */
function collect(id, required) {
  const [locale, , script] = LANGUAGES[id];
  const data = sections(locale);
  const pool = [];
  for (const kind of ['month', 'day', 'place', 'language']) {
    if (kind === 'language' && NO_LANGUAGE_NAMES.has(id)) continue;
    const found = new Map();
    for (const [rawKey, value] of Object.entries(data[kind])) {
      if (rawKey.includes('-alt-')) continue; // short forms such as "UK"
      const key = rawKey;
      const label = english[kind][key];
      if (!label || SKIP.has(key) || (kind === 'place' && (OBSCURE.has(key) || !/^[A-Z]{2}$/.test(key)))
        || (kind === 'language' && !COMMON.has(key))) continue;
      const word = lower(script, value.normalize('NFC'), locale);
      if (!usable(word, script, required) || EXCLUDE[id]?.includes(word)) continue;
      const entry = { l: `${label}${kind === 'language' ? ' (language)' : ''}`, k: kind, f: [word] };
      if (kind === 'month') entry.n = Number(key);
      if (kind === 'day') entry.n = WEEKDAY[key];
      if (kind === 'place') Object.assign(entry, { c: key, g: continentOf(key) });
      found.set(key, entry);
    }
    // Other spellings the dictionary source lists: the form used inside dates, and "variant" names.
    const extras = [...Object.entries(data.inDates[kind] ?? {}),
      ...Object.entries(data[kind]).filter(([k]) => k.endsWith('-alt-variant')).map(([k, v]) => [k.split('-alt-')[0], v])];
    for (const [key, value] of extras) {
      const word = lower(script, value.normalize('NFC'), locale);
      const entry = found.get(key);
      if (entry && usable(word, script) && !entry.f.includes(word) && !EXCLUDE[id]?.includes(word)) entry.f.push(word);
    }
    pool.push(...found.values());
  }
  // Same English label twice (e.g. a month and its short form) would confuse players.
  return [...new Map(pool.map((e) => [e.l, e])).values()];
}

const plain = Object.fromEntries(Object.keys(LANGUAGES).map((id) => [id, collect(id)]));
const signed = Object.fromEntries(Object.entries(LANGUAGES).filter(([, l]) => l[3]).map(([id, l]) => [id, collect(id, l[3])]));

// Whole-word problem: one typed word must not also satisfy another option. Inside a rule and across
// languages sharing a script, a spelling equal to or contained in another spelling is dropped
// (the shorter one; both when equal). Players write text with no spaces, so boundaries are not usable.
const dropped = { shared: 0, contained: 0 };
const drop = Object.fromEntries(Object.keys(LANGUAGES).map((id) => [id, new Set()]));
const bySript = Object.groupBy(Object.keys(LANGUAGES), (id) => LANGUAGES[id][2]);
for (const ids of Object.values(bySript)) {
  const size = Object.fromEntries(ids.map((id) => [id, plain[id].length]));
  const all = ids.flatMap((id) => plain[id].flatMap((e, ei) => e.f.map((f) => ({ id, ei, f }))));
  // A spelling several languages share stays in one of them: the one with the smallest pool.
  const holders = Map.groupBy(all, (x) => x.f);
  for (const [f, list] of holders) {
    const langs = [...new Set(list.map((x) => x.id))];
    if (langs.length < 2) continue;
    const keep = langs.sort((x, y) => size[x] - size[y] || x.localeCompare(y))[0];
    for (const id of langs) if (id !== keep) { drop[id].add(f); size[id]--; dropped.shared++; }
  }
  // A spelling inside another one (mali in somalia): the shorter one goes, so one word never passes two options.
  const left = all.filter((x) => !drop[x.id].has(x.f));
  for (const a of left) {
    for (const b of left) {
      if (a === b || (a.id === b.id && a.ei === b.ei) || a.f === b.f || !a.f.includes(b.f)) continue;
      drop[b.id].add(b.f); dropped.contained++;
    }
  }
}
const clean = (id, list) => list
  .map((e) => ({ ...e, f: e.f.filter((f) => !drop[id].has(f)) }))
  .filter((e) => e.f.length);

const out = {};
for (const [id, [locale, name, script, letters]] of Object.entries(LANGUAGES)) {
  const signedPool = letters ? clean(id, signed[id]) : [];
  const signature = signedPool.length >= MIN_SIGNATURE ? letters : undefined;
  if (letters && !signature) console.log(id, 'only', signedPool.length, 'words with', letters);
  const unique = (signature ? signedPool : clean(id, plain[id])).slice(0, POOL);
  if (unique.length < 8) throw new Error(`${id}: only ${unique.length} usable words`);
  out[id] = { name, locale, ...(signature && { signature }), words: unique };
  console.log(id.padEnd(4), unique.length, letters && !signature ? '(signature letters dropped)' : '');
}
console.log('spellings dropped for whole-word safety:', dropped);

writeFileSync(new URL('../src/words.js', import.meta.url),
  `// GENERATED by tools/gen-words.js from Unicode CLDR ${version}. Do not edit.\n`
  + '// Unicode License v3, see THIRD_PARTY.md. Entry: l label, f accepted spellings, k kind,\n'
  + '// n month or weekday number, c region code, g continent (hints that never show a spelling).\n'
  + `export const WORDS = {\n${Object.entries(out).map(([k, v]) => `  ${k}: ${JSON.stringify(v)},`).join('\n')}\n};\n`);

// A sheet for native speakers: spelling next to the English meaning. Corrections go to tools/word-exclude.json.
const sheet = Object.entries(out).map(([id, v]) => `## ${v.name} (${id})\n\nChecked by: ______  Date: ______\n\n`
  + '| English | Spelling |\n|---|---|\n'
  + v.words.map((e) => `| ${e.l} | ${e.f.join(', ')} |`).join('\n')).join('\n\n');
writeFileSync(new URL('../docs/WORDS-REVIEW.md', import.meta.url),
  '# Word review sheet\n\nGENERATED by `npm run words`. Do not edit. Source: Unicode CLDR, not yet checked by speakers.\n\n'
  + 'For each wrong, odd or too obscure spelling, add it to `tools/word-exclude.json` under the language id\n'
  + '(`{ "es": ["spelling"] }`), then run `npm run words`, `npm run sync`, `npm test`.\n'
  + 'Removing is the only correction allowed: no spelling is ever typed in by hand.\n\n' + sheet + '\n');
