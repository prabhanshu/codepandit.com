"use strict";
/* Home page: the 2:14 puzzle, the Incident Terminal sea, the Traffic Router tanks and the bug drops, all on canvas. */
(() => {
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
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
  // Moving the pointer near the surface makes ripples.
  function stir(host, water) {
    let lastY = null;
    host.addEventListener("pointermove", e => {
      const b = host.getBoundingClientRect(), u = (e.clientX - b.left) / b.width, y = e.clientY - b.top;
      if (lastY !== null && Math.abs(b.height - water.at(u) - y) < 130) water.push(u, clamp((lastY - y) * 9 + Math.abs(e.movementX) * 5, -240, 240));
      lastY = y;
    });
    host.addEventListener("pointerleave", () => { lastY = null; });
    host.addEventListener("pointerdown", e => { const b = host.getBoundingClientRect(); water.push((e.clientX - b.left) / b.width, -420); });
  }

  /* 1. The puzzle: response time as water that surges at 2:14 and settles when you find the cause. */
  {
    const host = $("#puzzle"), canvas = host.firstElementChild, dock = host.querySelector(".dock"), question = host.querySelector(".question");
    const water = new Water(); let solved = false, tint = 0, low = 200, high = 500, begun = false;
    const REPLIES = {
      traffic: "Not this one. Requests per minute stayed flat, so extra load didn’t cause it.",
      query: "Not this one. Queries stayed fast, so the database isn’t what’s holding pages up.",
      service: "Yes. Traffic is flat and queries are fast, so the wait is outside our own system. Calls to the recommendations service were taking 8.7 seconds.",
      leak: "Not this one. A leak builds up over hours, and this jumped within minutes."
    };
    const rest = (u, t) => mix(low, high, solved || (!begun && !still.matches) ? 0 : smooth(.45, .55, u)) + Math.sin(u * 9 - t * 1.1) * 5;
    const refresh = animate(canvas, (g, w, h, dt, t) => {
      low = dock.offsetHeight + 22;
      high = w > 960 ? h * .84 : Math.max(low + 60, h - question.offsetHeight - 46);
      begun = t > .5;
      tint = still.matches ? +solved : tint + ((solved ? 1 : 0) - tint) * (1 - Math.exp(-dt * 2.2));
      water.step(dt, rest, t);
      const paint = a => { const p = g.createLinearGradient(0, 0, w, 0); p.addColorStop(.42, rgb(blend(BLUE, CALM, tint), a)); p.addColorStop(.56, rgb(blend(begun || still.matches ? CORAL : BLUE, CALM, tint), a)); return p; };
      water.fill(g, w, h, 26, .11, t * .9, paint(.32)); water.fill(g, w, h, 12, .16, 2 - t * 1.2, paint(.5)); water.fill(g, w, h, 0, .07, t, paint(1));
      g.fillStyle = rgb(INK); g.font = `600 17px ${FONT}`; g.textAlign = "left";
      const tag = (s, u, d) => g.fillText(s, u * w, h - water.at(u) + d);
      if (w > 960) { tag("200 ms", .3, -46); if (!solved && (begun || still.matches)) tag("9 seconds", .74, 44); }
    });
    stir(host, water);
    const label = () => canvas.setAttribute("aria-label", solved ? "Response times are back to about 200 milliseconds." : "Response time from 2:00 to 2:30 am. About 200 milliseconds until 2:14, then about 9 seconds.");
    const buttons = $$("[data-cause]");
    buttons.forEach(b => b.addEventListener("click", () => {
      solved = b.dataset.cause === "service"; buttons.forEach(x => x.setAttribute("aria-pressed", x === b));
      $("#reply").textContent = REPLIES[b.dataset.cause]; $("#continue").hidden = !solved;
      if (!solved) water.push(.75, 520); label(); refresh();
    })); label();
  }

  /* 2. Incident Terminal: the sea level is the error rate, and each first move changes it. */
  {
    const host = $("#sea"), water = new Water(); let level = .3, back = 0;
    const MOVES = {
      dash: [.3, "The slowest call is to the recommendations service: 8.7 seconds on average. Now you know where to look."],
      restart: [.1, "Latency drops for about 90 seconds, then climbs right back. Whatever this is, it isn’t inside our pods."],
      wait: [.56, "Twenty minutes pass. Two enterprise customers open support tickets."]
    };
    const refresh = animate(host.firstElementChild, (g, w, h, dt, t) => {
      water.step(dt, (u, s) => h * level + Math.sin(u * 7 - s * .9) * 11 + Math.sin(u * 15 + s * 1.3) * 5, t);
      water.fill(g, w, h, 34, .09, t * .8, "rgba(120,164,196,.16)"); water.fill(g, w, h, 16, .13, 1 - t, "rgba(120,164,196,.2)"); water.fill(g, w, h, 0, .06, t, "#335A79");
    });
    stir(host, water);
    const buttons = $$("[data-move]");
    buttons.forEach(b => b.addEventListener("click", () => {
      clearTimeout(back); const [to, words] = MOVES[b.dataset.move]; level = to;
      buttons.forEach(x => x.setAttribute("aria-pressed", x === b)); $("#say").textContent = words;
      if (b.dataset.move === "restart") back = setTimeout(() => { level = .38; refresh(); }, still.matches ? 0 : 2200);
      refresh();
    }));
  }

  /* 3. Traffic Router: a spout pours into three tanks. Drain speeds match the game's 620, 900 and 1,450 ms. */
  {
    const host = $("#tanks"), buttons = $$(".valves button"), CAP = 4, POUR = 2.3;
    const tanks = [620, 900, 1450].map((ms, i) => ({ drain: 1000 / ms, level: [1.6, 2.2, 3][i], shut: 0, slosh: 0, warm: 0 }));
    let aim = 0, spout = null, steered = -99, nextAuto = 0, clock = 0; const drops = [];
    const choose = i => { aim = i; buttons.forEach((b, k) => b.setAttribute("aria-pressed", k === i)); };
    const refresh = animate(host.firstElementChild, (g, w, h, dt, t) => {
      clock = t; const gap = clamp(w * .02, 8, 28), tw = (w - gap * 2) / 3, top = h * .24, th = h - top, mid = i => i * (tw + gap) + tw / 2;
      if (t - steered > 7 && t > nextAuto) { nextAuto = t + 1.3; choose(tanks.reduce((b, k, i) => k.shut <= 0 && k.level / k.drain < tanks[b].level / tanks[b].drain || tanks[b].shut > 0 ? i : b, 0)); }
      if (spout === null) spout = mid(aim); spout += (mid(aim) - spout) * (1 - Math.exp(-dt * 7));
      const into = clamp(Math.floor(spout / (tw + gap)), 0, 2);
      tanks.forEach((k, i) => {
        if (k.shut > 0) k.shut -= dt;
        if (i === into && k.shut <= 0) { k.level += POUR * dt; k.slosh += (1 - k.slosh) * dt * 4; }
        k.level = Math.max(.12, k.level - k.drain * dt); k.slosh *= Math.exp(-dt * 1.1);
        if (k.level >= CAP) { k.level = CAP; k.shut = 2.6; k.slosh = 1.6; }
        const hot = k.shut > 0 ? 1 : smooth(.62, .95, k.level / CAP); k.warm += (hot - k.warm) * (still.matches ? 1 : 1 - Math.exp(-dt * 6));
        const x = i * (tw + gap), r = Math.min(34, tw * .16), base = top + th - k.level / CAP * th * .94;
        g.save(); g.beginPath(); g.roundRect(x, top, tw, th, r); g.fillStyle = "#F6F9FA"; g.fill(); g.clip();
        for (const [lift, a, sp] of [[13, .4, 1.4], [0, 1, 1.9]]) {
          g.beginPath(); g.moveTo(x, h);
          for (let p = 0; p <= 40; p++) { const u = p / 40; g.lineTo(x + u * tw, base - lift + Math.sin(u * 8 + t * sp + i) * (3 + k.slosh * 7) + Math.sin(u * 17 - t * 3.1) * k.slosh * 5); }
          g.lineTo(x + tw, h); g.closePath(); g.fillStyle = rgb(blend(BLUE, CORAL, k.warm), a); g.fill();
        }
        g.restore();
        if (k.shut > 0) { g.fillStyle = rgb(INK); g.font = `600 ${clamp(tw * .07, 14, 22)}px ${FONT}`; g.textAlign = "center"; if (tw > 170) g.fillText("Breaker open", x + tw / 2, h - 28); else { g.fillText("Breaker", x + tw / 2, h - 36); g.fillText("open", x + tw / 2, h - 18); } }
      });
      const k = tanks[into], shut = k.shut > 0, end = shut ? top : top + th - k.level / CAP * th * .94, sw = clamp(w * .02, 9, 22);
      if (shut) { g.fillStyle = rgb(INK); g.beginPath(); g.roundRect(into * (tw + gap) + 6, top - 7, tw - 12, 14, 7); g.fill(); }
      g.beginPath(); for (let p = 0; p <= 20; p++) g.lineTo(spout - sw / 2 + Math.sin(p * .7 - t * 9) * 2.2, p / 20 * end);
      for (let p = 20; p >= 0; p--) g.lineTo(spout + sw / 2 + Math.sin(p * .7 - t * 9 + .8) * 2.2, p / 20 * end);
      g.closePath(); g.fillStyle = rgb(BLUE); g.fill();
      if (dt && Math.random() < dt * (shut ? 90 : 26)) drops.push({ x: spout, y: end - 4, vx: (Math.random() - .5) * (shut ? 420 : 150), vy: -90 - Math.random() * (shut ? 190 : 130), r: 2 + Math.random() * 4.5 });
      for (let i = drops.length; i--;) { const d = drops[i]; d.vy += 760 * dt; d.x += d.vx * dt; d.y += d.vy * dt; if (d.y > (shut ? top : end) + 12 && d.vy > 0) { drops.splice(i, 1); continue; } circle(g, d.x, d.y, d.r); g.fill(); }
    });
    const steer = i => { steered = clock; choose(i); if (still.matches) { spout = null; refresh(); } };
    buttons.forEach((b, i) => b.addEventListener("click", () => steer(i)));
    host.addEventListener("pointerdown", e => { const b = host.getBoundingClientRect(); steer(clamp(Math.floor((e.clientX - b.left) / b.width * 3), 0, 2)); });
    choose(0);
  }

  /* 4. Squash Prod Bugs: soft drops. Some turn orange. Pop them. */
  {
    const host = $("#bugs"), tally = $("#tally"), drops = [], spray = []; let popped = 0, wait = .4, size = 0;
    const HEALTHY = [159, 203, 191], lay = (w, h) => {
      size = w + h * 1e5; drops.length = 0;
      // fill the space between the intro and the tally, with bigger drops when there is more room
      const y0 = host.querySelector(".intro").offsetHeight + 44, H = h - y0 - 64, n = H > 400 ? 12 : 9, cols = 3, rows = n / cols, R = clamp(Math.min(Math.sqrt(w * H / n) * .33, H / rows * .38), 24, 64);
      for (let i = 0; i < n; i++) drops.push({ x: ((i % cols) + .5 + (Math.floor(i / cols) % 2 ? .1 : -.08)) / cols * w, y: y0 + (Math.floor(i / cols) + .5) / rows * H, r: R * (.72 + (i * 37 % 10) * .05), grow: 1, bug: [2, 7, 8].includes(i) ? 1 : 0, heat: 0, jolt: 0, seed: i * 1.7 });
    };
    const pointer = { x: -999, y: -999 };
    const refresh = animate(host.firstElementChild, (g, w, h, dt, t) => {
      if (size !== w + h * 1e5) lay(w, h);
      if ((wait -= dt) < 0) { wait = .9 + Math.random(); const ok = drops.filter(d => !d.bug && d.grow > .95); if (ok.length && drops.filter(d => d.bug).length < 5) ok[Math.random() * ok.length | 0].bug = 1; }
      for (const d of drops) {
        d.grow += (1 - d.grow) * (1 - Math.exp(-dt * 2.4)); d.heat += (d.bug - d.heat) * (still.matches ? 1 : 1 - Math.exp(-dt * 5)); d.jolt *= Math.exp(-dt * 2.6);
        const cx = d.x + Math.sin(t * .5 + d.seed) * 13, cy = d.y + Math.cos(t * .43 + d.seed * 2) * 13; d.cx = cx; d.cy = cy;
        const pa = Math.atan2(pointer.y - cy, pointer.x - cx), near = clamp(1 - (Math.hypot(pointer.x - cx, pointer.y - cy) - d.r) / 120, 0, 1), R = d.r * d.grow, wob = .035 + d.jolt * .13 + d.heat * .02;
        g.beginPath();
        for (let k = 0; k <= 64; k++) { const a = k / 64 * TAU, bulge = Math.max(0, Math.cos(a - pa)) ** 3 * near * .16, r = R * (1 + wob * Math.sin(a * 3 + t * 2 + d.seed) + wob * .7 * Math.sin(a * 2 - t * (2.6 + d.jolt * 9)) + bulge); g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
        g.closePath(); g.fillStyle = rgb(blend(HEALTHY, CORAL, d.heat)); g.fill();
        if (d.heat > .05) { // eyes and feelers
          g.globalAlpha = d.heat; g.strokeStyle = g.fillStyle = rgb(INK); g.lineWidth = Math.max(2.5, R * .06); g.lineCap = "round";
          for (const s of [-1, 1]) { circle(g, cx + s * R * .26, cy - R * .05, R * .1); g.fill(); g.beginPath(); g.moveTo(cx + s * R * .3, cy - R * .92); g.quadraticCurveTo(cx + s * R * .38, cy - R * 1.24, cx + s * R * .64, cy - R * 1.24 + Math.sin(t * 7 + s) * 3); g.stroke(); }
          g.globalAlpha = 1;
        }
      }
      for (let i = spray.length; i--;) { const s = spray[i]; s.vy += 620 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.r *= Math.exp(-dt * 1.5); if (s.r < 1 || s.y > h + 20) { spray.splice(i, 1); continue; } g.fillStyle = rgb(CORAL); circle(g, s.x, s.y, s.r); g.fill(); }
    });
    host.addEventListener("pointermove", e => { const b = host.getBoundingClientRect(); pointer.x = e.clientX - b.left; pointer.y = e.clientY - b.top; host.style.cursor = drops.some(d => Math.hypot(d.cx - pointer.x, d.cy - pointer.y) < d.r) ? "pointer" : ""; });
    host.addEventListener("pointerleave", () => { pointer.x = pointer.y = -999; });
    host.addEventListener("pointerdown", e => {
      const b = host.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top, d = drops.find(k => Math.hypot(k.cx - x, k.cy - y) < k.r * 1.1); if (!d) return;
      if (d.bug) {
        for (let i = 0; i < 20 && !still.matches; i++) { const a = Math.random() * TAU, v = 90 + Math.random() * 330; spray.push({ x: d.cx + Math.cos(a) * d.r * .5, y: d.cy + Math.sin(a) * d.r * .5, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 140, r: 4 + Math.random() * d.r * .2 }); }
        d.bug = 0; d.heat = 0; d.grow = still.matches ? 1 : 0; popped++; tally.textContent = popped === 1 ? "1 bug popped." : `${popped} bugs popped.`;
      } else { d.jolt = 1; tally.textContent = "That one was healthy. Leave it alone."; }
      refresh();
    });
  }
})();
