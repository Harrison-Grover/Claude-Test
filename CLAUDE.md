# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project: Fish Escape – 2D aquarium game for kids

Colourful fish of different species swim around an aquarium and evade predators. The player
takes control of one fish and must escape and hide from predator fish to survive.

Remote `origin` → `https://github.com/Harrison-Grover/Claude-Test.git`.

## Running and checking

- **Play:** open `index.html` in any browser. No build step, no dependencies, no installs.
- There is no build system, linter, or test suite. Node and Python are not installed on the dev
  machine, so use Edit/sed for file changes and headless Edge (below) for checks.
- Scripts are plain classic `<script>` tags, **not ES modules**, because ES modules are blocked
  on `file://` pages. Do not convert to `import`/`export` unless the game moves to a web server.
- Smoke test: open the page, press Space (plays as a random fish), check the browser console
  for errors. Headless check from Git Bash (Edge is installed with Windows):
  `"/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" --headless --disable-gpu --virtual-time-budget=5000 --dump-dom "file:///C:/Users/harri/Documents/Claude-Test/index.html?selftest"`
  – with `?selftest` the game simulates ~5 minutes of play in both modes (random steering, deaths,
  restarts, NaN/out-of-bounds checks) and writes `SELFTEST OK …` or the error into the page body
  (see `selfTest()` in `js/main.js`). Swap `--dump-dom` for `--window-size=1280,720
  --screenshot=<path>.png` to see a frame; `?selftest=play` leaves a game running for the shot.

## Architecture

Scripts load in this order (see `index.html`); each defines globals used by the later ones:

| File | Global(s) | Role |
|------|-----------|------|
| `js/util.js` | `Util`, `TAU` | Maths helpers (clamp, angle wrap, segment-vs-circle, rounded rects) |
| `js/fish.js` | `SPECIES`, `PREY_KEYS`, `PREDATOR_KEYS`, `Fish` | Species data table; `Fish` holds physics state and draws itself |
| `js/ai.js` | `AI` | Steering behaviours (wander, flock, flee, seek, edge/rock avoidance) and the predator state machine |
| `js/player.js` | `Player` | Keyboard (arrows/WASD) and pointer/touch input → steering for the player's fish |
| `js/aquarium.js` | `Aquarium` | The world: bounds, rocks, plants (hiding spots), bubbles, food flakes, particles, background drawing |
| `js/sound.js` | `Sound` | Web Audio synthesised effects and music (no audio files) |
| `js/ui.js` | `UI` | HUD, start/pause/game-over screens, canvas buttons, banners |
| `js/main.js` | `Game`, `MODES`, `W`, `H` | Game states, game loop, spawning, catches, scoring, input routing |

Key ideas that span files:

- **Coordinates:** everything uses a fixed logical 1280×720 world (`W`, `H`). `Game.resize()`
  scales the canvas to the window (and devicePixelRatio) with a single `setTransform`; pointer
  events are converted back with `Game.toWorld()`.
- **Frame flow (`Game.update`)**: aquarium update → recompute each prey's `hidden` flag →
  steering (Player for the player fish, `AI.prey` / `AI.predator` for the rest) adds acceleration
  to `fish.ax/ay` and sets `fish.maxSpeed` → `Fish.update` integrates, clamps speed, and calls
  `Aquarium.constrain` to keep fish in bounds and out of rocks.
- **Draw order (`Game.render`)**: background + rocks (pre-rendered to an offscreen canvas) → food →
  fish → plants (drawn *over* fish so hidden fish look tucked in) → overlays (player ring,
  predator `!`/`?`/`z` icons) → particles → UI.
- **Hiding:** plants are ellipse hide zones (`Aquarium.isHidden`). Hidden fish cannot be seen or
  caught. Rocks are solid and block line of sight (`Aquarium.blocksSight`). Predators also have a
  view cone, so getting behind them works too (`AI.canSee`).
- **Predator state machine** (`AI.predator`): `patrol` → `chase` (limited stamina) → `search`
  (goes to last seen spot when the target hides) → `patrol`; `rest` after a catch or when tired.
- **Catches are not gory:** a caught fish gets knocked away with a bubble burst and brief
  invulnerability; the predator then rests. The player loses health; game over at zero.
- **Difficulty:** `MODES` in `main.js` (easy/normal) scales predator speed, vision, stamina,
  damage, health regen while hidden, and how often extra predators join.
