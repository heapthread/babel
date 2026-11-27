# Known problems

## Words (docs/WORDS.md)
- Not checked by native speakers. docs/WORDS-REVIEW.md is the sheet to send them; their
  corrections go into tools/word-exclude.json (removal only).
- Only CLDR spellings are accepted (main name, the form used inside dates, "variant" names such
  as Czech Republic). Spellings without accents or other synonyms still fail: no dictionary source.
- Dependencies and special regions, and Lithuanian language names (genitive), are filtered out.
  Which territories count as obscure is a judgement call (OBSCURE in tools/gen-words.js).
- Options are still matched as substrings (players type without spaces). Instead the generator
  drops a spelling that another one contains, and keeps a spelling shared by several Latin-script
  languages in only one of them. Cost: smaller pools (es 34, de 17, vi 20, cs 8, yo 10). Fewer
  words per language means more shared picks, which the reuse check feels (see Reuse check).
- Hints: flag + continent for countries, "month n of 12", weekday number. Languages have none
  (label only). Windows shows flag emoji as two letters; the continent text still helps.
- de, pl, hr, eo, lt, mt, cs have too few words with special letters, so those are not
  required and some options look plain.

## Reuse check
- Honest players who favor short words share many picks. Simulated refusal chance
  per used answer: about 0% if half the picks are "shortest", about 2% at 70%,
  100% if everyone always takes the shortest. This grows with the number of answers.
- A copy with 10 swapped words is accepted.

## Rules
- "Hebrew palindrome" means letter sequence only.
- Braille is counted as a writing system by Unicode script property.
- Han numerals are simply added; positional forms like 二十 count as 2 + 10.
- Rules change at midnight Berlin time. A save older than yesterday keeps its
  text but starts the rule reveal again.

## M1 (UI), not yet checked
- Tested only in headless Chromium (desktop and 390 px wide). Not tested: real IMEs,
  swipe typing, dictation, Safari, Firefox, iOS, Android, screen readers, dark mode,
  Arabic/Hebrew/Syriac cursor movement by hand.
- Highlight layer assumes the textarea and the layer wrap identically. Fonts that
  fall back differently between the two should not happen (same font stack), but
  check on Safari. `scrollbar-gutter` needs Safari 18.2 or newer.
- "Passed rules collapse after rule 15" is read as: once more than 15 rules are
  revealed, every passed rule takes one line (tap to expand).
- Key search finds writing systems and code points only. There are no character
  names (no offline name data without a large file).
- Act names (src/acts.js) are placeholders for the owner to rename.

## Other
- Backend untested on real Supabase.

## M3 (fonts), not yet checked
- Tested only in headless Chromium on Linux. Not tested: Windows, Android, iOS, Safari, Firefox.
  No real-device check for missing-glyph boxes yet.
- Gaps in the shipped files (docs/FONT-COVERAGE.md): Han 17% (only the common ~18k characters; the rest
  falls back to a system font or shows a box), Egyptian Hieroglyphs 21% (extended and format controls),
  archaic Hiragana, Tamil Supplement, a few Syriac/Myanmar extensions, some Latin/Greek/Cyrillic extensions.
- Emoji are not shipped (they do not count as a writing system); they use the device's emoji font.
- Tibetan is Noto Serif Tibetan (no Sans on npm). Shared Han characters use the Simplified Chinese
  forms (SC is declared after JP); no per-language switching.
- Where Georgia is missing (e.g. Android, Linux), Latin text falls back to Noto Sans instead of a serif.
- Size: 9.4 MB in the repo (CJK slices are 8 MB of it); a visitor downloads only the slices used.
  No cache headers set; vercel.json (long cache for /fonts) belongs to M5 / deploy.
- The glyph check (tools/check-fonts.py) needs Python fonttools; tests only check declared ranges.

## M4 (chaos act), not yet checked
- Tested only in headless Chromium (desktop). Not tested: phone layout, touch selection of burning text,
  real IME, screen readers, Safari/Firefox. Whole run played by script, never by a person: the difficulty
  (4 s spread, 60 s ban, 10 s memory) is a guess and needs playtesting.
- Rule 78: no licensed audio clips exist. Speech synthesis depends on the device having a voice for the
  language (Korean, Thai, Georgian... often missing); "Show the word" is then the only way. Real clips
  would need licensed recordings and a file per word.
- Rule 79 hides the text with CSS only (transparent colour): screen readers and select-all still reach it,
  so "from memory" is weak for them. Retyping the full text (original plan) was not built.
- Ban: a player can delete a whole writing system and later have to retype it; repairing may be long.
- The lock can sit next to text that must change; edits that touch it are simply refused.
- Chaos is client-side; the server cannot verify rules 75-77 and 79.
- Restoring burned text puts it back where it was; after many edits the position is approximate.

## M5 (release), not yet checked
- Nothing run against real Supabase or Vercel: the `rate_hit` migration, the Edge Function changes
  (`gate`, CORS from `ALLOWED_ORIGINS`), the IP header names (`cf-connecting-ip`, `x-forwarded-for`) and
  the `Content-Range` count on the answers page (needs CORS to expose it; Supabase normally does) are
  untested. The function was only exercised through a local mock of the same code in Node and Chromium.
- Set the function secret `ALLOWED_ORIGINS` to the real site origin before the first deploy; with it empty,
  every browser call is refused. The CSP in vercel.json names the Supabase project URL.
- The bot check is proof of work: it makes mass claiming cost CPU, it does not stop a patient script or
  someone solving real puzzles. A phone may need around one second per claim. Limits (10 claims,
  300 checks per hour and connection) are guesses; connections behind one address (school, office) share them.
- German: only the interface. Rule texts (src/rules.js), option hints ("month n of 12") and word labels stay
  English. German strings were written by an AI and not read by a German speaker. Act names are placeholders.
- privacy.html and imprint.html are drafts with [BRACKETED] placeholders for operator, address, email,
  hosting, retention and authority. They need the owner's details and a legal read before publishing.
- Share card and stats were checked in headless Chromium only (a win was typed in with the chaos rules
  skipped by a test-only patch, because the chaos act cannot be scripted quickly). Not checked: the Web Share
  button on a phone, Safari canvas, fonts in the card (it uses Georgia or the browser serif).
- Stats are per browser; clearing site data deletes them. A win is recorded when the server accepts it.

## UI redo, not yet checked
- Checked in headless Chromium on Linux only (320, 375, 390, 1280 px; light and dark; EN and DE; keyboard tab order).
  Not checked: Safari, Firefox, iOS, Android, Windows, screen readers, 200% zoom by hand, forced-colours mode.
- On systems without Georgia (Android, Linux) the body and player text fall back to Noto Sans, as before.
- The scoreboard repeats #where for the eye and is aria-hidden; screen readers read the visually hidden #where.
- Not built: accessibility statement page, a separate contact page (contact is in the legal notice).
  terms.html lives in the unpushed legal-fix commit, so its footer link must be added when that lands.
- The privacy and legal pages keep one h1 per language (one is hidden at a time).
