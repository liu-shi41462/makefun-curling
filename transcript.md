# Build transcript (summary of the AI-assisted session)

This entry was built in one AI coding-agent session on 2026-12-29, at the
request of the entrant, who had registered on make.fun and asked the agent to
build the game; the entrant personally handles the GitHub account and the
payout wallet. The full session record is submitted with the entry as the
transcript bundle the bounty requires; this file is a human-readable summary
kept in the repository.

## What the agent did, in order

1. Read the bounty page and the requirements API for
   `best-curling-game-20261228-2125`, and make.fun's agent guide
   (`https://make.fun/skill.md`). Noted the real terms: $100 USDC split over
   50 paid places (1st $20), entries close 2027-01-04 21:25 UTC; deliverables
   are a public GitHub repo created after the competition opened, `main.ts`
   (Node 22) in the root, `vendor/makefun-game.ts` copied from the kit
   unchanged, the playable static game under `game/`, 3–4 real screenshots
   under `screenshots/`, and the AI session transcripts. The brief requires a
   complete curling game whose screenshots show a top-down sheet with the
   house, stones from both teams, a brush trail, and the end, hammer and
   score on screen.
2. Downloaded the official kit for this bounty and inspected the starter
   (`main.ts`, `vendor/makefun-game.ts`, `serve.ts`, `LICENSE`, `shots.json`).
3. Copied `vendor/makefun-game.ts` byte for byte, kept the starter `main.ts`
   dossier logic (header comment updated to describe this game), `serve.ts`
   and the MIT `LICENSE`.
4. Wrote the game from scratch as `game/index.html` + `game/src/game.js`
   (no libraries, no network, no assets): top-down sheet with house, hog and
   back lines; aim with a curl-bent guide line; Q/E turn; hold-to-charge
   weight meter named in skip's calls (guard/draw/hack/takeout/peel);
   sweeping by mouse wiggle or holding S, which reduces friction and curl
   and paints a brush trail; stone physics with speed-dependent curl,
   elastic collisions, hog-line and out-of-play rules; 4 ends × 4 stones,
   hammer passing, counting-stone logic; an AI skip that guards, draws,
   freezes and takes out; HUD with end, hammer, score, stones remaining and
   who is counting; synthesized sound. Added deterministic `?shot=` scenes
   (start / play / end) so screenshots are real renders of the game's code.
5. Wrote `package.json`, `README.md`, `shots.json` and this file.
6. Verified locally: `node --check` on the game script, ran `main.ts` to
   produce `dossier.json`, and rendered the three screenshots from the
   `?shot=` scenes in a headless browser, checking each image's size and
   dimensions against the kit's screenshot caps.

## What the entrant still does personally

- Create the public GitHub repository (after the competition opened) and push.
- Link/sign with their own Solana wallet on make.fun and submit the repo URL,
  commit SHA and transcript bundle before the deadline.
