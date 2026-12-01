'use strict';

const TAU = Math.PI * 2;

const Util = {
  clamp: (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v),
  lerp: (a, b, t) => a + (b - a) * t,
  rand: (lo, hi) => lo + Math.random() * (hi - lo),
  choice: (arr) => arr[Math.floor(Math.random() * arr.length)],
  dist: (a, b) => Math.hypot(a.x - b.x, a.y - b.y),

  /** Shortest signed angle from `from` to `to`, in (-PI, PI]. */
  angleDiff(from, to) {
    let d = (to - from) % TAU;
    if (d > Math.PI) d -= TAU;
    else if (d <= -Math.PI) d += TAU;
    return d;
  },

  /** True if the segment A→B passes within `r` of point C. */
  segmentHitsCircle(ax, ay, bx, by, cx, cy, r) {
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy;
    let t = len2 ? ((cx - ax) * dx + (cy - ay) * dy) / len2 : 0;
    t = Util.clamp(t, 0, 1);
    const px = ax + dx * t - cx;
    const py = ay + dy * t - cy;
    return px * px + py * py < r * r;
  },

  /** Builds a rounded-rectangle path (caller fills/strokes). */
  roundRect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  },

  formatTime(seconds) {
    const s = Math.floor(seconds);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  },
};
