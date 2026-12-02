'use strict';

/*
 * Dev-only tests, driven headlessly (see CLAUDE.md). Runs synchronously after Game.init()
 * and writes a report into <pre id="report">.
 */
const DT = 1 / 60;
const params = new URLSearchParams(location.search);

function report(text) {
  let pre = document.getElementById('report');
  if (!pre) {
    pre = document.createElement('pre');
    pre.id = 'report';
    pre.style.cssText = 'position:fixed;left:4px;top:4px;margin:0;color:#fff;background:rgba(0,0,0,.7);font:12px monospace';
    document.body.appendChild(pre);
  }
  pre.textContent = text;
}

window.addEventListener('error', (e) => report(`FAIL ${e.message} @ ${e.filename}:${e.lineno}`));

function checkFish() {
  for (const f of Game.fish) {
    if (![f.x, f.y, f.vx, f.vy, f.angle].every(Number.isFinite)) throw new Error(`NaN in ${f.key}`);
    if (f.x < -1 || f.x > W + 1 || f.y < 0 || f.y > H) throw new Error(`${f.key} escaped to ${f.x},${f.y}`);
  }
  for (const fd of Game.world.food) {
    if (![fd.x, fd.y].every(Number.isFinite)) throw new Error('NaN in food');
    for (const c of Game.world.rocks) {
      if (Math.hypot(fd.x - c.x, fd.y - c.y) < c.r) throw new Error(`food inside rock at ${fd.x},${fd.y}`);
    }
  }
}

function step() {
  Game.t += DT;
  Game.update(DT);
  checkFish();
}

function newGame(mode, speciesKey) {
  Game.mode = mode;
  Game.toStart();
  const pick = speciesKey ? Game.fish.find((f) => f.key === speciesKey) : null;
  if (pick) Game.start(pick);
  else Game.pickRandom();
  Player.keys.clear();
  Player.pointer.down = false;
}

// ---------------------------------------------------------------- smoke test

function selfTest() {
  let games = 0;
  for (const mode of Object.keys(MODES)) {
    Game.mode = mode;
    Game.toStart();
    for (let frame = 0; frame < 60 * 150; frame++) {
      if (Game.state === 'start') {
        Game.pickRandom();
        games++;
      } else if (Game.state === 'gameover') {
        Game.toStart();
      }
      if (frame % 90 === 0) {
        Player.keys.clear();
        Player.keys.add(Util.choice(Object.keys(MOVE_KEYS)));
      }
      if (frame === 600) Game.togglePause();
      if (frame === 660) Game.togglePause();
      step();
      if (frame % 30 === 0) Game.render();
    }
  }
  Player.keys.clear();
  Game.toStart();
  if (params.get('selftest') === 'play') Game.pickRandom();
  return `SELFTEST OK games=${games} fish=${Game.fish.length}`;
}

// ---------------------------------------------------------------- simulated playtest

/** Nearest predator that is awake, and its distance. */
function nearestThreat(p) {
  let best = null;
  let bd = Infinity;
  for (const q of Game.predators) {
    if (q.state === 'rest') continue;
    const d = Util.dist(p, q);
    if (d < bd) {
      bd = d;
      best = q;
    }
  }
  return { q: best, d: bd };
}

function wanderGoal(s) {
  if (!s.goal || s.goalTimer <= 0) {
    s.goal = Game.freeSpot();
    s.goalTimer = 2.5;
  }
  return s.goal;
}

/*
 * Each bot returns a point to "hold their finger on", or null for no input.
 * They only re-decide every REACTION seconds, roughly a child's reaction time.
 */
const REACTION = 0.35;
const BOTS = {
  // A kid who doesn't touch anything at all.
  idle: () => null,
  // A kid swimming about aimlessly, ignoring predators.
  wander: (p, s) => wanderGoal(s),
  // A kid who swims away from predators that come close, but never hides.
  flee: (p, s) => {
    const { q, d } = nearestThreat(p);
    if (q && d < 250) {
      const k = 160 / (d || 1);
      return { x: Util.clamp(p.x + (p.x - q.x) * k, 40, W - 40), y: Util.clamp(p.y + (p.y - q.y) * k, 90, 610) };
    }
    return wanderGoal(s);
  },
  // A kid who has learned the game: hide when a predator is near, otherwise go for food.
  hider: (p, s) => {
    const { q, d } = nearestThreat(p);
    if (q && d < 320) {
      const plant = Game.world.nearestPlant(p.x, p.y);
      return { x: plant.cx, y: plant.cy };
    }
    let food = null;
    let fd = 450;
    for (const f of Game.world.food) {
      const dd = Math.hypot(f.x - p.x, f.y - p.y);
      if (dd < fd) {
        fd = dd;
        food = f;
      }
    }
    return food || wanderGoal(s);
  },
};

function playOne(mode, botName, cap, speciesKey) {
  newGame(mode, speciesKey);
  const bot = BOTS[botName];
  const species = Game.player.key;
  const s = { goal: null, goalTimer: 0 };
  let decide = 0;
  let hits = 0;
  let prevHealth = Game.health;
  let hiddenTime = 0;
  while (Game.state === 'playing' && Game.time < cap) {
    decide -= DT;
    s.goalTimer -= DT;
    if (decide <= 0) {
      decide = REACTION;
      const target = bot(Game.player, s);
      Player.pointer.down = !!target;
      if (target) {
        Player.pointer.x = target.x;
        Player.pointer.y = target.y;
      }
    }
    step();
    if (Game.health < prevHealth - 0.5) hits++;
    prevHealth = Game.health;
    if (Game.player && Game.player.hidden) hiddenTime += DT;
  }
  return { time: Game.time, score: Game.score, hits, survived: Game.state === 'playing', species, hiddenTime };
}

