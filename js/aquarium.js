'use strict';

/**
 * The world: water bounds, rocks (solid, block line of sight), plants (hiding spots),
 * bubbles, food flakes and effect particles. Static scenery is pre-rendered once per resize.
 */
class Aquarium {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.surfaceY = 46;
    this.floorY = 650;

    this.rocks = [
      { x: 230, y: 660, r: 75 }, { x: 315, y: 668, r: 52 },                        // left pile
      { x: 640, y: 645, r: 72 }, { x: 626, y: 560, r: 54 }, { x: 648, y: 488, r: 38 }, // pillar
      { x: 1050, y: 662, r: 85 }, { x: 1140, y: 672, r: 50 },                      // right pile
      { x: -5, y: 390, r: 72 },                                                    // left wall ledge
      { x: 1290, y: 290, r: 85 }, { x: 1215, y: 318, r: 46 },                      // right wall ledge
    ];
    this.bubbleSources = [{ x: 648, y: 452 }, { x: 1050, y: 580 }, { x: 230, y: 588 }];

    this.plants = [
      { x: 105, h: 240, w: 120, hue: 145 },
      { x: 450, h: 210, w: 130, hue: 130 },
      { x: 775, h: 125, w: 110, hue: 330, kind: 'coral' },
      { x: 890, h: 270, w: 120, hue: 160 },
      { x: 1225, h: 220, w: 100, hue: 140 },
      { x: 330, h: 160, w: 120, hue: 115, hang: true },
      { x: 1000, h: 150, w: 120, hue: 100, hang: true },
    ].map((p) => this.makePlant(p));

    this.pebbles = [];
    for (let i = 0; i < 80; i++) {
      const rx = Util.rand(2, 6);
      this.pebbles.push({
        x: Util.rand(0, w), y: Util.rand(this.floorY + 10, h - 4), rx, ry: rx * 0.7,
        color: Util.choice(['#d9b26f', '#c99a55', '#f2d49b', '#b5865a', '#e8c486', '#a7c4d9']),
      });
    }

