# Connected services

**Do not deploy or push without the owner's explicit go-ahead.**
(Owner, 2026-11-27: "don't deploy, it's just so you can put it in the handoff folders".)

State recorded 2026-11-27. Re-check before acting.

| Service | What exists | State |
|---|---|---|
| GitHub | `heapthread/babel`, default branch `main` | **public**, pushed 2026-11-27 (without `tests/build-answer.js`, which is git-ignored on purpose) |
| Supabase | org `babel` (`rnhwjndmijzxtohwzarw`, free), project `babel`, ref `tqwwivuptrufmqklhvba`, eu-central-1 | both migrations applied 2026-11-27 |
| Vercel | team `veliqq's projects` (`veliqqs-projects`, `team_fZCg15J707frPFGmvBHUethq`) | no Babel project yet |

## Public client values
Safe in browser code. Now in `src/config.js`.

    SUPABASE_URL      https://tqwwivuptrufmqklhvba.supabase.co
    PUBLISHABLE_KEY   sb_publishable_s-BdVKnpJw_RMaKsK-8hsg_9RJ03DsH

The secret key is not recorded anywhere and must never be.

## Before the first push
Make the repository private. `tests/build-answer.js` is a working solver for every
daily puzzle.

## When the owner says go
0. privacy.html and imprint.html are filled in (2026-11-27). Have them read before publishing.
1. Backend: steps in docs/BACKEND.md (including the `ALLOWED_ORIGINS` secret).
2. Frontend: static site on Vercel, no build command, output directory = repo root.
   Keep `tests/`, `tools/`, `docs/` and `node_modules/` out of the served files
   (`.vercelignore`), then check that their URLs return 404.
