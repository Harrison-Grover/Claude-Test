'use strict';

/*
 * Species table. Sizes are the half-length of the body in pixels; speeds are px/second.
 *   h        body height as a fraction of size
 *   accel    max steering acceleration (px/s²)
 *   school   0..1, how strongly the species sticks together
 *   count    how many spawn in the aquarium (prey only)
 * Predators also have chaseSpeed, stamina (seconds of chasing before tiring) and vision (px).
 */
const SPECIES = {
  clownfish: {
    name: 'Clownfish', predator: false, size: 17, speed: 125, accel: 420, h: 0.55,
    body: '#ff8a1f', belly: '#ffc078', fin: '#ff6d00', outline: '#3a1d08', mark: '#ffffff',
    pattern: 'clown', tail: 'fan', dorsal: 0.45, school: 0.5, count: 5,
  },
  blueTang: {
    name: 'Blue Tang', predator: false, size: 21, speed: 130, accel: 400, h: 0.62,
    body: '#2f6dff', belly: '#6d9bff', fin: '#ffd23f', outline: '#0d1f5c', mark: '#10204f',
    pattern: 'tang', tail: 'fan', dorsal: 0.35, school: 0.6, count: 4,
  },
  neonTetra: {
    name: 'Neon Tetra', predator: false, size: 11, speed: 150, accel: 520, h: 0.4,
    body: '#3fe0ff', belly: '#c9f6ff', fin: '#9fefff', outline: '#0b3a4a', mark: '#ff3b6b',
    pattern: 'neon', tail: 'fan', dorsal: 0.3, school: 1.0, count: 10,
  },
  angelfish: {
    name: 'Angelfish', predator: false, size: 19, speed: 105, accel: 360, h: 0.9,
    body: '#ffe14d', belly: '#fff2a8', fin: '#ffc21a', outline: '#5c4300', mark: '#ff9f1c',
    pattern: 'bands', tail: 'fan', dorsal: 1.1, ventral: 1.0, school: 0.4, count: 3,
  },
  pufferfish: {
    name: 'Pufferfish', predator: false, size: 16, speed: 95, accel: 340, h: 0.78,
    body: '#bfe35a', belly: '#f4ffd0', fin: '#8fbf2a', outline: '#3d5410', mark: '#5f8a1c',
    pattern: 'spots', tail: 'fan', dorsal: 0.3, puffs: true, school: 0.2, count: 2,
  },
  shark: {
    name: 'Shark', predator: true, size: 46, speed: 85, chaseSpeed: 150, stamina: 4, vision: 280,
    accel: 300, h: 0.4, body: '#7d93aa', belly: '#eef4f8', fin: '#6a8199', outline: '#2c3a48',
    mark: '#eef4f8', pattern: 'belly', tail: 'fork', dorsal: 0.95,
  },
  barracuda: {
    name: 'Barracuda', predator: true, size: 40, speed: 95, chaseSpeed: 175, stamina: 2.6, vision: 320,
    accel: 380, h: 0.26, body: '#a9bccb', belly: '#e3edf3', fin: '#7d93a6', outline: '#2f3f4c',
    mark: '#56697a', pattern: 'bars', tail: 'fork', dorsal: 0.6,
  },
};

const PREY_KEYS = Object.keys(SPECIES).filter((k) => !SPECIES[k].predator);
const PREDATOR_KEYS = Object.keys(SPECIES).filter((k) => SPECIES[k].predator);

// Pufferfish spot positions (fractions of body radii) and sizes (fractions of size).
const PUFFER_SPOTS = [
  [0.3, -0.4, 0.09], [-0.1, -0.5, 0.08], [-0.45, -0.25, 0.08],
  [0.05, -0.1, 0.07], [-0.3, 0.15, 0.06], [0.4, 0.05, 0.06],
];

