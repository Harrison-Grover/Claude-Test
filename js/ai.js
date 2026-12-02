'use strict';

/*
 * Steering behaviours (Reynolds-style). Each behaviour returns a "steer" vector:
 * desired velocity minus current velocity. The behaviours are weighted, summed, multiplied
 * by STEER_GAIN to make an acceleration, and Fish.update caps that at the species' accel.
 */
const STEER_GAIN = 3;

const AI = {
  toward(f, dx, dy, speed) {
    const d = Math.hypot(dx, dy);
    if (d < 1e-6) return { x: -f.vx, y: -f.vy };
    return { x: (dx / d) * speed - f.vx, y: (dy / d) * speed - f.vy };
  },

  seek(f, tx, ty, speed) {
    return this.toward(f, tx - f.x, ty - f.y, speed);
  },

  /** Smoothly drifting heading; vertical movement is damped so fish mostly swim sideways. */
  wander(f, dt, speed) {
    f.wanderAngle += Util.rand(-1, 1) * 3.2 * dt;
    f.wanderAngle += Util.angleDiff(f.wanderAngle, f.angle) * Math.min(1, dt * 0.8);
    return this.toward(f, Math.cos(f.wanderAngle), Math.sin(f.wanderAngle) * 0.55, speed);
  },

  avoidEdges(f, world, speed) {
    const m = 90;
    let x = 0;
    let y = 0;
    if (f.x < m) x = (m - f.x) / m;
    else if (f.x > world.w - m) x = -(f.x - (world.w - m)) / m;
    const top = world.surfaceY + 60;
    const bottom = world.floorY - 50;
    if (f.y < top) y = (top - f.y) / 60;
    else if (f.y > bottom) y = -(f.y - bottom) / 50;
    return { x: x * speed * 2, y: y * speed * 2 };
  },

  /** Push away from nearby rocks, plus a sideways nudge so fish slide around them. */
  avoidRocks(f, world, speed) {
    let x = 0;
    let y = 0;
    for (const c of world.rocks) {
      const dx = f.x - c.x;
      const dy = f.y - c.y;
      const d = Math.hypot(dx, dy) || 1;
      const clear = c.r + f.radius + 40;
      if (d >= clear) continue;
      const s = (clear - d) / 40;
      x += (dx / d) * s * speed;
      y += (dy / d) * s * speed;
      const side = Math.sign(-dy * f.vx + dx * f.vy) || 1;
      x += (-dy / d) * side * s * speed * 0.6;
      y += (dx / d) * side * s * speed * 0.6;
    }
    return { x, y };
  },

  /** Separation from same-team fish, plus alignment/cohesion with the same species. */
  flock(f, fish, speed) {
    let sx = 0, sy = 0, avx = 0, avy = 0, cx = 0, cy = 0, n = 0;
    for (const g of fish) {
      if (g === f || g.predator !== f.predator) continue;
      const dx = f.x - g.x;
      const dy = f.y - g.y;
      const d2 = dx * dx + dy * dy;
      const minD = f.radius + g.radius + 10;
      if (d2 < minD * minD && d2 > 0.01) {
        const d = Math.sqrt(d2);
        const s = (minD - d) / minD;
        sx += (dx / d) * s;
        sy += (dy / d) * s;
      }
      if (g.key === f.key && d2 < 110 * 110) {
        avx += g.vx;
        avy += g.vy;
        cx += g.x;
        cy += g.y;
        n++;
      }
    }
    let x = sx * speed * 3;
    let y = sy * speed * 3;
    const school = f.sp.school || 0;
    if (n && school) {
      const align = this.toward(f, avx / n, avy / n, speed);
      const coh = this.seek(f, cx / n, cy / n, speed);
      x += (align.x * 0.8 + coh.x * 0.4) * school;
      y += (align.y * 0.8 + coh.y * 0.4) * school;
    }
    return { x, y };
  },

  /** Can predator p see fish t? Hidden fish, rocks and the view cone all block sight. */
  canSee(p, t, game, rangeMul = 1) {
    if (t.hidden) return false;
    const dx = t.x - p.x;
    const dy = t.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d > p.sp.vision * game.modeCfg.vision * rangeMul) return false;
    if (d > 90 && Math.abs(Util.angleDiff(p.angle, Math.atan2(dy, dx))) > 1.9) return false;
    return !game.world.blocksSight(p.x, p.y, t.x, t.y);
  },

  findTarget(p, game) {
    let best = null;
    let bestScore = Infinity;
    for (const f of game.fish) {
      if (f.predator || f.invuln > 0 || f.hidden) continue;
      if (!this.canSee(p, f, game)) continue;
      let score = Util.dist(p, f);
      if (f.isPlayer) score *= game.modeCfg.playerBias;
      if (score < bestScore) {
        bestScore = score;
        best = f;
      }
    }
    return best;
  },

  startChase(p, t, game) {
    p.state = 'chase';
    p.target = t;
    p.chaseTime = 0;
    if (t.isPlayer) Sound.alert();
  },

  prey(f, game, dt) {
    const world = game.world;
    let speed = f.sp.speed * (1 - f.puff * 0.3);
    let fx = 0;
    let fy = 0;
    const add = (v, w) => {
      fx += v.x * w;
      fy += v.y * w;
    };

    // Hidden fish feel safe and don't flee; otherwise run from the closest scary predator.
    let threat = null;
    let td = Infinity;
    if (!f.hidden) {
      for (const p of game.predators) {
        const d = Util.dist(f, p);
        const r = p.state === 'rest' ? 70 : 130 + p.sp.size * 1.5;
        if (d < r && d < td) {
          td = d;
          threat = p;
        }
      }
    }

    if (threat) {
      speed *= 1.45;
      add(this.toward(f, f.x - threat.x, f.y - threat.y, speed), 2.2);
      const plant = world.nearestPlant(f.x, f.y);
      if (plant.d < 280) add(this.seek(f, plant.cx, plant.cy, speed), 1.4);
    } else {
      if (f.scared > 0) speed *= 1.3;
      if (f.hidden) speed *= 0.45;
      add(this.wander(f, dt, speed), 1);
    }
    add(this.flock(f, game.fish, speed), 1);
    add(this.avoidEdges(f, world, speed), 2.5);
    add(this.avoidRocks(f, world, speed), 3);

    f.maxSpeed = speed;
    f.ax += fx * STEER_GAIN;
    f.ay += fy * STEER_GAIN;
  },

  /** Pufferfish (AI or player) inflate when a predator is close. */
  updatePuff(f, game, dt) {
    let near = Infinity;
    for (const p of game.predators) near = Math.min(near, Util.dist(f, p));
    const target = !f.hidden && near < 150 ? 1 : 0;
    f.puff += (target - f.puff) * Math.min(1, dt * 5);
  },

  predator(p, game, dt) {
    const sp = p.sp;
    const world = game.world;
    const mode = game.modeCfg;
    let speed = sp.speed * mode.predSpeed;
    let fx = 0;
    let fy = 0;
    const add = (v, w) => {
      fx += v.x * w;
      fy += v.y * w;
    };
    p.timer -= dt;
    p.scan -= dt;
    const scanNow = () => {
      if (p.scan > 0) return null;
      p.scan = 0.2;
      return this.findTarget(p, game);
    };

    switch (p.state) {
      case 'rest': {
        speed *= 0.4;
        add(this.wander(p, dt, speed), 1);
        if (p.timer <= 0) p.state = 'patrol';
        break;
      }
      case 'patrol': {
        speed *= 0.75;
        add(this.wander(p, dt, speed), 1);
        const t = scanNow();
        if (t) this.startChase(p, t, game);
        break;
      }
      case 'search': {
        speed *= 0.9;
        add(this.seek(p, p.lastSeen.x, p.lastSeen.y, speed), 1);
        if (p.timer <= 0 || Util.dist(p, p.lastSeen) < 30) p.state = 'patrol';
        const t = scanNow();
        if (t) this.startChase(p, t, game);
        break;
      }
      case 'chase': {
        const t = p.target;
        if (t && t.invuln > 0) {
          // Just bumped (or just started): give up instead of hovering until it's catchable again.
          p.target = null;
          p.state = 'patrol';
          p.scan = 1;
          break;
        }
        if (!t || !game.fish.includes(t) || !this.canSee(p, t, game, 1.25)) {
          // Lost them (hid in a plant, went behind a rock, or got away): go look where they were.
          if (t) p.lastSeen = { x: t.x, y: t.y };
          p.target = null;
          p.state = p.lastSeen ? 'search' : 'patrol';
          p.timer = 2.5;
          break;
        }
        // Prefer switching to the player if they come into view.
        if (!t.isPlayer && p.scan <= 0) {
          const other = scanNow();
          if (other && other.isPlayer) {
            this.startChase(p, other, game);
            break;
          }
        }
        p.lastSeen = { x: t.x, y: t.y };
        p.chaseTime += dt;
        speed = sp.chaseSpeed * mode.predSpeed;
        const lead = Math.min(0.6, Util.dist(p, t) / speed);
        add(this.seek(p, t.x + t.vx * lead, t.y + t.vy * lead, speed), 1.6);

        const mx = p.x + Math.cos(p.angle) * sp.size * 0.85;
        const my = p.y + Math.sin(p.angle) * sp.size * 0.85;
        if (Math.hypot(t.x - mx, t.y - my) < t.radius + sp.size * 0.3) {
          game.onCatch(p, t);
        } else if (p.chaseTime > sp.stamina * mode.stamina) {
          p.state = 'rest'; // tired out
          p.timer = 2.5;
          p.target = null;
        }
        break;
      }
    }

    add(this.flock(p, game.fish, speed), 1);
    add(this.avoidEdges(p, world, speed), 2.5);
    add(this.avoidRocks(p, world, speed), 3);

    p.maxSpeed = speed;
    p.ax += fx * STEER_GAIN;
    p.ay += fy * STEER_GAIN;
  },
};
