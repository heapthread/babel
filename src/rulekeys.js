// Which character keys help with a rule. No DOM.
import { HAN, BRAILLE, ANIMALS } from './rules.js';
import { SYMBOLS } from './keys.js';

const unique = (chars) => [...new Set(chars)];
const SIGNS = [...'♈♉♊♋♌♍♎♏♐♑♒♓'];

/**
 * Returns { title, chars } (an exact key list), { group } (open that writing system)
 * or null when the rule needs no special characters.
 */
export function ruleKeys(rule) {
  if (rule.options) {
    // Every character of every accepted spelling, so any option can be typed.
    const chars = unique(rule.options.flatMap((o) => o.forms.flatMap((f) => [...f])));
    return { title: 'Characters of these options', chars };
  }
  switch (rule.id) {
    case 'question': return { title: 'Question marks', chars: ['¿', '?'] };
    case 'punct': return { title: 'Allowed punctuation', chars: ['¿', '?', '.', '-'] };
    case 'morse': return { title: 'Morse signs', chars: ['.', '-'] };
    case 'han-sum': return { title: 'Chinese numerals', chars: Object.keys(HAN) };
    case 'braille': return { title: 'Braille letters', chars: Object.values(BRAILLE) };
    case 'year': return { title: 'Roman numerals', chars: [...'IVXLCDM'] };
    case 'zodiac': return { title: 'Zodiac signs', chars: SIGNS };
    case 'animals': return { title: 'Animals', chars: ANIMALS };
    case 'currency': return { title: 'Currency symbols', chars: SYMBOLS.filter((c) => /\p{Sc}/u.test(c)) };
    case 'audio': return { title: 'Characters of the word', chars: unique([...rule.word.f]) };
    case 'he-pal': return { group: 'Hebrew' };
    default: return null;
  }
}