class Fish {
  constructor(key, x, y, angle = Math.random() < 0.5 ? 0 : Math.PI) {
    this.key = key;
    this.sp = SPECIES[key];
    this.x = x;
    this.y = y;
    this.angle = angle;
    this.flip = Math.cos(angle) >= 0 ? 1 : -1; // animated so turning around looks smooth
    this.vx = Math.cos(angle) * this.sp.speed * 0.5;
    this.vy = Math.sin(angle) * this.sp.speed * 0.5;
    this.ax = 0;
    this.ay = 0;
    this.maxSpeed = this.sp.speed;
    this.wanderAngle = angle;
    this.tail = Util.rand(0, TAU);

    this.isPlayer = false;
    this.hidden = false;
    this.wasHidden = false;
    this.scared = 0; // seconds of extra speed after being bumped
    this.invuln = 0; // seconds during which it can't be caught
    this.puff = 0;   // 0..1, pufferfish inflation

    // Predator state machine (see AI.predator)
    this.state = 'patrol';
    this.timer = 0;
    this.scan = Util.rand(0, 0.3);
    this.target = null;
    this.lastSeen = null;
    this.chaseTime = 0;
  }

  get predator() {
    return this.sp.predator;
  }

  get radius() {
    return this.sp.size * (0.7 + this.puff * 0.35);
  }

  update(dt, world) {
    // Limit steering acceleration, then integrate.
    let ax = this.ax;
    let ay = this.ay;
    const maxA = this.sp.accel * (this.isPlayer ? 1.8 : 1);
    const a = Math.hypot(ax, ay);
    if (a > maxA) {
      ax = (ax / a) * maxA;
      ay = (ay / a) * maxA;
    }
    this.vx += ax * dt;
    this.vy += ay * dt;

    // Ease down to max speed rather than snapping, so knock-backs feel bouncy.
    const speed = Math.hypot(this.vx, this.vy);
    if (speed > this.maxSpeed) {
      const k = Math.max(this.maxSpeed, speed - 400 * dt) / speed;
      this.vx *= k;
      this.vy *= k;
    }

    this.x += this.vx * dt;
    this.y += this.vy * dt;
    world.constrain(this);

    const s = Math.hypot(this.vx, this.vy);
    if (s > 4) {
      const target = Math.atan2(this.vy, this.vx);
      this.angle += Util.angleDiff(this.angle, target) * Math.min(1, dt * 7);
    }
    const flipTarget = Math.cos(this.angle) >= 0 ? 1 : -1;
    this.flip += (flipTarget - this.flip) * Math.min(1, dt * 10);
    this.tail += dt * (5 + s * 0.07);

    this.scared = Math.max(0, this.scared - dt);
    this.invuln = Math.max(0, this.invuln - dt);
    this.ax = 0;
    this.ay = 0;
  }

