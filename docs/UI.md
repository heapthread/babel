# UI rules

## Feel
Old dictionary meets arcade: paper background, ink text, serif headings.
No purple gradients, no glassmorphism, no stock hero section.

## Layout
- Option order is shuffled per player; keep it that way (it spreads out picks).
- One centered column, max 40rem. Editor stays visible (sticky) while rules scroll.
- Broken rules on top, newest first. Passed rules collapse to one line after rule 15.
- Show "rule N of 79", current act and length at all times.

## Feedback
- Never rely on color alone: icon + color + text.
- Mark offending characters in the editor when a rule fails (wavy underline + tint).
  A rule opts in with a `marks(text)` function in src/rules.js; rules about missing
  things (length too short, counts) cannot mark anything.
- Rules with the skull mark can break earlier answers: announce that on reveal.
- No pop-ups that steal focus while typing.

## Input
- Paste and drop are blocked (src/guard.js), with a visible message. Because
  most players cannot type these scripts, the character keys must cover them all.
- Test swipe typing, dictation and IMEs: an insert over 12 characters is undone.
- Blocking paste hurts some assistive tools. Document this on the page.
- Do not run rewrites while an IME composition is active.
- Base direction is LTR; test cursor movement around Arabic, Hebrew and Syriac.

## Accessibility
- Full keyboard use, visible focus, 4.5:1 contrast, 44px touch targets.
- Respect prefers-reduced-motion. Chaos effects need a pause button.
- Screen readers hear only new, newly broken and newly passed rules (`#announce`,
  batched for 0.7 s). The rule lists themselves are not live regions.
- No flashing faster than 3 times per second.

## Editor (src/editor.js)
The real `<textarea>` sits on top of a same-sized layer that draws the highlights, so
typing, IME and RTL cursor movement stay native. The layer needs the same font, padding,
width and `scrollbar-gutter` as the textarea: change them together in styles.css.
The box is rewritten to NFC only outside IME composition.

## Keys
A drawer at the bottom (button "Keys" next to the progress line, Escape closes it).
Every rule with special characters has a "Keys" button that shows exactly those
characters. Search takes a writing system name or a code point (for example 1F419).

## Chaos act (rules 75-79, src/chaos.js)
Starts when rule 74 passes; each effect starts when its rule is revealed. All timers sit behind one
Pause button (state is saved paused on reload; hidden tabs do not count). Fire is a dashed box, never
colour alone. 75 fire: spreads every 4 s, delete the burning text; burned text is kept and can be restored.
76 ban: one writing system from the text for 60 s, other rules show "Paused"; restarts if still present.
77 lock: not first or last character; edits touching it are undone. 78 audio: speech synthesis of a CLDR
word plus "Show the word". 79 retype: words shown 10 s, text hidden, one mistake allowed.

## Language, stats, share card (M5)
- EN | DE switch top right (src/i18n.js); first visit follows the browser language, the choice is saved.
  Add a string to both languages: a test checks that German has every English key and the same placeholders.
  Rule texts and CLDR words are not translated.
- Stats (src/stats.js) are local only. The share card (src/share.js) shows day, rule count and length, never the text.
- The answers page loads 50 at a time ("Show older answers").
