# Words

Source: Unicode CLDR 49.0.0 (npm `cldr-localenames-full`, `cldr-dates-full`):
month names, weekday names, territory names, common language names.
Licence: THIRD_PARTY.md.

`tools/gen-words.js` filters them (script, length, later restrictions, typeable)
and writes `src/words.js`. Never edit that file or add translations by hand.

Status: **taken from CLDR, not checked by native speakers.**

Generator filters (tools/gen-words.js): length, typeable, no obscure territories, no continents,
no Lithuanian language names, no spelling contained in another one or shared across languages of
one script. Extra accepted spellings: CLDR "variant" names and date forms. Hints per option come
from CLDR too (region code for the flag, territory containment for the continent).
`docs/WORDS-REVIEW.md` is generated for native speakers; `tools/word-exclude.json` takes their removals.

To remove a bad word, add it to `tools/word-exclude.json` or add a filter in the generator, run `npm run words`,
`npm run sync`, `npm test`. A changed list changes today's puzzle, so never
deploy a word change in the middle of a puzzle day that already has answers.

Tibetan and Inuktitut have no usable data here, so those scripts (and Hiragana,
Runic, Cuneiform, Egyptian) use "include one of these signs" rules.
