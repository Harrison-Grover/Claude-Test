'use strict';

// Logical world size. The canvas is scaled to fit the window; all game code uses these units.
const W = 1280;
const H = 720;

const MODES = {
  easy: {
    label: 'Easy', predSpeed: 0.7, stamina: 0.7, vision: 0.8, damage: 15,
    startPredators: 1, maxPredators: 3, addEvery: 40, regen: 5, playerBias: 0.85,
  },
  normal: {
    label: 'Normal', predSpeed: 0.88, stamina: 1.0, vision: 1.0, damage: 25,
    startPredators: 2, maxPredators: 4, addEvery: 30, regen: 3, playerBias: 0.6,
  },
};

// One is shown on the game-over screen. Keep them short enough to fit the panel.
const TIPS = [
  'Tip: See a red ! ? A predator is chasing you. Hide!',
  'Tip: Hiding in plants slowly heals you.',
  'Tip: Predators can\'t see through rocks.',
  'Tip: Predators can\'t see behind them!',
  'Tip: Predators get tired after a long chase.',
  'Tip: Each food flake is worth 10 points.',
];

const Game = {
  canvas: null,
  ctx: null,
  scale: 1,
  world: null,
  fish: [],
  predators: [],
  player: null,
  state: 'start', // start | playing | paused | gameover
  mode: 'easy',
  health: 100,
  time: 0,
  food: 0,
  newBest: false,
  nextPredatorAt: 0,
  shake: 0,
  hover: null,
  lastHideMsg: -10,
  // Teaching hints for first-time players (no reading of instructions needed).
  hideLessons: 3,      // show "Hide here!" while chased until the player has escaped this many times
  hideHint: null,      // plant to highlight this frame
  chasedTimer: 0,      // >0 shortly after being chased
  moved: false,        // has the player steered yet this game?
  foodHintShown: false,
  tip: '',
  lastT: 0,
  t: 0,

  get modeCfg() {
    return MODES[this.mode];
  },

  get score() {
    return Math.floor(this.time) + this.food * 10;
  },

  init() {
    this.canvas = document.getElementById('game');
    this.ctx = this.canvas.getContext('2d');
    this.world = new Aquarium(W, H);
    try {
      const m = localStorage.getItem('fishEscapeMode');
      if (MODES[m]) this.mode = m;
    } catch (e) { /* ignore */ }
    Player.init();
    this.bindInput();
    window.addEventListener('resize', () => this.resize());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.state === 'playing') this.pause();
    });
    this.resize();
    this.toStart();
    requestAnimationFrame((now) => {
      this.lastT = now;
      this.loop(now);
    });
  },

  resize() {
    const fit = Math.min(window.innerWidth / W, window.innerHeight / H) * 0.98;
    const cssW = Math.max(1, Math.floor(W * fit));
    const cssH = Math.max(1, Math.floor(H * fit));
    this.canvas.style.width = `${cssW}px`;
    this.canvas.style.height = `${cssH}px`;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(cssW * dpr);
    this.canvas.height = Math.round(cssH * dpr);
    this.scale = this.canvas.width / W;
    this.world.prerender(this.scale);
  },

  toWorld(e) {
    const r = this.canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) * W) / r.width, y: ((e.clientY - r.top) * H) / r.height };
  },

  bindInput() {
    const c = this.canvas;
    c.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      Sound.init();
      const p = this.toWorld(e);
      this.hover = p;
      if (UI.click(p.x, p.y)) return;
      if (this.state === 'start') {
        this.pickAt(p.x, p.y);
      } else if (this.state === 'playing') {
        if (c.setPointerCapture) c.setPointerCapture(e.pointerId);
        Player.pointerDown(p);
      }
    });
    c.addEventListener('pointermove', (e) => {
      const p = this.toWorld(e);
      this.hover = p;
      Player.pointerMove(p);
    });
    c.addEventListener('pointerup', () => Player.pointerUp());
    c.addEventListener('pointercancel', () => Player.pointerUp());
    c.addEventListener('pointerleave', (e) => {
      if (e.pointerType === 'mouse') this.hover = null;
    });
    c.addEventListener('contextmenu', (e) => e.preventDefault());

    window.addEventListener('keydown', (e) => {
      Sound.init();
      switch (e.code) {
        case 'Space':
        case 'Enter':
          e.preventDefault();
          if (e.repeat) break;
          if (this.state === 'start') this.pickRandom();
          else if (this.state === 'gameover') this.toStart();
          else if (this.state === 'paused') this.resume();
          break;
        case 'KeyP':
        case 'Escape':
          this.togglePause();
          break;
        case 'KeyM':
          Sound.toggleMute();
          break;
        case 'Digit1':
          this.setMode('easy');
          break;
        case 'Digit2':
          this.setMode('normal');
          break;
      }
    });
  },

  // ---------- setup & states ----------

  freeSpot() {
    const wd = this.world;
    for (let i = 0; i < 60; i++) {
      const x = Util.rand(80, W - 80);
      const y = Util.rand(wd.surfaceY + 60, wd.floorY - 60);
      if (wd.rocks.every((r) => Math.hypot(x - r.x, y - r.y) > r.r + 30)) return { x, y };
    }
    return { x: W / 2, y: 200 };
  },

  populate() {
    this.fish = [];
    this.predators = [];
    this.world.clearDynamic();
    for (const key of PREY_KEYS) {
      const sp = SPECIES[key];
      const anchor = this.freeSpot();
      const dir = Math.random() < 0.5 ? 0 : Math.PI;
      for (let i = 0; i < sp.count; i++) {
        // Strong schoolers start bunched together; others are scattered.
        const pos = sp.school >= 0.8
          ? { x: anchor.x + Util.rand(-40, 40), y: anchor.y + Util.rand(-30, 30) }
          : this.freeSpot();
        this.fish.push(new Fish(key, pos.x, pos.y, sp.school >= 0.8 ? dir : undefined));
      }
    }
    for (let i = 0; i < this.modeCfg.startPredators; i++) this.spawnPredator(false);
  },

  spawnPredator(announce) {
    const key = PREDATOR_KEYS[this.predators.length % PREDATOR_KEYS.length];
    // Enter on the side away from the player.
    const left = this.player ? this.player.x > W / 2 : Math.random() < 0.5;
    const p = new Fish(key, left ? 80 : W - 80, Util.rand(130, 260), left ? 0 : Math.PI);
    p.state = 'rest'; // a moment's grace before it starts hunting
    p.timer = announce ? 1.5 : Util.rand(0, 1);
    this.fish.push(p);
    this.predators = this.fish.filter((f) => f.predator);
    if (announce) {
      UI.showBanner(`A ${SPECIES[key].name} swam in! Watch out!`);
      Sound.spawn();
    }
  },

  toStart() {
    this.state = 'start';
    this.player = null;
    this.newBest = false;
    Player.reset();
    Sound.stopMusic();
    this.populate();
  },

  setMode(mode) {
    if (this.state !== 'start' || this.mode === mode || !MODES[mode]) return;
    this.mode = mode;
    try {
      localStorage.setItem('fishEscapeMode', mode);
    } catch (e) { /* ignore */ }
    this.populate();
  },

  fishAt(x, y) {
    let best = null;
    let bestD = Infinity;
    for (const f of this.fish) {
      if (f.predator) continue;
      const d = Math.hypot(f.x - x, f.y - y);
      if (d < f.radius + 28 && d < bestD) {
        best = f;
        bestD = d;
      }
    }
    return best;
  },

  pickAt(x, y) {
    const f = this.fishAt(x, y);
    if (f) this.start(f);
  },

  pickRandom() {
    const prey = this.fish.filter((f) => !f.predator && !f.hidden);
    if (prey.length) this.start(Util.choice(prey));
  },

  start(f) {
    f.isPlayer = true;
    f.invuln = 2;
    this.player = f;
    this.health = 100;
    this.time = 0;
    this.food = 0;
    this.newBest = false;
    this.moved = false;
    this.hideHint = null;
    this.chasedTimer = 0;
    this.nextPredatorAt = this.modeCfg.addEvery;
    this.world.clearDynamic();
    this.state = 'playing';
    UI.showBanner(`You're a ${f.sp.name}! Swim and hide!`, 2.5);
    Sound.start();
    Sound.startMusic();
  },

  pause() {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    Player.reset();
    Sound.stopMusic();
  },

  resume() {
    if (this.state !== 'paused') return;
    this.state = 'playing';
    Sound.startMusic();
  },

  togglePause() {
    if (this.state === 'playing') this.pause();
    else if (this.state === 'paused') this.resume();
  },

  bestFor(mode) {
    try {
      return Number(localStorage.getItem(`fishEscapeBest_${mode}`)) || 0;
    } catch (e) {
      return 0;
    }
  },

  gameOver() {
    this.state = 'gameover';
    this.player.isPlayer = false; // it goes back to being an ordinary fish
    this.hideHint = null;
    this.tip = Util.choice(TIPS);
    Player.reset();
    if (this.score > this.bestFor(this.mode)) {
      this.newBest = true;
      try {
        localStorage.setItem(`fishEscapeBest_${this.mode}`, String(this.score));
      } catch (e) { /* ignore */ }
    }
    Sound.stopMusic();
    Sound.gameOver();
  },

  /** Called by AI when a predator's mouth reaches a fish. No gore: the fish gets bumped away. */
  onCatch(pred, prey) {
    if (prey.invuln > 0 || prey.hidden) return;
    pred.state = 'rest';
    pred.timer = 3;
    pred.target = null;
    const dx = prey.x - pred.x;
    const dy = prey.y - pred.y;
    const d = Math.hypot(dx, dy) || 1;
    prey.vx = (dx / d) * 320;
    prey.vy = (dy / d) * 320;
    pred.vx *= 0.3;
    pred.vy *= 0.3;
    this.world.burst(prey.x, prey.y, 12);

    if (prey.isPlayer && this.state === 'playing') {
      this.health = Math.max(0, this.health - this.modeCfg.damage);
      prey.invuln = 1.6;
      this.shake = 0.3;
      this.world.addText(prey.x, prey.y - 30, 'Ouch!', '#ff4d6d', 30);
      Sound.hit();
      if (this.health <= 0) this.gameOver();
    } else {
      prey.scared = 2;
      prey.invuln = 1;
      this.world.addText(prey.x, prey.y - 20, 'Eek!', '#ffffff', 18);
      Sound.bump();
    }
  },

  // ---------- frame ----------

  update(dt) {
    const world = this.world;
    const playing = this.state === 'playing';
    const p = this.player;
    world.update(dt, this.t, playing);
    this.shake = Math.max(0, this.shake - dt);

    for (const f of this.fish) {
      if (f.predator) continue;
      f.wasHidden = f.hidden;
      f.hidden = world.isHidden(f);
    }
    if (playing && p.hidden && !p.wasHidden) {
      if (this.chasedTimer > 0 && this.hideLessons > 0) this.hideLessons--; // they've got it
      if (this.t - this.lastHideMsg > 1.5) {
        this.lastHideMsg = this.t;
        world.addText(p.x, p.y - 34, 'Hidden!', '#7cffb2', 24);
        Sound.hide();
      }
    }

    for (const f of this.fish) {
      if (playing && f === p) Player.steer(f);
      else if (f.predator) AI.predator(f, this, dt);
      else AI.prey(f, this, dt);
      if (f.sp.puffs) AI.updatePuff(f, this, dt);
    }
    for (const f of this.fish) f.update(dt, world);

    if (this.state === 'playing') {
      this.time += dt;
      this.updateHints(dt);
      if (p.hidden) this.health = Math.min(100, this.health + this.modeCfg.regen * dt);
      for (let i = world.food.length - 1; i >= 0; i--) {
        const fd = world.food[i];
        if (Math.hypot(fd.x - p.x, fd.y - p.y) < p.radius + 10) {
          world.food.splice(i, 1);
          this.food++;
          world.addText(fd.x, fd.y - 12, '+10', '#ffe66d', 22);
          Sound.food();
        }
      }
      if (this.time >= this.nextPredatorAt) {
        if (this.predators.length < this.modeCfg.maxPredators) this.spawnPredator(true);
        this.nextPredatorAt += this.modeCfg.addEvery;
      }
    }
  },

  updateHints(dt) {
    const p = this.player;
    if (Player.direction(p)) this.moved = true;
    const chased = this.predators.some((q) => q.state === 'chase' && q.target === p);
    this.chasedTimer = chased ? 1.5 : Math.max(0, this.chasedTimer - dt);
    this.hideHint = chased && !p.hidden && this.hideLessons > 0 ? this.world.nearestPlant(p.x, p.y) : null;
    if (!this.foodHintShown && this.world.food.length && this.time > 4 && !UI.banner) {
      this.foodHintShown = true;
      UI.showBanner('Yum! Swim to the food flakes for points!', 3.5);
    }
  },

  /** Pulsing outline of a plant's hiding zone with a bouncing "Hide here!" label. */
  drawHideHint(ctx, t) {
    const h = this.hideHint;
    if (!h) return;
    const pulse = 1 + Math.sin(t * 8) * 0.06;
    ctx.save();
    ctx.strokeStyle = '#7cffb2';
    ctx.lineWidth = 4;
    ctx.setLineDash([12, 8]);
    ctx.lineDashOffset = -t * 40;
    ctx.beginPath();
    ctx.ellipse(h.cx, h.cy, h.rx * pulse, h.ry * pulse, 0, 0, TAU);
    ctx.stroke();
    ctx.restore();
    UI.text(ctx, 'Hide here!', h.cx, h.cy + Math.sin(t * 6) * 5, 26, { fill: '#7cffb2', lineWidth: 6 });
  },

  render() {
    const ctx = this.ctx;
    const t = this.t;
    ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    if (this.shake > 0) ctx.translate(Util.rand(-1, 1) * this.shake * 20, Util.rand(-1, 1) * this.shake * 20);

    this.world.drawBack(ctx, t);
    this.world.drawFood(ctx, t);
    for (const f of this.fish) if (!f.predator && f !== this.player) f.draw(ctx, t);
    if (this.player) this.player.draw(ctx, t);
    for (const f of this.predators) f.draw(ctx, t);
    this.world.drawFront(ctx, t);
    if (this.state === 'playing') this.drawHideHint(ctx, t);
    for (const f of this.fish) f.drawOverlay(ctx, t);

    let pointer = false;
    if (this.state === 'start' && this.hover) {
      const f = this.fishAt(this.hover.x, this.hover.y);
      if (f) {
        pointer = true;
        ctx.save();
        ctx.strokeStyle = '#ffe66d';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.radius + 14, 0, TAU);
        ctx.stroke();
        ctx.restore();
        UI.text(ctx, f.sp.name, f.x, f.y - f.radius - 30, 22, { fill: '#ffe66d' });
      }
    }
    this.world.drawParticles(ctx);

    ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    UI.draw(ctx, this, t);
    if (UI.isOverButton(this.hover)) pointer = true;
    this.canvas.style.cursor = pointer ? 'pointer' : 'default';
  },

  loop(now) {
    const dt = Math.min(0.05, Math.max(0, (now - this.lastT) / 1000));
    this.lastT = now;
    if (this.state !== 'paused') {
      this.t += dt;
      this.update(dt);
    }
    UI.update(dt);
    this.render();
    requestAnimationFrame((n) => this.loop(n));
  },
};

// Start once the page has loaded. If 'load' already fired (e.g. the page was injected by an
// online HTML previewer), start straight away instead of waiting for an event that never comes.
if (document.readyState === 'complete') Game.init();
else window.addEventListener('load', () => Game.init());
