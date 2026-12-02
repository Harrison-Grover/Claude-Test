'use strict';

/** Everything drawn on top of the aquarium: HUD, screens, buttons and banners. */
const UI = {
  buttons: [], // rebuilt every frame; checked by click()
  banner: null,

  font(size) {
    return `bold ${size}px "Trebuchet MS", "Comic Sans MS", "Segoe UI", sans-serif`;
  },

  /** Outlined, kid-friendly text. Pass stroke: null for plain text. */
  text(ctx, str, x, y, size, opts = {}) {
    const { fill = '#ffffff', stroke = '#0b3a66', align = 'center', lineWidth } = opts;
    ctx.font = this.font(size);
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    if (stroke) {
      ctx.lineWidth = lineWidth ?? Math.max(3, size * 0.2);
      ctx.strokeStyle = stroke;
      ctx.strokeText(str, x, y);
    }
    ctx.fillStyle = fill;
    ctx.fillText(str, x, y);
  },

  showBanner(text, dur = 2.8) {
    this.banner = { text, t: dur, dur };
  },

  update(dt) {
    if (this.banner && (this.banner.t -= dt) <= 0) this.banner = null;
  },

  hit(b, p) {
    return p && p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;
  },

  isOverButton(p) {
    return this.buttons.some((b) => this.hit(b, p));
  },

  /** Returns true if a button took the click. Later (top-most) buttons win. */
  click(x, y) {
    for (let i = this.buttons.length - 1; i >= 0; i--) {
      const b = this.buttons[i];
      if (this.hit(b, { x, y })) {
        Sound.click();
        b.action();
        return true;
      }
    }
    return false;
  },

  button(ctx, game, label, x, y, w, h, action, opts = {}) {
    const { color = '#ffb703', textColor = '#5a2d00', size = 24 } = opts;
    const b = { x, y, w, h, action };
    this.buttons.push(b);
    const lift = this.hit(b, game.hover) ? 3 : 0;
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    Util.roundRect(ctx, x, y + 4, w, h, h / 2);
    ctx.fill();
    ctx.fillStyle = color;
    Util.roundRect(ctx, x, y - lift, w, h, h / 2);
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    this.text(ctx, label, x + w / 2, y + h / 2 - lift + 1, size, { fill: textColor, stroke: null });
    ctx.restore();
  },

  /** Small round icon button (sound, pause). `icon` draws the symbol centred at 0,0. */
  iconButton(ctx, game, x, y, size, action, icon) {
    const b = { x, y, w: size, h: size, action };
    this.buttons.push(b);
    ctx.save();
    ctx.fillStyle = this.hit(b, game.hover) ? 'rgba(255,255,255,0.45)' : 'rgba(0,40,80,0.45)';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x + size / 2, y + size / 2, size / 2, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.translate(x + size / 2, y + size / 2);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#ffffff';
    icon(ctx);
    ctx.restore();
  },

  heart(ctx, x, y, size, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size / 16, size / 16);
    ctx.beginPath();
    ctx.moveTo(0, 10);
    ctx.bezierCurveTo(-18, -2, -10, -18, 0, -8);
    ctx.bezierCurveTo(10, -18, 18, -2, 0, 10);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.restore();
  },

  draw(ctx, game, t) {
    this.buttons = [];
    if (game.state === 'start') this.drawStart(ctx, game, t);
    if (game.state === 'playing' || game.state === 'paused' || game.state === 'gameover') this.drawHUD(ctx, game, t);
    if (game.state === 'paused') this.drawPause(ctx, game);
    if (game.state === 'gameover') this.drawGameOver(ctx, game, t);
    this.drawBanner(ctx);
    this.drawCornerButtons(ctx, game);
  },

  drawCornerButtons(ctx, game) {
    this.iconButton(ctx, game, W - 62, 14, 48, () => Sound.toggleMute(), (c) => {
      c.beginPath();
      c.moveTo(-12, -5);
      c.lineTo(-5, -5);
      c.lineTo(3, -12);
      c.lineTo(3, 12);
      c.lineTo(-5, 5);
      c.lineTo(-12, 5);
      c.closePath();
      c.fill();
      c.lineWidth = 3;
      c.lineCap = 'round';
      c.beginPath();
      if (Sound.muted) {
        c.moveTo(7, -6);
        c.lineTo(15, 6);
        c.moveTo(15, -6);
        c.lineTo(7, 6);
      } else {
        c.arc(4, 0, 8, -0.8, 0.8);
        c.moveTo(4 + 13 * Math.cos(-0.8), 13 * Math.sin(-0.8));
        c.arc(4, 0, 13, -0.8, 0.8);
      }
      c.stroke();
    });
    if (game.state === 'playing' || game.state === 'paused') {
      this.iconButton(ctx, game, W - 120, 14, 48, () => game.togglePause(), (c) => {
        if (game.state === 'paused') {
          c.beginPath();
          c.moveTo(-6, -10);
          c.lineTo(10, 0);
          c.lineTo(-6, 10);
          c.closePath();
          c.fill();
        } else {
          c.fillRect(-9, -10, 6, 20);
          c.fillRect(3, -10, 6, 20);
        }
      });
    }
  },

  drawHUD(ctx, game, t) {
    const frac = game.health / 100;
    const low = frac < 0.3;
    if (low && game.state === 'playing') {
      // Red glow around the screen edge when health is low.
      const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, W * 0.65);
      v.addColorStop(0, 'rgba(255,0,0,0)');
      v.addColorStop(1, `rgba(255,40,40,${0.3 + Math.sin(t * 6) * 0.1})`);
      ctx.fillStyle = v;
      ctx.fillRect(0, 0, W, H);
    }
    if (game.state === 'playing' && !game.moved && game.time > 2) {
      ctx.save();
      ctx.translate(W / 2, H - 60);
      const s = 1 + Math.sin(t * 5) * 0.05;
      ctx.scale(s, s);
      this.text(ctx, 'Use the arrow keys, or hold your finger where you want to swim!', 0, 0, 26,
        { fill: '#ffe66d', lineWidth: 6 });
      ctx.restore();
    }
    // Health bar
    ctx.save();
    ctx.fillStyle = 'rgba(0,40,80,0.45)';
    Util.roundRect(ctx, 14, 14, 312, 52, 26);
    ctx.fill();
    this.heart(ctx, 42, 41, low ? 20 + Math.sin(t * 10) * 3 : 20, '#ff4d6d');
    const bx = 70, by = 26, bw = 240, bh = 28;
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    Util.roundRect(ctx, bx, by, bw, bh, bh / 2);
    ctx.fill();
    if (frac > 0) {
      ctx.fillStyle = frac > 0.6 ? '#4cd964' : frac > 0.3 ? '#ffcc00' : '#ff3b30';
      Util.roundRect(ctx, bx, by, Math.max(bh, bw * frac), bh, bh / 2);
      ctx.fill();
    }
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#ffffff';
    Util.roundRect(ctx, bx, by, bw, bh, bh / 2);
    ctx.stroke();
    ctx.restore();

    const p = game.player;
    if (game.state === 'playing' && p && p.hidden) {
      this.text(ctx, "Hidden! Predators can't see you", 24, 86, 20, { fill: '#9dffc4', align: 'left' });
    }

    this.text(ctx, `Time ${Util.formatTime(game.time)}`, W / 2 - 110, 40, 28);
    this.text(ctx, `Score ${game.score}`, W / 2 + 110, 40, 28, { fill: '#ffe66d' });
  },

  drawStart(ctx, game, t) {
    const shade = ctx.createLinearGradient(0, 0, 0, 300);
    shade.addColorStop(0, 'rgba(3,30,60,0.55)');
    shade.addColorStop(1, 'rgba(3,30,60,0)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, W, 300);

    this.text(ctx, 'Fish Escape!', W / 2, 100 + Math.sin(t * 2) * 4, 76, { fill: '#ffb703', lineWidth: 12 });
    ctx.save();
    ctx.translate(W / 2, 168);
    const pulse = 1 + Math.sin(t * 4) * 0.04;
    ctx.scale(pulse, pulse);
    this.text(ctx, 'Tap a fish to become it!', 0, 0, 32);
    ctx.restore();

    const keys = Object.keys(MODES);
    const bw = 150, bh = 48, gap = 20;
    let x = W / 2 - (keys.length * bw + (keys.length - 1) * gap) / 2;
    for (const key of keys) {
      const active = game.mode === key;
      this.button(ctx, game, MODES[key].label, x, 200, bw, bh, () => game.setMode(key), {
        color: active ? '#06d6a0' : 'rgba(255,255,255,0.3)',
        textColor: active ? '#03363a' : '#ffffff',
      });
      x += bw + gap;
    }
    this.text(ctx, `Best score (${MODES[game.mode].label}): ${game.bestFor(game.mode)}`, W / 2, 278, 20);

    this.text(ctx, 'Swim with the arrow keys or WASD, or hold your finger / mouse where you want to go',
      W / 2, H - 46, 19, { stroke: '#6b4513', lineWidth: 4 });
    this.text(ctx, 'Hide in the seaweed to stay safe  •  Eat food flakes for points  •  Space = random fish',
      W / 2, H - 20, 19, { fill: '#fff3c4', stroke: '#6b4513', lineWidth: 4 });
  },

  drawPause(ctx, game) {
    ctx.fillStyle = 'rgba(3,25,50,0.5)';
    ctx.fillRect(0, 0, W, H);
    this.text(ctx, 'Paused', W / 2, H / 2 - 60, 64, { fill: '#ffb703', lineWidth: 10 });
    this.button(ctx, game, 'Keep swimming!', W / 2 - 130, H / 2, 260, 60, () => game.resume(), { size: 28 });
    this.text(ctx, 'or press P', W / 2, H / 2 + 92, 20);
  },

  drawGameOver(ctx, game, t) {
    ctx.fillStyle = 'rgba(3,25,50,0.55)';
    ctx.fillRect(0, 0, W, H);
    const pw = 600, ph = 390;
    const px = (W - pw) / 2, py = (H - ph) / 2;
    ctx.fillStyle = '#fff8e7';
    ctx.strokeStyle = '#0b3a66';
    ctx.lineWidth = 6;
    Util.roundRect(ctx, px, py, pw, ph, 28);
    ctx.fill();
    ctx.stroke();

    this.text(ctx, 'Oh no, you got caught!', W / 2, py + 56, 40, { fill: '#ff6b35', lineWidth: 8 });
    this.text(ctx, `Score: ${game.score}`, W / 2, py + 120, 40, { fill: '#0b3a66', stroke: null });
    const flakes = game.food === 1 ? '1 food flake' : `${game.food} food flakes`;
    this.text(ctx, `You swam for ${Util.formatTime(game.time)} and ate ${flakes}`, W / 2, py + 166, 22,
      { fill: '#0b3a66', stroke: null });
    if (game.newBest) {
      ctx.save();
      ctx.translate(W / 2, py + 208);
      const s = 1 + Math.sin(t * 6) * 0.06;
      ctx.scale(s, s);
      this.text(ctx, '★ New best score! ★', 0, 0, 28, { fill: '#ffb703', stroke: '#0b3a66', lineWidth: 6 });
      ctx.restore();
    } else {
      this.text(ctx, `Best: ${game.bestFor(game.mode)}`, W / 2, py + 208, 24, { fill: '#0b3a66', stroke: null });
    }
    if (game.tip) this.text(ctx, game.tip, W / 2, py + 250, 19, { fill: '#2a7d4f', stroke: null });
    this.button(ctx, game, 'Play again!', W / 2 - 120, py + ph - 100, 240, 60, () => game.toStart(), { size: 30 });
    this.text(ctx, 'or press Space', W / 2, py + ph - 20, 18, { fill: '#0b3a66', stroke: null });
  },

  drawBanner(ctx) {
    const b = this.banner;
    if (!b) return;
    ctx.save();
    ctx.globalAlpha = Math.min(1, b.t / 0.4, (b.dur - b.t) / 0.2 + 0.2);
    this.text(ctx, b.text, W / 2, 120, 34, { fill: '#ffe66d', lineWidth: 8 });
    ctx.restore();
  },
};