  draw(ctx, t) {
    const s = this.sp;
    const L = s.size;
    const puff = this.puff;
    const rx = L * (1 + puff * 0.15);
    const ry = L * s.h * (1 + puff * 0.9);
    const lw = Math.max(1.5, L * 0.07);

    let alpha = this.hidden ? 0.55 : 1;
    if (this.invuln > 0 && Math.floor(t * 14) % 2 === 0) alpha *= 0.35;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(this.x, this.y);
    ctx.rotate(this.angle);
    ctx.scale(1, this.flip); // keep the belly pointing down when swimming left
    ctx.lineWidth = lw;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = s.outline;

    // Tail
    ctx.save();
    ctx.translate(-rx * 0.88, 0);
    ctx.rotate(Math.sin(this.tail) * 0.35);
    ctx.fillStyle = s.fin;
    ctx.beginPath();
    if (s.tail === 'fork') {
      ctx.moveTo(L * 0.1, 0);
      ctx.lineTo(-L * 0.55, -L * 0.55);
      ctx.quadraticCurveTo(-L * 0.3, 0, -L * 0.5, L * 0.42);
      ctx.closePath();
    } else {
      const th = Math.max(s.h, 0.5) * L;
      ctx.moveTo(L * 0.1, 0);
      ctx.quadraticCurveTo(-L * 0.4, -th * 0.9, -L * 0.62, -th * 0.85);
      ctx.quadraticCurveTo(-L * 0.45, 0, -L * 0.62, th * 0.85);
      ctx.quadraticCurveTo(-L * 0.4, th * 0.9, L * 0.1, 0);
    }
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Dorsal (and ventral) fins, swept back
    const fin = (dir, size) => {
      ctx.beginPath();
      ctx.moveTo(rx * 0.3, dir * ry * 0.85);
      ctx.quadraticCurveTo(0, dir * (ry + L * size * 0.6), -rx * 0.55 - L * size * 0.25, dir * (ry + L * size * 0.9));
      ctx.lineTo(-rx * 0.6, dir * ry * 0.6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    };
    ctx.fillStyle = s.fin;
    fin(-1, s.dorsal);
    if (s.ventral) fin(1, s.ventral);

    // Pufferfish spikes
    if (s.puffs && puff > 0.05) {
      ctx.fillStyle = s.fin;
      const n = 14;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU;
        const px = Math.cos(a) * rx;
        const py = Math.sin(a) * ry;
        const len = L * 0.3 * puff;
        const nx = Math.cos(a);
        const ny = Math.sin(a);
        ctx.beginPath();
        ctx.moveTo(px - ny * 3, py + nx * 3);
        ctx.lineTo(px + nx * len, py + ny * len);
        ctx.lineTo(px + ny * 3, py - nx * 3);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Body with pattern clipped inside it
    const bodyPath = () => {
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, TAU);
    };
    const grad = ctx.createLinearGradient(0, -ry, 0, ry);
    grad.addColorStop(0, s.body);
    grad.addColorStop(0.55, s.body);
    grad.addColorStop(1, s.belly);
    bodyPath();
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.save();
    bodyPath();
    ctx.clip();
    this.drawPattern(ctx, rx, ry, L);
    ctx.restore();
    bodyPath();
    ctx.stroke();

    // Pectoral fin
    ctx.save();
    ctx.globalAlpha = alpha * 0.9;
    ctx.translate(rx * 0.1, ry * 0.25);
    ctx.rotate(0.6 + Math.sin(this.tail * 0.8) * 0.3);
    ctx.fillStyle = s.fin;
    ctx.beginPath();
    ctx.ellipse(-L * 0.15, 0, L * 0.22, L * 0.1, 0, 0, TAU);
    ctx.fill();
    ctx.lineWidth = lw * 0.7;
    ctx.stroke();
    ctx.restore();

    // Eye (big and friendly for prey; small with a cartoon eyebrow for predators)
    const er = s.predator ? L * 0.12 : Math.max(3, L * 0.22);
    const ex = rx * 0.55;
    const ey = -ry * 0.2;
    ctx.lineWidth = Math.max(1, lw * 0.6);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex, ey, er, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#111111';
    ctx.beginPath();
    ctx.arc(ex + er * 0.25, ey + er * 0.05, er * 0.58, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex + er * 0.05, ey - er * 0.3, er * 0.22, 0, TAU);
    ctx.fill();
    if (s.predator) {
      ctx.lineWidth = L * 0.06;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ex - er * 1.4, ey - er * 1.7);
      ctx.lineTo(ex + er * 1.2, ey - er * 0.9);
      ctx.stroke();
    }

    // Mouth
    ctx.lineWidth = Math.max(1, L * 0.05);
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (s.predator) {
      ctx.moveTo(rx * 0.5, ry * 0.4);
      ctx.quadraticCurveTo(rx * 0.8, ry * 0.6, rx * 0.95, ry * 0.15);
    } else {
      ctx.arc(rx * 0.8, ry * 0.05, L * 0.1, 0.2, 1.4);
    }
    ctx.stroke();

    ctx.restore();
  }

