"use strict";
/* Home page cases: each panel shows its case's failure in water, with one choice to try. Numbers match the cases. */
(() => {
  const $ = s => document.querySelector(s), { still, clamp, smooth, blend, rgb, INK, BLUE, CORAL, CALM, FONT, circle, animate } = Fluid; // water.js
  const PAPER = getComputedStyle(document.documentElement).getPropertyValue("--paper").trim(), ease = (v, to, dt, k = 4) => still.matches ? to : v + (to - v) * (1 - Math.exp(-dt * k));
  const type = (g, px, align = "center", weight = 600) => { g.font = `${weight} ${px}px ${FONT}`; g.textAlign = align; g.fillStyle = rgb(INK); };
  const box = (g, x, y, w, h) => { g.beginPath(); g.roundRect(x, y, w, h, Math.min(22, h / 3)); g.fillStyle = PAPER; g.fill(); };
  // Water filled to level (0 to 1) inside a rounded tank
  function pool(g, x, y, w, h, level, colour, t) {
    g.save(); box(g, x, y, w, h); g.clip();
    if (level > .004) for (const [lift, a, sp] of [[7, .4, 1.3], [0, 1, 1.9]]) {
      const top = y + h - level * h * .94 - lift * Math.min(1, level * 6); g.beginPath(); g.moveTo(x, y + h);
      for (let i = 0; i <= 48; i++) g.lineTo(x + i / 48 * w, top + Math.sin(i * .26 + t * sp + x) * Math.min(3.5, level * h * .2));
      g.lineTo(x + w, y + h); g.closePath(); g.fillStyle = rgb(colour, a); g.fill();
    }
    g.restore();
  }
  // Two buttons that switch a panel between two states
  function choose(name, words, change) {
    const buttons = [...document.querySelectorAll(`[data-${name}]`)];
    buttons.forEach((b, i) => b.addEventListener("click", () => { buttons.forEach(x => x.setAttribute("aria-pressed", x === b)); $(`#${name}-say`).textContent = words[i]; change(i); }));
  }

  /* 1. Nine seconds, in real time. The water is how long the customer has waited without a word. */
  {
    const ANSWER = "You can return most items within 30 days. The money goes back to the card you paid with, usually in about five days.".split(" ");
    const FIRST = .9, FULL = 8.9, REST = 4; let stream = false, clock = 0, level = 0;
    const refresh = animate($("#wait-tank canvas"), (g, w, h, dt, t) => {
      clock = still.matches ? (stream ? 5 : 8.8) : (clock + dt) % (FULL + REST);
      const began = clock >= (stream ? FIRST : FULL), shown = stream ? clamp(Math.ceil((clock - FIRST) / (FULL - FIRST) * ANSWER.length), 0, ANSWER.length) : began ? ANSWER.length : 0;
      level = began ? ease(level, 0, dt, 5) : clock / FULL;
      pool(g, 0, 0, w, h, level, blend(BLUE, CORAL, smooth(.25, .7, level)), t);
      const px = w < 420 ? 16 : 19, pad = w < 420 ? 16 : 24; type(g, px, "left", 500);
      let x = pad, y = pad + px; for (const word of ANSWER.slice(0, shown)) { const n = g.measureText(word + " ").width; if (x + n > w - pad) { x = pad; y += px * 1.4; } g.fillText(word, x, y); x += n; }
      type(g, 16, "right"); g.fillText(began ? `First word after ${stream ? FIRST : FULL} s` : `Waiting ${clock.toFixed(1)} s`, w - pad, h - 16);
    });
    choose("wait", ["The model is writing the whole time. The customer just can’t see it.", "First word in under a second. The full answer still takes nine."], i => { stream = !!i; clock = level = 0; refresh(); });
  }

  /* 2. Migration Night: the table fills from left to right, and the job dies at 46%. */
  {
    const DIES = .46; let batches = false, done = 0, dead = 0, phase = "run", tint = 0;
    const refresh = animate($("#fill-tank canvas"), (g, w, h, dt, t) => {
      if (still.matches) { done = DIES; phase = "dead"; }
      else if (phase === "run") { const before = done; done = Math.min(1, done + dt * .13); if (before < DIES && done >= DIES) { done = DIES; phase = "dead"; dead = 1.8; } else if (done === 1) { phase = "done"; dead = 3; } }
      else if (phase === "undo") { done = Math.max(0, done - dt * .5); if (!done) { phase = "wait"; dead = .8; } }
      else if ((dead -= dt) < 0) { if (phase === "done") done = 0; else if (phase === "dead" && batches) done += .001; phase = phase === "dead" && !batches ? "undo" : "run"; }
      tint = ease(tint, phase === "dead" || phase === "undo" ? 1 : 0, dt, 7);
      g.save(); box(g, 0, 0, w, h); g.clip();
      if (done > 0) for (const [lead, a, sp] of [[9, .4, 1.4], [0, 1, 2]]) {
        const edge = done * (w + 12) + (done < 1 ? lead : 0); g.beginPath(); g.moveTo(0, 0);
        for (let i = 0; i <= 24; i++) g.lineTo(edge + (done < 1 ? Math.sin(i * .5 + t * sp) * 5 : 0), i / 24 * h);
        g.lineTo(0, h); g.closePath(); g.fillStyle = rgb(blend(phase === "done" ? CALM : BLUE, CORAL, tint), a); g.fill();
      }
      g.restore();
      const px = w < 420 ? 17 : 22; type(g, px, "left"); g.fillText(`${Math.round(done * 400)} million rows`, 20, h / 2 - 2);
      type(g, 16, "left", 500); g.fillText({ run: "filling", dead: batches ? "job died, resuming" : "job died at 46%", undo: "rolling everything back", wait: "starting again", done: "finished" }[phase], 20, h / 2 + 22);
    });
    choose("fill", ["One statement is all or nothing, so a crash undoes every row.", "Each batch is saved as it goes, so a crash only pauses the job."], i => { batches = !!i; done = tint = 0; phase = "run"; refresh(); });
  }

  /* 3. The viral link: clicks rain onto a database that can take two in three of them. A cache catches nine in ten. */
  {
    let cache = false, open = 0, db = 1, wait = 0, n = 0; const drops = [], spill = [];
    const refresh = animate($("#rain-tank canvas"), (g, w, h, dt, t) => {
      open = ease(open, +cache, dt, 5); db = ease(db, cache ? .15 : 1, dt, 1.6);
      const th = clamp(h * .24, 64, 120), base = h - th, shelf = h * .3, sh = clamp(h * .14, 44, 70), inset = w * .1;
      if (still.matches) { drops.length = 0; for (let i = 0; i < 24; i++) { const stop = cache && i % 10; drops.push({ x: (i * .37 + .08) % 1, y: (stop ? shelf : base) * ((i * .29 + .1) % .9), through: !stop }); } }
      else if ((wait -= dt) < 0) { wait = .022; n++; drops.push({ x: .06 + Math.random() * .88, y: -8, vy: 90 + Math.random() * 60, through: n % 10 === 0 }); }
      g.fillStyle = rgb(BLUE);
      for (let i = drops.length; i--;) {
        const d = drops[i]; if (!still.matches) { d.vy += 340 * dt; d.y += d.vy * dt; }
        const caught = cache && !d.through && !d.past; if (d.y > shelf + 14) d.past = true;
        if (d.y > (caught ? shelf + 10 : base + 10)) { drops.splice(i, 1); if (!caught && db > .9 && i % 6 === 0) spill.push({ x: Math.random() < .5 ? inset - 4 : w - inset + 4, y: base + 6, r: 4 + Math.random() * 3, vy: 0 }); continue; }
        circle(g, cache ? inset + 12 + d.x * (w - inset * 2 - 24) : inset + d.x * (w - inset * 2), d.y, 5); g.fill();
      }
      g.fillStyle = rgb(CORAL); for (let i = spill.length; i--;) { const s = spill[i]; s.vy += 500 * dt; s.y += s.vy * dt; if (s.y > h + 10) { spill.splice(i, 1); continue; } circle(g, s.x, s.y, s.r); g.fill(); }
      if (open > .02) { g.globalAlpha = open; pool(g, inset, shelf, w - inset * 2, sh, .8, CALM, t); type(g, 16); g.fillText("Cache takes 90%", w / 2, shelf + sh / 2 + 7); g.globalAlpha = 1; }
      pool(g, inset, base, w - inset * 2, th, db, blend(BLUE, CORAL, smooth(.6, .95, db)), t);
      type(g, 17); g.fillText(`Database at ${cache ? "15" : "150"}%`, w / 2, base + th / 2 + 6);
    });
    choose("rain", ["Every click reads the database, and it can’t keep up.", "Most clicks want the same few links, so the cache answers them."], i => { cache = !!i; refresh(); });
  }

  /* 4. The model that made things up: chances for the word after “the server”, worked out by the case's own model at temperature 0.3 and 2. */
  {
    const WORDS = [["crashed", 74.4, 20.6], ["was", 19.8, 16.9], ["and", 1.9, 11.9], ["restarted", 1.9, 11.9]], now = WORDS.map(x => x[1]); let k = 0;
    const refresh = animate($("#word-tank canvas"), (g, w, h, dt, t) => {
      const gap = w < 420 ? 8 : 14, tw = (w - gap * (WORDS.length - 1)) / WORDS.length;
      WORDS.forEach(([word, ...p], i) => {
        const x = i * (tw + gap); now[i] = ease(now[i], p[k], dt);
        pool(g, x, 0, tw, h, now[i] / 100, BLUE, t); type(g, w < 420 ? 13 : 18); g.fillText(word, x + tw / 2, 28); g.fillText(p[k] < 1 ? "<1%" : Math.round(p[k]) + "%", x + tw / 2, h - 16);
      });
    });
    choose("word", ["At a low temperature it nearly always picks the likeliest word.", "At a high temperature unlikely words get their turn."], i => { k = i; refresh(); });
  }
})();
