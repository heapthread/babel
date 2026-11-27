# Babel: instructions for Claude

Browser puzzle game: the player writes ONE text that must satisfy a growing list of
language and writing-system rules. Inspired by the genre of "password puzzle" games,
but with its own name, look and content. Do not copy another game's design or assets.

## Read first
1. docs/PLAN.md   (milestones)
2. docs/UI.md     (UI rules)
3. docs/BACKEND.md (database, anti-reuse, limits)
4. docs/TODO.md   (known problems)
5. docs/SERVICES.md (connected accounts)
6. src/rules.js   (the ONLY source of truth for rules; docs/RULES.md is generated)

## Commands
- `npm install`     once, for the word data
- `npm test`        rule and backend tests, including solvability of 800 days
- `npm run rules`   regenerate docs/RULES.md
- `npm run dev`     serve at http://localhost:8000 (needs Python 3)
- `npm run sync`    copy shared code into the Edge Function (after editing src/)
- `npm run fonts`   regenerate fonts/ from @fontsource (network; then docs/FONT-COVERAGE.md via tools/check-fonts.py)
- `npm run words`   regenerate src/words.js from Unicode CLDR (then `npm run sync`)

## Hard rules
- No deploy, no push, no change to Supabase, Vercel or GitHub without the owner's
  explicit go-ahead.
- Vanilla HTML/CSS/ES modules. No framework, no build step. Backend: Supabase only.
- Pasting into the game stays blocked. A win counts only after the server accepts it.
- The secret key lives only in Supabase. Never in src/ or the repo.
- Never edit an applied migration; add a new one.
- Normalize all input to NFC. Never use `Intl.Segmenter` for rule checks.
- Every rule change must keep `npm test` green. Update tests/build-answer.js if
  needed and never weaken a test just to make it pass.
- Rules must depend only on the puzzle date (same result in browser and server).
- No new rule without a reachable solution given all earlier restrictions.
- Never invent translations. Words come from CLDR via tools/gen-words.js
  (docs/WORDS.md). Never edit src/words.js by hand.
- Never edit fonts/ by hand (tools/gen-fonts.js). Keep editor and mirror on the same font stack.
- Render player text with `textContent`, never `innerHTML`.
- Work one milestone at a time and report what is untested.
