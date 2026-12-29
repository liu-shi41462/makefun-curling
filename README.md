![make.fun](https://make.fun/badge/best-curling-game-20261228-2125.svg) ![rank](https://make.fun/badge/best-curling-game-20261228-2125/liu-shi41462/makefun-curling/rank.svg) ![reward](https://make.fun/badge/best-curling-game-20261228-2125/liu-shi41462/makefun-curling/reward.svg)

https://make.fun/bounty/best-curling-game-20261228-2125

# House Call — a curling game

An original, complete curling game that plays offline in a desktop browser from
its own static files. Entry for the make.fun bounty
**"Make the best curling game"** (`best-curling-game-20261228-2125`).

You (crimson) skip against the house (amber) over **4 ends, 4 stones each**.
Closest stone to the button counts; only one team scores per end, and the
hammer (last stone) passes to the team that didn't score.

## How to play

- **Aim** with the mouse. The dashed line shows the delivery line and bends
  with the stone's turn.
- **Q / E** set the turn (in-turn / out-turn). A curling stone drifts sideways
  as it slows — more drift the slower it gets.
- **Hold SPACE (or the mouse)** to charge the weight, **release** to deliver.
  The meter names the weight as a skip would call it: guard, draw, hack,
  takeout, peel. The white tick marks draw weight.
- **Sweep** while your stone slides — wiggle the mouse or hold **S**. Sweeping
  melts the pebble: the stone runs farther and straighter, and leaves a brush
  trail on the ice. Sweep hard enough and the call goes up: *HARD! HARD!*
- Stones collide with real momentum: takeouts, raises, freezes and guards all
  work. Stones that stop short of the hog line untouched are removed; stones
  through the back line or into the boards are out.
- The house skip reads the house: it guards, draws, freezes and takes out,
  and tightens up on the last stone.

The HUD always shows the end, who holds the hammer, the score, stones
remaining, and who is counting.

## Run it

```sh
node serve.ts          # then open http://localhost:8080
```

Or open `game/index.html` directly in a desktop browser — no build step, no
libraries, no network requests, no assets. Sound is synthesized in code.

Handing in (Node 22.18+):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` copies `game/` and `screenshots/` to the output and writes
`dossier.json` with the vendored make.fun library (`vendor/makefun-game.ts`,
copied from the kit unchanged).

## Layout

- `main.ts` — entry program: copies the game and screenshots out, writes the dossier.
- `vendor/makefun-game.ts` — the kit's library, byte for byte as shipped.
- `game/index.html`, `game/src/game.js` — the whole game (canvas, physics, AI, HUD, sound).
- `screenshots/` — 3 real renders of the game (`?shot=start|play|end&seed=7`, see `shots.json`).
- `serve.ts` — tiny static server for local play-testing.
- `transcript.md` — how this entry was built with an AI coding agent.

## License

MIT — see `LICENSE`.
