# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project: Fish Escape – 2D aquarium game for kids

Colourful fish of different species swim around an aquarium and evade predators. The player
takes control of one fish and must escape and hide from predator fish to survive.

Remote `origin` → `https://github.com/Harrison-Grover/Claude-Test.git`.

## Running and checking

- **Play (development):** open `index.html` in any browser. No dependencies, no installs.
- **Release build:** `tools/build.sh` (Git Bash) inlines `style.css` and `js/*.js` into the
  single shareable file `fish-escape.html`. Re-run it after every source change and commit the
  result; never edit `fish-escape.html` by hand.
- **Viewing on GitHub:** GitHub shows `.html` files as source code, not as a page. For ways to
  see the page rendered, see
  https://stackoverflow.com/questions/8446218/how-to-see-an-html-page-on-github-as-a-normal-rendered-html-page-to-see-preview
- **Tests** (Git Bash; they run `tools/test.html` in headless Edge, which ships with Windows):
  - `tools/run-tests.sh` – smoke test: ~5 simulated minutes per mode with random steering,
    deaths, restarts, pause, rendering, NaN/out-of-bounds checks. Prints `SELFTEST OK …` or `FAIL …`.
  - `tools/run-tests.sh "playtest&games=10&cap=300"` – simulated playtest (~15 s). Bot "kids"
    (`idle`, `wander`, `flee`, `hider` in `tools/test.js`) with a 0.35 s reaction time play every
    species; prints median survival, hits/min and time spent hidden per mode. Use it to check
    balance after changing `MODES`, species speeds or AI.
  - Screenshots: open `tools/test.html?shot=hint|gameover|lowhealth` with Edge
    `--headless --window-size=1280,720 --screenshot=<file>.png --virtual-time-budget=600`.
  - There is no linter. Node and Python are not installed, so use Edit/sed for file changes.
- Scripts are plain classic `<script>` tags, **not ES modules**, because ES modules are blocked
  on `file://` pages (and the build script expects `<script src>` tags). Keep it that way.
- No source file may contain the literal text `</script>` (it would break the inlined build).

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
| `js/main.js` | `Game`, `MODES`, `TIPS`, `W`, `H` | Game states, game loop, spawning, catches, scoring, input routing, teaching hints |
| `tools/` | – | Dev only, not shipped: `build.sh`, `run-tests.sh`, `test.html` + `test.js` (smoke test, bot playtest, screenshot scenes) |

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
- **Teaching hints** (`Game.updateHints`, drawn by `Game.drawHideHint` and `UI.drawHUD`): a
  "Hide here!" outline on the nearest plant while a predator chases the player (until they have
  escaped into a plant 3 times per session), a "how to swim" prompt if the player hasn't moved
  after 2 s, a one-time food banner, a red edge glow at low health, and a tip on game over.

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
  Runs in any browser – open `fish-escape.html` (or `index.html` in development) to play,
  no installs needed.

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
| 13 | Playtest with kids, tune difficulty | 🟡 Simulated playtest + tuning done; real playtest with kids still needed |
| 14 | Polish and release | ✅ Done: teaching hints, bug fixes, single-file `fish-escape.html` |

### Simulated playtest results (2026-12-02, 10 games per row, 5-minute cap)
Bots imitate kids with a 0.35 s reaction time (`tools/test.js`). Median survival:

| Bot (imitates…) | Easy | Normal |
|-----------------|------|--------|
| `idle` – doesn't touch anything | 300 s | 50 s |
| `wander` – swims around, ignores predators | 226 s | 38 s |
| `flee` – swims away, never hides | 300 s (10/10 survive) | 88 s |
| `hider` – hides when chased, otherwise eats food | 300 s (10/10) | 300 s (10/10) |

Easy is forgiving even for a child who ignores the predators; Normal requires learning to hide.
All five species are within ~15% of each other on Easy and within ~30% on Normal.

**Still to do with real children** (things a bot can't tell us): do they notice the "Hide here!"
hint and understand it, can they read the on-screen text (younger kids may not read), are the
touch controls comfortable on a tablet, is the music annoying, is Normal too stressful.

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
- [x] Health, game over and restart all work without bugs (verified by the automated smoke test
  and ~80 simulated games; two bugs found this way were fixed – see log)
- [ ] A child can understand and play it without instructions – teaching hints added so no
  instructions are needed, but this can only be ticked after watching real kids play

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
- 2026-12-02 – Simulated playtest (bots) used in place of a real one for now. Fixes it found:
  the player's pufferfish slowed down when it puffed up (made it the weakest fish), and predators
  hovered on an invulnerable fish and caught it the instant invulnerability ended (they now give up).
- 2026-12-02 – Tuning: Easy predator speed 0.75→0.7, stamina 0.8→0.7, damage 20→15;
  Normal predator speed 0.92→0.88.
- 2026-12-02 – Release format: one self-contained `fish-escape.html` (built by `tools/build.sh`)
  so it can be downloaded or emailed and opened with a double-click. Test code moved out of the
  game into `tools/`.
