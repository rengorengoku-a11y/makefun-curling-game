# POLISHED ICE: sweeping redraws the curl for every later stone — 144 ice cells remember every brush pass

[![make.fun · best-curling-game-20261228-2125](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/rengorengoku-a11y/makefun-curling-game/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/rengorengoku-a11y/makefun-curling-game/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)

A complete curling game from above — sheet, house, both teams' stones, brush
trail, end, hammer and score always on screen — with one twist that changes
every shot after the first:

**Every swept pass polishes a visible ice lane. The sheet is 144 ice cells
(18 × 8); sweeping polishes the cells under the brush, polish persists for
the whole match across all 6 ends, and a stone crossing polished ice curls
55% less and runs farther. Sweeping redraws the sheet for later shots — for
both teams.** The HUD counts polished cells live (82 / 144 in the cover
screenshot, lanes swept in ends 1–3 still glowing in end 4).

## The match

- 6 ends, 6 stones per team per end (72 stones a match), GOLD (you) vs TEAL (AI skip).
- Hammer throws last and passes to the team that did not score; a blank end keeps it.
- Scoring: only the team closest to the button scores, 1 per stone in the house
  beating the opponent's best.
- Hog-line rule, free guard zone for the first 4 stones, out-of-play removal.
- The AI reads the house and the polished lanes: take-out when you count,
  guard when it counts, draw otherwise — solved by simulating candidate shots
  on the real polish grid.
- Physics: friction, spin curl that grows as the stone slows, elastic-ish
  stone collisions for take-outs, sweeping that visibly straightens and
  extends the line while polishing the lane beneath the brush. Measured in
  Node against `physics.js`: a draw-weight stone bends 72px on rough ice and
  rests in the house; the same throw on fully polished ice bends 38px (53%)
  and runs ~184px farther.

## Controls

| Action | Input |
| --- | --- |
| Aim | Mouse, or ↑ / ↓ to nudge (dotted line is the simulated real path) |
| Curl | Q = out-turn, E = in-turn |
| Weight | Hold SPACE or mouse button, release to throw (guard / draw / take-out meter) |
| Sweep | Hold SPACE or mouse while sliding; brush follows the mouse |
| Pause / help / restart / mute | P / H / R / M |

Sound is synthesised WebAudio (stone clicks, brush scratch, score chime) — no
assets, no network, no build step. Open `game/index.html` in desktop Chrome
(or serve `game/` statically) and play.

## How the requirements are met

- `game/index.html` + `game/src/*.js`: static, offline, every file under
  `game/`, vanilla canvas, no libraries, no external fonts or requests.
- Source split one job per file: `config.js` (sheet, teams, 144-cell grid),
  `physics.js` (friction, curl, polish, collisions, scoring), `ai.js` (skip's
  draw/guard/take-out choices), `render.js` (sheet, house, stones, brush
  trail, HUD), `input.js` (keyboard + mouse), `audio.js` (WebAudio),
  `demo.js` (seeded screenshot scenes), `main.js` (match state machine).
- `screenshots/`: 4 real renders of the game's own code (headless Chrome,
  `?demo=cover|aim|sweep|score`), 1152 × 720, cover first.
- `main.ts` (Node 22) copies `game/` and `screenshots/` to `/output`
  (`MAKEFUN_OUTPUT_DIR` outside the grader) and writes `dossier.json` via
  `buildDossier` from `vendor/makefun-game.ts`, copied from the kit unchanged.
- MIT license at the root; original name, art and sounds throughout.