    this.bubbles = [];
    this.bubbleTimer = 0;
    this.bg = null;
    this.clearDynamic();
  }

  makePlant({ x, h, w, hue, hang = false, kind = 'weed' }) {
    const n = Math.max(5, Math.round(w / 14));
    const blades = [];
    for (let i = 0; i < n; i++) {
      const light = (kind === 'coral' ? 65 : 42) + Util.rand(-8, 8);
      blades.push({
        dx: Util.rand(-w * 0.28, w * 0.28),
        tx: Util.rand(-w * 0.45, w * 0.45),
        h: h * Util.rand(0.6, 1),
        w: Util.rand(12, 20),
        ph: Util.rand(0, TAU),
        color: `hsl(${hue + Util.rand(-10, 10)}, 65%, ${light}%)`,
      });
    }
    blades.sort((a, b) => b.h - a.h); // tall ones at the back
    const baseY = hang ? this.surfaceY : this.floorY + 12;
    return {
      x, h, w, hue, hang, kind, blades, baseY,
      // Ellipse hide zone
      cx: x,
      cy: hang ? baseY + h * 0.5 : baseY - h * 0.48,
      rx: w * 0.55,
      ry: h * 0.5,
    };
  }

  clearDynamic() {
    this.particles = [];
    this.food = [];
    this.foodTimer = 2;
  }

  // ---------- queries ----------

  isHidden(f) {
    for (const p of this.plants) {
      const dx = (f.x - p.cx) / p.rx;
      const dy = (f.y - p.cy) / p.ry;
      if (dx * dx + dy * dy < 1) return true;
    }
    return false;
  }

  nearestPlant(x, y) {
    let best = null;
    for (const p of this.plants) {
      const d = Math.hypot(x - p.cx, y - p.cy);
      if (!best || d < best.d) best = { cx: p.cx, cy: p.cy, rx: p.rx, ry: p.ry, d };
    }
    return best;
  }

  blocksSight(ax, ay, bx, by) {
    for (const c of this.rocks) {
      if (Util.segmentHitsCircle(ax, ay, bx, by, c.x, c.y, c.r * 0.85)) return true;
    }
    return false;
  }

  /** Keep a fish inside the water and outside rocks. */
  constrain(f) {
    const r = f.radius * 0.6;
    const minX = r;
    const maxX = this.w - r;
    const minY = this.surfaceY + r;
    const maxY = this.floorY - r * 0.3;
    if (f.x < minX) { f.x = minX; if (f.vx < 0) f.vx *= -0.3; }
    if (f.x > maxX) { f.x = maxX; if (f.vx > 0) f.vx *= -0.3; }
    if (f.y < minY) { f.y = minY; if (f.vy < 0) f.vy *= -0.3; }
    if (f.y > maxY) { f.y = maxY; if (f.vy > 0) f.vy *= -0.3; }

    for (const c of this.rocks) {
      const dx = f.x - c.x;
      const dy = f.y - c.y;
      const min = c.r + f.radius * 0.6;
      const d2 = dx * dx + dy * dy;
      if (d2 >= min * min) continue;
      const d = Math.sqrt(d2) || 1;
      const nx = d2 ? dx / d : 0;
      const ny = d2 ? dy / d : -1;
      f.x = c.x + nx * min;
      f.y = c.y + ny * min;
      const vn = f.vx * nx + f.vy * ny;
      if (vn < 0) {
        f.vx -= vn * nx;
        f.vy -= vn * ny;
      }
    }
  }

  // ---------- effects ----------

  addText(x, y, text, color = '#ffffff', size = 24) {
    this.particles.push({ type: 'text', x, y, vx: 0, vy: -35, life: 1.1, max: 1.1, text, color, size });
  }

  burst(x, y, n = 12) {
    for (let i = 0; i < n; i++) {
      const life = Util.rand(0.5, 1);
      this.particles.push({
        type: 'bubble', x, y, vx: Util.rand(-90, 90), vy: Util.rand(-100, 20),
        r: Util.rand(2, 6), life, max: life,
      });
    }
  }

  update(dt, t, playing) {
    // Ambient bubbles
    this.bubbleTimer -= dt;
    if (this.bubbleTimer <= 0) {
      this.bubbleTimer = Util.rand(0.12, 0.35);
      const src = Math.random() < 0.6
        ? Util.choice(this.bubbleSources)
        : { x: Util.rand(20, this.w - 20), y: this.floorY };
      this.bubbles.push({ x: src.x + Util.rand(-6, 6), y: src.y, r: Util.rand(2, 6), vy: Util.rand(35, 70), ph: Util.rand(0, TAU) });
    }
    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const b = this.bubbles[i];
      b.y -= b.vy * dt;
      b.x += Math.sin(t * 3 + b.ph) * 12 * dt;
      if (b.y < this.surfaceY) this.bubbles.splice(i, 1);
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.type === 'bubble') p.vy -= 60 * dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }

    // Food flakes sprinkle in from the surface while a game is on.
    if (playing) {
      this.foodTimer -= dt;
      if (this.foodTimer <= 0 && this.food.length < 8) {
        this.foodTimer = Util.rand(1.8, 3.2);
        this.food.push({ x: Util.rand(60, this.w - 60), y: this.surfaceY + 4, ph: Util.rand(0, TAU), age: 0 });
      }
    }
    for (let i = this.food.length - 1; i >= 0; i--) {
      const f = this.food[i];
      f.age += dt;
      if (f.y < this.floorY - 6) {
        f.y += 24 * dt;
        // Drift side to side in open water, but not while sliding over a rock.
        if (!f.onRock) f.x += Math.sin(t * 2 + f.ph) * 10 * dt;
        f.onRock = this.collideFood(f);
      }
      if (f.age > 32) this.food.splice(i, 1);
    }
  }

  /**
   * Push a food flake out of any rock it has sunk into. Pushing it straight out from the rock's
   * centre keeps the sideways part of its sinking, so flakes slide down the curved sides and come
   * to rest on top of a rock. Returns true if the flake is touching a rock.
   */
  collideFood(f) {
    const fr = 5; // flake radius
    let hit = false;
    // A few passes so flakes settle in the gaps where two rocks overlap.
    for (let pass = 0; pass < 3; pass++) {
      let moved = false;
      for (const c of this.rocks) {
        const dx = f.x - c.x;
        const dy = f.y - c.y;
        const min = c.r + fr;
        const d2 = dx * dx + dy * dy;
        if (d2 >= min * min - 0.01) continue;
        const d = Math.sqrt(d2);
        const nx = d ? dx / d : 0;
        const ny = d ? dy / d : -1;
        f.x = c.x + nx * min;
        f.y = c.y + ny * min;
        hit = moved = true;
      }
      if (!moved) break;
    }
    f.x = Util.clamp(f.x, fr, this.w - fr);
    return hit;
  }

  // ---------- drawing ----------

  prerender(scale) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(this.w * scale));
    c.height = Math.max(1, Math.round(this.h * scale));
    const g = c.getContext('2d');
    g.scale(scale, scale);
    const { w, h, floorY } = this;

    const water = g.createLinearGradient(0, 0, 0, h);
    water.addColorStop(0, '#6fdcf7');
    water.addColorStop(0.35, '#2aa3db');
    water.addColorStop(1, '#0b5b99');
    g.fillStyle = water;
    g.fillRect(0, 0, w, h);

    // Distant hills and kelp silhouettes
    g.fillStyle = 'rgba(8, 70, 120, 0.35)';
    g.beginPath();
    g.moveTo(0, floorY);
    for (let x = 0; x <= w; x += 20) {
      g.lineTo(x, floorY - 70 - Math.sin(x * 0.006) * 40 - Math.sin(x * 0.017 + 1) * 15);
    }
    g.lineTo(w, floorY);
    g.closePath();
    g.fill();
    g.strokeStyle = 'rgba(10, 80, 110, 0.3)';
    g.lineWidth = 8;
    g.lineCap = 'round';
    for (const kx of [180, 380, 560, 720, 960, 1160]) {
      g.beginPath();
      g.moveTo(kx, floorY);
      g.bezierCurveTo(kx - 30, floorY - 120, kx + 30, floorY - 200, kx - 10, floorY - 280 - (kx % 70));
      g.stroke();
    }

    // Sand
    const sand = g.createLinearGradient(0, floorY - 10, 0, h);
    sand.addColorStop(0, '#f7dfa3');
    sand.addColorStop(1, '#ddb36a');
    g.fillStyle = sand;
    g.beginPath();
    g.moveTo(0, h);
    for (let x = 0; x <= w; x += 20) {
      g.lineTo(x, floorY + Math.sin(x * 0.02) * 6 + Math.sin(x * 0.007) * 4);
    }
    g.lineTo(w, h);
    g.closePath();
    g.fill();
    for (const p of this.pebbles) {
      g.fillStyle = p.color;
      g.beginPath();
      g.ellipse(p.x, p.y, p.rx, p.ry, 0, 0, TAU);
      g.fill();
    }
    this.drawStarfish(g, 520, 692, 16, '#ff8a5b');
    this.drawStarfish(g, 1195, 702, 13, '#ffb347');
    this.drawShell(g, 60, 694);

    // Rocks: shadows, bodies, then highlights and moss
    for (const r of this.rocks) {
      g.fillStyle = 'rgba(0,0,0,0.18)';
      g.beginPath();
      g.ellipse(r.x + 8, r.y + 8, r.r, r.r * 0.95, 0, 0, TAU);
      g.fill();
    }
    for (const r of this.rocks) {
      const rg = g.createRadialGradient(r.x - r.r * 0.35, r.y - r.r * 0.4, r.r * 0.1, r.x, r.y, r.r);
      rg.addColorStop(0, '#b3b8cc');
      rg.addColorStop(1, '#585d72');
      g.fillStyle = rg;
      g.beginPath();
      g.arc(r.x, r.y, r.r, 0, TAU);
      g.fill();
    }
    for (const r of this.rocks) {
      g.fillStyle = 'rgba(90, 170, 90, 0.45)';
      for (const [ox, oy, s] of [[-0.3, -0.6, 0.18], [0.35, -0.5, 0.13], [0.1, -0.75, 0.1]]) {
        g.beginPath();
        g.arc(r.x + ox * r.r, r.y + oy * r.r, s * r.r, 0, TAU);
        g.fill();
      }
      g.strokeStyle = 'rgba(255,255,255,0.25)';
      g.lineWidth = 4;
      g.beginPath();
      g.arc(r.x, r.y, r.r * 0.8, Math.PI * 1.1, Math.PI * 1.4);
      g.stroke();
    }
    this.bg = c;
  }

  drawStarfish(g, x, y, r, color) {
    g.fillStyle = color;
    g.strokeStyle = 'rgba(120, 40, 10, 0.5)';
    g.lineWidth = 2;
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const rr = i % 2 ? r * 0.45 : r;
      g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    g.closePath();
    g.fill();
    g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.6)';
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + (i * TAU) / 5;
      g.beginPath();
      g.arc(x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5, 1.5, 0, TAU);
      g.fill();
    }
  }

  drawShell(g, x, y) {
    g.fillStyle = '#ffc9d9';
    g.strokeStyle = '#d97a9a';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(x, y + 8);
    g.arc(x, y + 8, 16, Math.PI, 0);
    g.closePath();
    g.fill();
    g.stroke();
    for (let i = 1; i < 5; i++) {
      const a = Math.PI + (i * Math.PI) / 5;
      g.beginPath();
      g.moveTo(x, y + 8);
      g.lineTo(x + Math.cos(a) * 16, y + 8 + Math.sin(a) * 16);
      g.stroke();
    }
  }

  drawBack(ctx, t) {
    ctx.drawImage(this.bg, 0, 0, this.w, this.h);
    // Soft moving light rays
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    for (let i = 0; i < 5; i++) {
      const x0 = 150 + i * 260 + Math.sin(t * 0.3 + i) * 40;
      ctx.beginPath();
      ctx.moveTo(x0 - 30, 0);
      ctx.lineTo(x0 + 30, 0);
      ctx.lineTo(x0 + 170, this.floorY);
      ctx.lineTo(x0 + 40, this.floorY);
      ctx.closePath();
      ctx.fill();
    }
  }

  drawFood(ctx, t) {
    for (const f of this.food) {
      const fade = f.age > 29 ? (32 - f.age) / 3 : 1;
      ctx.save();
      ctx.globalAlpha = Math.max(0, fade);
      ctx.fillStyle = 'rgba(255, 240, 150, 0.35)';
      ctx.beginPath();
      ctx.arc(f.x, f.y, 9 + Math.sin(t * 5 + f.ph) * 1.5, 0, TAU);
      ctx.fill();
      ctx.translate(f.x, f.y);
      ctx.rotate(t * 1.5 + f.ph);
      ctx.fillStyle = '#e8892b';
      ctx.strokeStyle = '#8a4a12';
      ctx.lineWidth = 1.5;
      Util.roundRect(ctx, -5, -3.5, 10, 7, 2.5);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  drawFront(ctx, t) {
    // Plants are drawn over the fish so hidden fish look tucked in.
    ctx.save();
    ctx.globalAlpha = 0.93;
    for (const p of this.plants) this.drawPlant(ctx, p, t);
    ctx.restore();

    // Bubbles
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.lineWidth = 1.5;
    for (const b of this.bubbles) {
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, TAU);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(b.x - b.r * 0.35, b.y - b.r * 0.35, b.r * 0.3, 0, TAU);
      ctx.fill();
    }

    // Water surface
    ctx.fillStyle = 'rgba(210, 245, 255, 0.35)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(this.w, 0);
    for (let x = this.w; x >= 0; x -= 20) ctx.lineTo(x, this.surfaceY + Math.sin(x * 0.03 + t * 2) * 3);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let x = 0; x <= this.w; x += 20) ctx.lineTo(x, this.surfaceY + Math.sin(x * 0.03 + t * 2) * 3);
    ctx.stroke();

    // Lily pads holding the hanging plants
    for (const p of this.plants) {
      if (!p.hang) continue;
      ctx.fillStyle = '#4caf50';
      ctx.strokeStyle = '#2e7d32';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(p.x, this.surfaceY, p.w * 0.6, 12, 0, 0.25, TAU - 0.25);
      ctx.lineTo(p.x, this.surfaceY);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  drawPlant(ctx, p, t) {
    const dir = p.hang ? 1 : -1;
    const swayAmp = p.kind === 'coral' ? 4 : 14;
    for (const b of p.blades) {
      const sway = Math.sin(t * 1.2 + b.ph) * swayAmp;
      const bx = p.x + b.dx;
      const by = p.baseY;
      const tx = p.x + b.tx + sway;
      const ty = by + dir * b.h;
      const cx = (bx + tx) / 2 + Math.sin(t * 1.2 + b.ph + 1.3) * 8;
      const cy = (by + ty) / 2;
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.moveTo(bx - b.w / 2, by);
      ctx.quadraticCurveTo(cx - b.w * 0.7, cy, tx, ty);
      ctx.quadraticCurveTo(cx + b.w * 0.7, cy, bx + b.w / 2, by);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.15)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(cx, cy, tx, ty);
      ctx.stroke();
      if (p.kind === 'coral') {
        ctx.fillStyle = `hsl(${p.hue + 20}, 90%, 80%)`;
        ctx.beginPath();
        ctx.arc(tx, ty, b.w * 0.45, 0, TAU);
        ctx.fill();
      }
    }
  }

  drawParticles(ctx) {
    for (const p of this.particles) {
      const a = Math.max(0, p.life / p.max);
      ctx.save();
      ctx.globalAlpha = a;
      if (p.type === 'text') {
        UI.text(ctx, p.text, p.x, p.y, p.size, { fill: p.color });
      } else {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, TAU);
        ctx.stroke();
      }
      ctx.restore();
    }
  }
}