const avg = (xs) => xs.reduce((a, b) => a + b, 0) / (xs.length || 1);
const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2 : 0;
};

function playTest() {
  const games = Number(params.get('games')) || 5;
  const cap = Number(params.get('cap')) || 180;
  const lines = [`PLAYTEST games=${games} cap=${cap}s reaction=${REACTION}s`,
    'mode    bot     medianTime avgTime survived hits/min hidden%'];
  const bySpecies = {};
  for (const mode of Object.keys(MODES)) {
    for (const bot of Object.keys(BOTS)) {
      const rs = [];
      for (let i = 0; i < games; i++) {
        // Rotate through species so every fish gets tested.
        const r = playOne(mode, bot, cap, PREY_KEYS[i % PREY_KEYS.length]);
        rs.push(r);
        const key = `${mode}/${r.species}`;
        (bySpecies[key] = bySpecies[key] || []).push(r.time);
      }
      const times = rs.map((r) => r.time);
      const mins = avg(times) / 60;
      lines.push([
        mode.padEnd(7), bot.padEnd(7),
        median(times).toFixed(0).padStart(10), avg(times).toFixed(0).padStart(7),
        `${rs.filter((r) => r.survived).length}/${games}`.padStart(8),
        (avg(rs.map((r) => r.hits)) / (mins || 1)).toFixed(2).padStart(8),
        `${((100 * avg(rs.map((r) => r.hiddenTime))) / (avg(times) || 1)).toFixed(0)}%`.padStart(7),
      ].join(' '));
    }
  }
  lines.push('', 'avg survival by species (all bots):');
  for (const [k, v] of Object.entries(bySpecies)) lines.push(`  ${k.padEnd(22)} ${avg(v).toFixed(0)}s`);
  Player.pointer.down = false;
  Game.toStart();
  return lines.join('\n');
}

/** ?shot=hint | gameover | lowhealth: set up a scene to screenshot. */
function shot(kind) {
  newGame('easy', 'clownfish');
  for (let i = 0; i < 200; i++) step(); // let the start banner fade
  const p = Game.player;
  p.x = 560;
  p.y = 300;
  p.invuln = 0;
  Game.moved = true;
  if (kind === 'hint' || kind === 'lowhealth') {
    const q = Game.predators[0];
    q.x = 360;
    q.y = 300;
    q.angle = 0;
    q.state = 'chase';
    q.target = p;
    Game.updateHints(0);
    if (kind === 'lowhealth') Game.health = 20;
    Game.update = () => {}; // freeze the scene so the screenshot shows it
  } else if (kind === 'gameover') {
    Game.time = 83;
    Game.food = 4;
    Game.health = 0;
    Game.gameOver();
  }
  return `SHOT ${kind}`;
}

/** ?input: drive the game through real DOM events (pointer + keyboard), like a user would. */
function inputTest() {
  const c = Game.canvas;
  const r = c.getBoundingClientRect();
  const at = (x, y) => ({ clientX: r.left + (x * r.width) / W, clientY: r.top + (y * r.height) / H, pointerId: 1, bubbles: true });
  const key = (code) => window.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }));
  const keyUp = (code) => window.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true }));
  const log = [];
  const expect = (cond, msg) => {
    if (!cond) throw new Error(msg);
    log.push(`ok  ${msg}`);
  };

  Game.mode = 'easy';
  Game.toStart();
  const fish = Game.fish.find((f) => !f.predator && !f.hidden);
  c.dispatchEvent(new PointerEvent('pointerdown', at(fish.x, fish.y)));
  c.dispatchEvent(new PointerEvent('pointerup', at(fish.x, fish.y)));
  expect(Game.state === 'playing' && Game.player === fish, 'clicking a fish on the start screen starts the game as that fish');

  const x0 = Game.player.x;
  key('ArrowRight');
  for (let i = 0; i < 60; i++) step();
  keyUp('ArrowRight');
  expect(Game.player.x > x0 + 40, `arrow key moves the fish (${x0.toFixed(0)} -> ${Game.player.x.toFixed(0)})`);

  const p = Game.player;
  const tx = Util.clamp(p.x - 200, 60, W - 60);
  c.dispatchEvent(new PointerEvent('pointerdown', at(tx, p.y)));
  const x1 = p.x;
  for (let i = 0; i < 60; i++) step();
  c.dispatchEvent(new PointerEvent('pointerup', at(tx, p.y)));
  expect(p.x < x1 - 40, 'holding the pointer steers the fish toward it');

  key('KeyP');
  expect(Game.state === 'paused', 'P pauses');
  Game.render(); // builds the pause-screen buttons
  const resume = UI.buttons.find((b) => b.w === 260);
  c.dispatchEvent(new PointerEvent('pointerdown', at(resume.x + 10, resume.y + 10)));
  expect(Game.state === 'playing', 'clicking "Keep swimming!" resumes');

  Game.health = 0;
  Game.gameOver();
  key('Space');
  expect(Game.state === 'start', 'Space on the game-over screen goes back to the start screen');
  key('Space');
  expect(Game.state === 'playing', 'Space on the start screen starts with a random fish');
  return `INPUT OK\n${log.join('\n')}`;
}

window.addEventListener('load', () => {
  try {
    if (params.has('input')) report(inputTest());
    else if (params.has('shot')) report(shot(params.get('shot')));
    else if (params.has('playtest')) report(playTest());
    else report(selfTest());
  } catch (err) {
    report(`FAIL ${err && err.stack ? err.stack : err}`);
  }
});