  drawPattern(ctx, rx, ry, L) {
    const s = this.sp;
    ctx.fillStyle = s.mark;
    switch (s.pattern) {
      case 'clown':
        for (const px of [0.45, -0.1, -0.62]) {
          const bw = L * 0.2;
          ctx.fillStyle = s.outline;
          ctx.fillRect(px * rx - bw / 2 - L * 0.05, -ry, bw + L * 0.1, ry * 2);
          ctx.fillStyle = s.mark;
          ctx.fillRect(px * rx - bw / 2, -ry, bw, ry * 2);
        }
        break;
      case 'tang':
        ctx.beginPath();
        ctx.ellipse(-rx * 0.05, -ry * 0.2, rx * 0.62, ry * 0.32, -0.15, 0, TAU);
        ctx.fill();
        ctx.fillStyle = s.body;
        ctx.beginPath();
        ctx.ellipse(-rx * 0.1, -ry * 0.2, rx * 0.3, ry * 0.13, -0.15, 0, TAU);
        ctx.fill();
        break;
      case 'neon':
        ctx.fillRect(-rx, ry * 0.05, rx * 1.1, ry);
        ctx.fillStyle = 'rgba(255,255,255,0.7)';
        ctx.fillRect(-rx, -ry * 0.12, rx * 1.6, ry * 0.14);
        break;
      case 'bands':
        for (const px of [0.25, -0.2, -0.6]) ctx.fillRect(px * rx - L * 0.06, -ry, L * 0.12, ry * 2);
        break;
      case 'spots':
        for (const [sx, sy, sr] of PUFFER_SPOTS) {
          ctx.beginPath();
          ctx.arc(sx * rx, sy * ry, sr * L, 0, TAU);
          ctx.fill();
        }
        break;
      case 'belly':
        ctx.beginPath();
        ctx.ellipse(rx * 0.1, ry * 0.75, rx * 0.95, ry * 0.55, 0, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.25)';
        ctx.lineWidth = L * 0.03;
        for (let i = 0; i < 3; i++) {
          const gx = rx * (0.25 - i * 0.08);
          ctx.beginPath();
          ctx.moveTo(gx, -ry * 0.35);
          ctx.quadraticCurveTo(gx - rx * 0.05, 0, gx, ry * 0.35);
          ctx.stroke();
        }
        break;
      case 'bars':
        for (let i = 0; i < 6; i++) {
          ctx.beginPath();
          ctx.ellipse(rx * (0.4 - i * 0.25), -ry * 0.45, L * 0.08, ry * 0.35, 0.4, 0, TAU);
          ctx.fill();
        }
        break;
    }
  }

  /** Things drawn on top of the plants: the player's ring and predator mood icons. */
  drawOverlay(ctx, t) {
    if (this.isPlayer) {
      const r = this.radius + 14;
      ctx.save();
      ctx.strokeStyle = this.hidden ? '#7cffb2' : 'rgba(255,255,255,0.95)';
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 6]);
      ctx.lineDashOffset = -t * 30;
      ctx.beginPath();
      ctx.arc(this.x, this.y, r, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
      const by = this.y - r - 16 + Math.sin(t * 5) * 3;
      ctx.fillStyle = '#ffe66d';
      ctx.strokeStyle = '#0b3a66';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(this.x, by + 10);
      ctx.lineTo(this.x - 8, by);
      ctx.lineTo(this.x + 8, by);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      UI.text(ctx, 'YOU', this.x, by - 10, 16, { fill: '#ffe66d', lineWidth: 4 });
      ctx.restore();
      return;
    }
    if (!this.predator) return;

    const top = this.y - this.sp.size * this.sp.h - 26;
    if (this.state === 'chase' && this.target && this.target.isPlayer) {
      ctx.save();
      ctx.fillStyle = '#ff3b3b';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      const pulse = 1 + Math.sin(t * 12) * 0.1;
      ctx.beginPath();
      ctx.arc(this.x, top, 13 * pulse, 0, TAU);
      ctx.fill();
      ctx.stroke();
      UI.text(ctx, '!', this.x, top + 1, 20, { fill: '#ffffff', stroke: null });
      ctx.restore();
    } else if (this.state === 'search') {
      UI.text(ctx, '?', this.x, top, 24, { fill: '#ffe66d' });
    } else if (this.state === 'rest') {
      for (let i = 0; i < 2; i++) {
        const k = (t * 0.8 + i * 0.5) % 1;
        ctx.save();
        ctx.globalAlpha = 1 - k;
        UI.text(ctx, i ? 'Z' : 'z', this.x + 10 + k * 18, top + 6 - k * 26, 14 + i * 6, { fill: '#e0f4ff' });
        ctx.restore();
      }
    }
  }
}
