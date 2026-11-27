# Backend: used answers (Supabase)

Project details: docs/SERVICES.md. The `claim` function and both migrations were deployed 2026-11-27 with the owner's go-ahead; migration 3 (rate-limit lock) is not applied yet.

## Why Supabase
Wins must be checked on a server. Cloud Functions for Firebase needs the Blaze
billing plan; Supabase has Edge Functions and Postgres on its Free plan.
Free projects pause after about a week of low activity (checked 2026-11-27).

## Daily puzzle
- `rulesFor(date)` (src/rules.js) draws options and numbers from a seeded random
  generator, so browser and server agree. The date is the Berlin calendar date.
- A claim names its puzzle date. Today's and yesterday's puzzles are accepted.
- Old answers fail on later days because the options differ.

## Reuse check (src/similarity.js)
- For every "one of these" rule the server records WHICH options the text contains.
- A new answer must share no option with a used one in at least `MIN_DIFFERENT`
  (10) of those rules, compared against every answer of the same puzzle date,
  hidden ones included. A rule the new text leaves unanswered counts as different.
- Order, padding, digits and invisible characters do not matter.

## Function and table
- `answers` table: anyone reads visible rows, only the `claim` function writes.
- `claim` re-runs all 79 rules on the server (rules 75-77 and 79 need page state and pass there; only the
  audio word of rule 78 is checked), then does the reuse check.
- A database lock makes two simultaneous claims safe.
- `{ "text": "...", "day": "YYYY-MM-DD", "dryRun": true }` only checks for reuse.

## Setup (already run 2026-11-27; re-run only with the owner's go-ahead)
    npx supabase login
    npx supabase link --project-ref tqwwivuptrufmqklhvba
    npm run sync
    npx supabase db push
    npx supabase secrets set ALLOWED_ORIGINS=https://YOUR-DOMAIN
    npx supabase functions deploy claim
Check in Settings > API Keys that the secret key is named `default`. Put the URL
and PUBLISHABLE key into src/config.js. Then win once and try the same text in a
second browser: it must be refused.

## Abuse protection (src/abuse.js, migration 20261127000002)
- `claim` first runs `gate`: per-visitor rate limit through `rate_hit` (real claims and challenges 10 per
  hour, dry-run checks 300 per hour; the key is an HMAC of the address, rows are deleted after 2 hours).
- A real claim needs a proof: `{action:'challenge'}` returns a signed challenge (HMAC with the secret key,
  valid 5 minutes); the browser finds a counter so that SHA-256(salt.ts.hash(text).counter) has 15 zero bits.
  The proof fits one text only. Dry runs need none.
- CORS: only origins in the function secret `ALLOWED_ORIGINS` (comma separated). A request naming any
  other origin gets 403; calls without an origin (scripts) still face the rate limit and proof of work.
- Replies: 429 `rate`, 403 `bot`, 403 `origin`.

## Moderation
Players can hide words inside valid answers, and the list is public. Reports arrive by email
(the "Report" link on answers.html, rules in terms.html; DSA Art. 16).

For every report:
1. Read it within a few days. Note date, answer id and reason.
2. If the answer breaks terms.html or the law, or a person asks to erase their data, remove it in the
   SQL editor. This keeps `picks` (all the reuse check needs, see src/claim.js) and deletes the text:

       update public.answers set hidden = true, text = '' where id = <id>;

   `hidden = true` alone only hides the text; it is still stored, which does not meet an erasure request.
3. Reply to the reporter with the decision and the reason (DSA Art. 17 asks for this where contact
   details exist; answers themselves are anonymous). Keep the email as the record.

## What this does NOT stop
- Dev tools, userscripts or auto-typers get around the paste block.
- Typing an AI answer by hand.
- Copying a listed answer and swapping `MIN_DIFFERENT` words for other options.
- Predicting future puzzles: the generator is public browser code.
- Solving by script: the same code makes it easy.
- Someone stuffing many options into one answer to crowd out others. The length
  limit keeps this small, but it is not blocked.
- Direct calls to the function: the server cannot know how text was entered.
- A patient bot: the rate limit (per salted hash of the address) and the proof of work only slow it down.
- The chaos act (fire, ban, lock, retype) is client-side only: skipping it is as easy as skipping the paste block.
