// Character ranges for the on-screen keys. No DOM, no word lists.
import { SCRIPTS } from './scripts.js';

const RANGES = {
  Latin: [[0x41, 0x24f], [0x259, 0x259], [0x1e00, 0x1eff]], Greek: [[0x370, 0x3ff]],
  Cyrillic: [[0x400, 0x4ff]], Armenian: [[0x531, 0x58f]], Hebrew: [[0x591, 0x5f4]],
  Arabic: [[0x600, 0x6ff]], Syriac: [[0x700, 0x74f]], Devanagari: [[0x900, 0x97f]],
  Bengali: [[0x980, 0x9ff]], Gurmukhi: [[0xa00, 0xa7f]], Gujarati: [[0xa80, 0xaff]],
  Tamil: [[0xb80, 0xbff]], Telugu: [[0xc00, 0xc7f]], Kannada: [[0xc80, 0xcff]],
  Malayalam: [[0xd00, 0xd7f]], Sinhala: [[0xd80, 0xdff]], Thai: [[0xe00, 0xe7f]],
  Lao: [[0xe80, 0xeff]], Tibetan: [[0xf00, 0xfff]], Myanmar: [[0x1000, 0x109f]],
  Georgian: [[0x10d0, 0x10ff]],
  // Conjoining jamo: NFC joins them into syllables (ㅇ + ㅏ + ㄴ -> 안).
  Hangul: [[0x1100, 0x1112], [0x1161, 0x1175], [0x11a8, 0x11c2]],
  Ethiopic: [[0x1200, 0x137f]], Cherokee: [[0x13a0, 0x13ff]], Canadian_Aboriginal: [[0x1400, 0x167f]],
  Runic: [[0x16a0, 0x16ff]], Khmer: [[0x1780, 0x17ff]], Braille: [[0x2800, 0x28ff]],
  Tifinagh: [[0x2d30, 0x2d7f]], Hiragana: [[0x3041, 0x309f]], Katakana: [[0x30a0, 0x30ff]],
  // Whole blocks (signs, numbers, early dynastic): about 1,200 cuneiform and 1,070 hieroglyphs.
  Cuneiform: [[0x12000, 0x123ff], [0x12400, 0x1247f], [0x12480, 0x1254f]],
  Egyptian_Hieroglyphs: [[0x13000, 0x1342f], [0x13430, 0x1345f]],
};
const EXTRA = { Latin: ['ʻ'], Katakana: ['ー'], Han: [...'一二三四五六七八九十'] };
export const SYMBOLS = [...'¿?.-ʻ≠♈♉♊♋♌♍♎♏♐♑♒♓♔♕♖♗♘♙♚♛♜♝♞♟$€£¥₹₩₺₿🐙🦊🐝🐶🐱🐸🦉🐢'];
export const GROUPS = ['Symbols', ...SCRIPTS];

/** Block-based keys. picker.js adds characters needed by the word lists. */
export function baseChars(group) {
  if (group === 'Symbols') return SYMBOLS;
  const re = new RegExp(`\\p{Script=${group}}`, 'u');
  const out = [];
  for (const [from, to] of RANGES[group] ?? []) {
    for (let cp = from; cp <= to; cp++) {
      const c = String.fromCodePoint(cp);
      if (re.test(c)) out.push(c);
    }
  }
  return [...out, ...(EXTRA[group] ?? [])];
}