- **Game states:** `start` (aquarium runs, click a fish to become it) → `playing` ⇄ `paused` →
  `gameover` → `start`. Best score per mode is kept in `localStorage`.

## Environment

Development happens on Windows 11. Both PowerShell 5.1 and Git Bash are available; prefer
forward-slash paths in Bash and remember PowerShell 5.1 lacks `&&`/`||`.

---

# Game plan

## 1. Goal
Build a full 2D aquarium game where colourful fish of different species swim around
and evade predators. The player takes control of one fish and must escape and hide
from predator fish to survive.

## 2. Context
- **Audience:** Kids
- **Constraints:** Solo/small project, simple controls (arrow keys/WASD or touch),
  runs on a normal laptop, bright kid-friendly visuals, no gore.
- **Tech stack:** HTML5 Canvas + JavaScript, built with Claude Code.
  Runs in any browser – open `index.html` to play, no installs needed.

## 3. Scope
**In scope**
- Aquarium environment: background, water, plants/rocks to hide behind
- Multiple fish species with different colours, sizes and speeds
- Ambient fish AI: wandering/schooling behaviour
- Predator fish AI: hunt nearby fish, chase the player
- Prey AI: flee when a predator gets close
- Player control: select/take over a fish and steer it
- Health system: player loses health when caught, game over at zero
- Hiding: predators lose track of fish hidden in plants/rocks
- Basic UI: health bar, score/survival timer, start and game-over screens

**Out of scope (for now)**
- Multiplayer
- Online leaderboards
- 3D graphics
- In-app purchases or accounts

## 4. Steps
| # | Task | Status |
|---|------|--------|
| 1 | Set up project: `index.html`, canvas, and a basic game loop (`requestAnimationFrame`) | ✅ Done |
| 2 | Draw aquarium: background, boundaries, plants/rocks | ✅ Done |
| 3 | Create a basic fish that swims and turns smoothly | ✅ Done |
| 4 | Add multiple species (colour, size, speed variations) | ✅ Done |
| 5 | Add wandering/schooling AI for ambient fish | ✅ Done |
| 6 | Add predator fish with chase behaviour | ✅ Done |
| 7 | Add flee behaviour for prey fish | ✅ Done |
| 8 | Player control: take over a fish and steer it | ✅ Done |
| 9 | Health system and damage when caught | ✅ Done |
| 10 | Hiding spots that break predator line of sight | ✅ Done |
| 11 | UI: health bar, timer/score, start and game-over screens | ✅ Done |
| 12 | Sound effects and music | ✅ Done (synthesised with Web Audio) |
| 13 | Playtest with kids, tune difficulty | ☐ To do |
| 14 | Polish and release | ☐ To do |

## 5. Risks & Open Questions
- **Difficulty too hard for kids** → start predators slow, add easy/normal modes (done: `MODES`)
- **Fish AI looks robotic** → use steering behaviours (seek, flee, wander, flocking) (done)
- **Performance with many fish** → cap fish count, optimise collision checks
  (~24 prey + up to 4 predators; O(n²) neighbour checks are fine at this size)
- ~~Can the player switch fish mid-game?~~ → decided: pick one at the start (see log)
- ~~Can the player fish grow, or eat smaller fish?~~ → decided: no (see log)

## 6. Definition of Done
- [x] At least 4 prey species and 2 predator species swimming on screen (5 prey, 2 predators)
- [x] Player can take control of a fish and escape predators using hiding spots
- [ ] Health, game over and restart all work without bugs (implemented; needs playtesting)
- [ ] A child can understand and play it without instructions (needs playtesting with kids)

## 7. Notes / Decisions Log
- 2026-12-01 – Project defined: 2D aquarium escape game for kids.
- 2026-12-01 – Tech stack chosen: HTML5 Canvas + JavaScript, built with Claude Code
  (no installs, runs in browser, easy to share).
- 2026-12-01 – Player picks a fish once, on the start screen (click/tap a fish, or Space for a
  random one). No switching mid-game – keeps it simple for kids.
- 2026-12-01 – Player fish does not grow or eat other fish (keeps it non-violent). Instead, food
  flakes sink from the surface and give +10 points, so hiding forever isn't the best strategy.
- 2026-12-01 – Catches are non-gory: the caught fish is bumped away with a bubble burst and the
  predator rests. Score = seconds survived + 10 per food flake.
- 2026-12-01 – Added `js/util.js`, `js/aquarium.js` and `js/sound.js` alongside the planned files
  to keep world/environment and audio code out of `main.js`.
