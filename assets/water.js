"use strict";
/* codepandit.com water: the spring surface, the canvas loop and the colours shared by the home page and the games. */
const Fluid = (() => {
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const TAU = Math.PI * 2, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const blend = (a, b, t) => a.map((v, i) => mix(v, b[i], t)), rgb = (c, a = 1) => `rgba(${c.map(Math.round).join(",")},${a})`;
  const INK = [27, 54, 81], BLUE = [141, 176, 203], CORAL = [227, 154, 128], CALM = [127, 181, 168];
  const FONT = '"Schibsted Grotesk", sans-serif';
  const circle = (g, x, y, r) => { g.beginPath(); g.arc(x, y, Math.max(0, r), 0, TAU); };

  // Runs draw(g, w, h, dt, t) while the canvas is on screen. With reduced motion it draws once per change.
  function animate(canvas, draw) {
    const g = canvas.getContext("2d"); let w = 0, h = 0, seen = false, frame = 0, last = 0, t = 0;
    const paint = dt => { if (!w) return; g.clearRect(0, 0, w, h); draw(g, w, h, dt, t); };
    const tick = now => { const dt = Math.min(.04, (now - last) / 1000 || 0); last = now; t += dt; paint(dt); frame = requestAnimationFrame(tick); };
    const update = () => {
      cancelAnimationFrame(frame);
      if (still.matches) paint(0); else if (seen && !document.hidden) { last = performance.now(); frame = requestAnimationFrame(tick); }
    };
    new ResizeObserver(() => {
      const b = canvas.parentElement.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1);
      w = b.width; h = b.height; canvas.width = w * d; canvas.height = h * d; g.setTransform(d, 0, 0, d, 0, 0); update();
    }).observe(canvas.parentElement);
    new IntersectionObserver(([e]) => { seen = e.isIntersecting; update(); }).observe(canvas);
    document.addEventListener("visibilitychange", update); still.addEventListener("change", update);
    document.fonts?.ready.then(update);
    return update;
  }

  // A water surface: a row of springs that pull towards rest(u) and tug on their neighbours.
  class Water {
    constructor() { this.n = 150; this.y = new Float64Array(this.n); this.v = new Float64Array(this.n); this.ready = false; }
    step(dt, rest, t) {
      const { n, y, v } = this;
      if (!this.ready || still.matches) { for (let i = 0; i < n; i++) { y[i] = rest(i / (n - 1), t); v[i] = 0; } this.ready = true; return; }
      const s = 1 / 120; this.left = Math.min(.05, (this.left || 0) + dt);
      while (this.left >= s) {
        this.left -= s;
        for (let i = 0; i < n; i++) {
          const a = y[Math.max(0, i - 1)], b = y[Math.min(n - 1, i + 1)];
          v[i] += (13 * (rest(i / (n - 1), t) - y[i]) + 1500 * (a + b - 2 * y[i]) - 1.9 * v[i]) * s;
        }
        for (let i = 0; i < n; i++) y[i] += v[i] * s;
      }
    }
    push(u, force) { const c = u * (this.n - 1); for (let i = Math.max(0, c - 9 | 0); i < Math.min(this.n, c + 9); i++) this.v[i] += force * Math.exp(-(((i - c) / 4) ** 2)); }
    at(u) { return this.y[clamp(Math.round(u * (this.n - 1)), 0, this.n - 1)]; }
    fill(g, w, h, lift, wave, t, paint) {
      const X = i => i / (this.n - 1) * w, Y = i => h - this.y[i] - lift - Math.sin(i * wave + t) * 5;
      g.beginPath(); g.moveTo(0, h); g.lineTo(0, Y(0));
      for (let i = 0; i < this.n - 1; i++) g.quadraticCurveTo(X(i), Y(i), (X(i) + X(i + 1)) / 2, (Y(i) + Y(i + 1)) / 2);
      g.lineTo(w, Y(this.n - 1)); g.lineTo(w, h); g.closePath(); g.fillStyle = paint; g.fill();
    }
  }
  // A tank filled to s.to (0 to 1). Under 1% it holds a few drops, because a level that thin can't be seen.
  function tank(g, x, y, w, h, s, dt, t, back) {
    s.level = still.matches ? s.to : s.level + (s.to - s.level) * (1 - Math.exp(-dt * 3.5));
    g.save(); g.beginPath(); g.roundRect(x, y, w, h, Math.min(22, h / 3)); g.fillStyle = back; g.fill(); g.clip();
    g.fillStyle = rgb(blend(BLUE, CORAL, smooth(.05, .5, s.level)));
    if (s.to < .01) {
      const r = Math.min(9, h / 9), show = still.matches ? 1 : clamp(1 - Math.abs(s.level - s.to) * 40, 0, 1);
      for (let i = 0; i < 4; i++) { const q = r * [1, .7, .85, .55][i] * show; circle(g, x + w / 2 + [-2.6, -.4, 1.7, 3.6][i] * r, y + h - q - 5, q); g.fill(); }
    } else {
      const top = y + h - s.level * h * .92, k = Math.min(3.5, s.level * h * .3);
      g.beginPath(); g.moveTo(x, y + h); for (let i = 0; i <= 48; i++) g.lineTo(x + i / 48 * w, top + (still.matches ? 0 : Math.sin(i * .3 + t * 1.9) * k)); g.lineTo(x + w, y + h); g.closePath(); g.fill();
    }
    g.restore();
  }
  return { still, TAU, clamp, mix, smooth, blend, rgb, INK, BLUE, CORAL, CALM, FONT, circle, animate, Water, tank };
})();
