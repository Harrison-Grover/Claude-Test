'use strict';

const MOVE_KEYS = {
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1],
};

/** Turns keyboard and pointer/touch input into steering for the player's fish. */
const Player = {
  keys: new Set(),
  pointer: { down: false, x: 0, y: 0 },

  init() {
    window.addEventListener('keydown', (e) => {
      if (MOVE_KEYS[e.code]) {
        this.keys.add(e.code);
        e.preventDefault();
      }
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.pointer.down = false;
    });
  },

  pointerDown(p) {
    this.pointer.down = true;
    this.pointer.x = p.x;
    this.pointer.y = p.y;
  },

  pointerMove(p) {
    if (!this.pointer.down) return;
    this.pointer.x = p.x;
    this.pointer.y = p.y;
  },

  pointerUp() {
    this.pointer.down = false;
  },

  /** Player fish are a bit quicker than their wild cousins, and closer together in speed. */
  speedFor(f) {
    return 120 + f.sp.speed * 0.4;
  },

  /** Unit direction plus strength k (0..1), or null when there is no input. */
  direction(f) {
    let dx = 0;
    let dy = 0;
    for (const code of this.keys) {
      dx += MOVE_KEYS[code][0];
      dy += MOVE_KEYS[code][1];
    }
    if (dx || dy) {
      const d = Math.hypot(dx, dy);
      return { x: dx / d, y: dy / d, k: 1 };
    }
    if (this.pointer.down) {
      const px = this.pointer.x - f.x;
      const py = this.pointer.y - f.y;
      const d = Math.hypot(px, py);
      if (d > 12) return { x: px / d, y: py / d, k: Math.min(1, d / 80) };
    }
    return null;
  },

  steer(f) {
    // Note: no slow-down when a player pufferfish puffs up; that made it far weaker in playtests.
    const speed = this.speedFor(f);
    f.maxSpeed = speed;
    const dir = this.direction(f);
    const tx = dir ? dir.x * speed * dir.k : 0;
    const ty = dir ? dir.y * speed * dir.k : 0;
    f.ax += (tx - f.vx) * 6;
    f.ay += (ty - f.vy) * 6;
  },

  reset() {
    this.pointer.down = false;
  },
};
