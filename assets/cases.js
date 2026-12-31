"use strict";
/* codepandit.com cases: the load model, the tank scene and the round-by-round engine shared by every case page.
   A case file calls Cases.play({ id, start, rounds, note, next }). A case with a different picture also passes
   system: { run(s), bill(s), meters(s), draw(kit, s), label }; without it, the app server and database system below is used.
   Or it passes meters(s), picture(s) and label, keeps its bill in s.bill and its failed share in s.err, and gets the tanks and pipes picture (see flow).
   Option: [label, ok, patch, why, { v, lost, min }]. Labels, changes, story, why and the costs can be functions of the system, so rounds can react to earlier choices. ok: 2 best, 1 works at a price, 0 fails. */
const Cases = (() => {
const $ = id => document.getElementById(id), num = n => Math.round(n).toLocaleString('en-US'), clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const val = (x, s) => typeof x === 'function' ? x(s) : x;
const apply = (s, change) => ({ ...s, ...val(change, s) });
const still = matchMedia('(prefers-reduced-motion: reduce)');

/* ---------- The model: turns a system into loads, errors and response time ---------- */
function run(s) {
  const cap = s.apps * 2000, app = s.traffic / cap, served = Math.min(s.traffic, cap), hit = s.cache || 0;
  const q = served * (1 - hit) + (s.sync ? served : 0) + (s.queue ? served / 100 : 0), db = q / (s.dbCap || 10000) + (s.dbBusy || 0);
  const down = s.dbDown && !s.promoted;
  const dbErr = down ? 1 - hit : db > 1 ? (1 - 1 / db) * (s.sync ? 1 : 1 - hit) : 0;
  const err = Math.max(s.block || 0, 1 - Math.min(1, 1 / app) * (1 - dbErr));
  const slow = (base, l) => base / (1 - Math.min(l, .97));
  const over = app > 1 || s.block > .3 || (db > 1 && (s.sync || hit < .5));
  const ms = over ? 9000 : slow(12, app) + (hit > .5 && !s.sync ? 2 : slow(20, db));
  return { app, db: down ? 0 : db, q, served, err, ms, down, hit };
}
const time = ms => ms >= 1000 ? +(ms / 1000).toFixed(1) + ' s' : Math.round(ms) + ' ms';
const pct = v => v > 0 && v < .01 ? '<1%' : Math.round(v * 100) + '%';
const billOf = s => s.apps * 150 + 800 * (s.dbCap || 10000) / 10000 + (s.cache || s.redis ? 200 : 0) + (s.replica ? 800 : 0) + (s.queue ? 100 : 0) + (s.extra || 0), usd = n => '$' + num(n);
function meterList(s) {
  const r = run(s), m = [['Typical response', time(r.ms), r.ms > 500], ['Failed requests', pct(r.err), r.err > .005], ['Database load', r.down ? 'down' : pct(r.db), r.db > .85 || r.down]];
  if (s.clash) m.push(['New codes that clash', s.clash, s.clash !== 'none']);
  if (s.counted) m.push(['Clicks counted', s.counted, s.counted !== 'all']);
  if (s.lag) m.push(['Replica lag', s.lag, s.lagBad]);
  return m;
}
const showMeters = (el, m) => el.innerHTML = m.map(([a, b, bad]) => `<div class="${bad ? 'bad' : ''}">${a}<b>${b}</b></div>`).join('');

/* ---------- The scene: tanks, pipes and people on a canvas ---------- */
const { BLUE, CORAL, CALM, rgb, blend } = Fluid, css = getComputedStyle(document.documentElement);
const [INK, INK2, PAPER, PANEL, SOFT, DROP, BAD, OK] = ['ink', 'ink-2', 'paper', 'paper-2', 'line-soft', 'blue', 'coral', 'green-soft'].map(n => css.getPropertyValue('--' + n).trim());
function drawSystem({ g, W, H, t, dt, lv, font, face }, s) {
  const r = run(s), wide = W >= 620, tw = wide ? Math.min(150, W * .19) : Math.min(120, W * .29), th = wide ? 96 : 74;
  const P = wide ? { people: [.1, .4], app: [.37, .4], cache: [.65, .24], db: [.65, .76], rep: [.88, .5], queue: [.37, .81] }
                 : { people: [.42, .07], app: [.42, .28], queue: [.81, .28], cache: [.24, .61], db: [.68, .61], rep: [.5, .89] };
  const at = k => [P[k][0] * W, P[k][1] * H];
  const dbTo = s.promoted ? 'rep' : 'db';
  const pipes = [['people', 'app', s.traffic, r.err]];
  if (r.hit || s.redis) pipes.push(['app', 'cache', r.served, 0]);
  pipes.push(['app', dbTo, r.served * (1 - r.hit) + (s.sync ? r.served : 0), r.down ? 1 : r.db > 1 ? 1 - 1 / r.db : 0]);
  if (s.queue) pipes.push(['app', 'queue', r.served, 0], ['queue', dbTo, r.served / 100, 0]);
  if (s.job) pipes.push(['queue', dbTo, s.job[3] ? 900 : 0, 0]);
  if (s.replica && !s.promoted && !s.dbDown) pipes.push(['db', 'rep', 400, 0]);
  g.lineCap = 'round';
  for (const [a, b] of pipes) { const [x, y] = at(a), [u, v] = at(b); g.beginPath(); g.moveTo(x, y); g.lineTo(u, v); g.lineWidth = 16; g.strokeStyle = PANEL; g.stroke(); }
  for (const [a, b, rate, bad] of pipes) {
    const [x, y] = at(a), [u, v] = at(b), n = clamp(Math.round(Math.sqrt(rate) / 7), rate > 0 ? 1 : 0, 20);
    for (let i = 0; i < n; i++) { const k = (t * .45 + i / n) % 1; g.beginPath(); g.arc(x + (u - x) * k, y + (v - y) * k, 4.5, 0, 7); g.fillStyle = (i * 7 % n) / n < bad ? BAD : DROP; g.fill(); }
  }
  // people: small blobs that frown when requests fail
  const [px, py] = at('people'), sad = r.err > .3 ? 1 : r.err > .005 ? .5 : 0;
  const spots = wide ? [[-26, -44], [22, -30], [-12, 6], [32, 22], [-24, 52]] : [[-88, 0], [-44, 4], [0, -2], [44, 4], [88, 0]];
  spots.forEach(([dx, dy], i) => {
    const x = px + dx, y = py + dy + (still.matches ? 0 : Math.sin(t * 2 + i) * 2), upset = i / 5 < r.err || (sad && i === 0);
    face(x, y, upset);
  });
  const tank = (k, name, note, load, o = {}) => {
    const [cx, cy] = at(k), x = cx - tw / 2, y = cy - th / 2, to = clamp(load, 0, 1.04);
    lv[k] = still.matches || lv[k] == null ? to : lv[k] + (to - lv[k]) * (1 - Math.exp(-dt * 3.5));
    g.save(); g.beginPath(); g.roundRect(x, y, tw, th, 20); g.fillStyle = o.dead ? SOFT : PANEL; g.fill(); g.clip();
    const top = y + th - lv[k] * th * .94, hot = clamp((lv[k] - .72) / .25, 0, 1);
    g.beginPath(); g.moveTo(x, y + th); for (let i = 0; i <= 40; i++) g.lineTo(x + i / 40 * tw, top + (still.matches ? 0 : Math.sin(i * .3 + t * 2 + cx) * 3)); g.lineTo(x + tw, y + th); g.closePath();
    g.fillStyle = rgb(o.calm ? CALM : blend(BLUE, CORAL, hot)); if (lv[k] > .005) g.fill(); g.restore();
    g.beginPath(); g.roundRect(x, y, tw, th, 20); g.lineWidth = 2; g.strokeStyle = o.dead ? INK2 : INK; g.stroke();
    if (load > 1 && !still.matches) for (let i = 0; i < 8; i++) { const q = (t * .9 + i / 8) % 1, side = i % 2 ? 1 : -1; g.beginPath(); g.arc(cx + side * (tw / 2 + 3 + q * 13), y + 6 + q * q * th, 4, 0, 7); g.fillStyle = rgb(CORAL); g.fill(); }
    g.textAlign = 'center'; g.lineJoin = 'round'; g.lineWidth = 7; g.strokeStyle = PAPER; g.fillStyle = INK;
    font(15); g.strokeText(name, cx, y - 10); g.fillText(name, cx, y - 10);
    const px = wide ? 19 : 17; font(px); font(Math.min(px, px * (tw - 14) / g.measureText(note).width)); g.fillText(note, cx, cy + 7);
  };
  tank('app', s.apps === 1 ? '1 app server' : s.apps + ' app servers', pct(r.app), r.app);
  if (r.hit || s.redis) tank('cache', s.redis ? 'Redis' : 'Cache', s.full ? 'full' : s.redis && !r.hit ? 'empty' : pct(r.hit) + ' hits', s.full ? 1 : r.hit * .8, { calm: !s.full }); // s.redis: draw it even when it holds nothing
  if (s.queue) tank('queue', 'Click queue', 'batching', .3, { calm: true });
  if (s.job) tank('queue', s.job[0], s.job[1], s.job[2], { calm: true });
  tank('db', 'Database', s.dbDown ? 'down' : pct(r.db), s.dbDown ? 0 : r.db, { dead: s.dbDown });
  if (s.replica) tank('rep', s.promoted ? 'New primary' : 'Replica', s.promoted ? pct(r.db) : s.lag ? s.lag + ' behind' : 'standby', s.promoted ? r.db : s.lagBad ? .95 : .12);
}
/* A picture any case can fill in: people, up to four tanks (a in the middle, b above, c below, d on the right) and the pipes between them.
   picture(s) returns { sad: share of people upset, tanks: { a: [name, note, level, { calm, hot, off }] }, pipes: [[from, to, dots, share that fail]] }. */
const SLOTS = { wide: { people: [.1, .5], a: [.36, .5], b: [.63, .25], c: [.63, .76], d: [.88, .5] }, narrow: { people: [.5, .07], a: [.5, .28], b: [.23, .58], c: [.77, .58], d: [.5, .88] } };
const flow = picture => ({ g, W, H, t, dt, lv, font, face, still }, s) => {
  const { sad = 0, tanks, pipes } = picture(s), wide = W >= 620, P = wide ? SLOTS.wide : SLOTS.narrow, tw = wide ? Math.min(150, W * .19) : Math.min(120, W * .31), th = wide ? 96 : 70, at = k => [P[k][0] * W, P[k][1] * H];
  g.lineCap = 'round';
  for (const [a, b] of pipes) { g.beginPath(); g.moveTo(...at(a)); g.lineTo(...at(b)); g.lineWidth = 16; g.strokeStyle = PANEL; g.stroke(); }
  for (const [a, b, n, bad = 0] of pipes) { const [x, y] = at(a), [u, v] = at(b);
    for (let i = 0; i < n; i++) { const k = (t * .4 + i / n) % 1; g.beginPath(); g.arc(x + (u - x) * k, y + (v - y) * k, 4.5, 0, 7); g.fillStyle = (i * 7 % n) / n < bad ? BAD : DROP; g.fill(); } }
  const [px, py] = at('people'), spots = wide ? [[-26, -44], [22, -30], [-12, 6], [32, 22], [-24, 52]] : [[-88, 0], [-44, 4], [0, -2], [44, 4], [88, 0]];
  spots.forEach(([dx, dy], i) => face(px + dx, py + dy + (still ? 0 : Math.sin(t * 2 + i) * 2), i / 5 < sad));
  for (const [k, [name, note, load, o = {}]] of Object.entries(tanks)) {
    const [cx, cy] = at(k), x = cx - tw / 2, y = cy - th / 2, to = clamp(load, 0, 1.04); lv[k] = still || lv[k] == null ? to : lv[k] + (to - lv[k]) * (1 - Math.exp(-dt * 3.5));
    g.save(); g.beginPath(); g.roundRect(x, y, tw, th, 20); g.fillStyle = o.off ? PAPER : PANEL; g.fill(); g.clip();
    const top = y + th - lv[k] * th * .94, hot = o.hot ? 1 : clamp((lv[k] - .72) / .25, 0, 1);
    g.beginPath(); g.moveTo(x, y + th); for (let i = 0; i <= 40; i++) g.lineTo(x + i / 40 * tw, top + (still ? 0 : Math.sin(i * .3 + t * 2 + cx) * 3)); g.lineTo(x + tw, y + th); g.closePath(); g.fillStyle = rgb(o.calm ? CALM : blend(BLUE, CORAL, hot)); if (lv[k] > .005) g.fill(); g.restore();
    g.beginPath(); g.roundRect(x, y, tw, th, 20); g.lineWidth = 2; g.strokeStyle = o.off ? SOFT : INK; g.stroke();
    if (load > 1 && !still) for (let i = 0; i < 8; i++) { const q = (t * .9 + i / 8) % 1; g.beginPath(); g.arc(cx + (i % 2 ? 1 : -1) * (tw / 2 + 3 + q * 13), y + 6 + q * q * th, 4, 0, 7); g.fillStyle = rgb(CORAL); g.fill(); }
    g.textAlign = 'center'; g.lineJoin = 'round'; g.lineWidth = 7; g.strokeStyle = PAPER; g.fillStyle = INK; font(wide ? 15 : 14); g.strokeText(name, cx, y - 10); g.fillText(name, cx, y - 10);
    const big = wide ? 18 : 16; font(big); font(Math.min(big, big * (tw - 16) / g.measureText(note).width)); g.fillText(note, cx, cy + 6);
  }
};
// For patches that change the monthly bill
const add = (n, more) => s => ({ ...more, bill: s.bill + n });
// The canvas loop. paint(kit, state) draws one frame; the kit carries the context, size, clock, eased levels and shared parts.
function scene(canvas, get, paint) {
  const g = canvas.getContext('2d'), lv = {}; let W = 0, H = 0, t = 0, last = 0, frame = 0, seen = false;
  const font = (px, w = 600) => g.font = `${w} ${px}px "Schibsted Grotesk", sans-serif`;
  const face = (x, y, upset) => {
      g.beginPath(); g.ellipse(x, y, 19, 18, 0, 0, 7); g.fillStyle = upset ? rgb(CORAL) : OK; g.fill();
      g.fillStyle = INK; for (const e of [-6, 6]) { g.beginPath(); g.arc(x + e, y - 3, 2.2, 0, 7); g.fill(); }
      g.beginPath(); upset ? g.arc(x, y + 10, 5, Math.PI * 1.15, Math.PI * 1.85) : g.arc(x, y + 3, 5, .15 * Math.PI, .85 * Math.PI); g.lineWidth = 2; g.strokeStyle = INK; g.stroke();
  };
  function draw(dt) { if (!W) return; g.clearRect(0, 0, W, H); paint({ g, W, H, t, dt, lv, font, face, still: still.matches }, get()); }
  const tick = now => { const dt = Math.min(.04, (now - last) / 1000 || 0); last = now; t += dt; draw(dt); frame = requestAnimationFrame(tick); };
  const update = () => { cancelAnimationFrame(frame); if (still.matches) draw(0); else if (seen && !document.hidden) { last = performance.now(); frame = requestAnimationFrame(tick); } };
  const sizeObs = new ResizeObserver(() => { const b = canvas.parentElement.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); W = b.width; H = b.height; canvas.width = W * d; canvas.height = H * d; g.setTransform(d, 0, 0, d, 0, 0); draw(0); update(); });
  sizeObs.observe(canvas.parentElement);
  const seeObs = new IntersectionObserver(([e]) => { seen = e.isIntersecting; update(); }); seeObs.observe(canvas);
  document.addEventListener('visibilitychange', update); document.fonts?.ready.then(update);
  return update;
}

function play(c) {
  if (c.picture) c.system = { run: s => ({ err: s.err || 0 }), bill: s => s.bill, meters: c.meters, draw: flow(c.picture), label: c.label };
  const p = "c", { run: load, bill, meters, draw: paint, label } = { run, bill: billOf, meters: meterList, draw: drawSystem, label: 'Your current system, with each machine’s load shown as water', ...c.system };
  const el = x => $(p + '-' + x), N = c.rounds.length;
  $('case').innerHTML = `<ol class="rail" id="${p}-rail" aria-label="Rounds"></ol>
  <div class="tot" id="${p}-tot"></div>
  <div class="play" id="${p}-play">
    <div><div class="scene"><canvas id="${p}-scene" role="img" aria-label="${label}"></canvas></div><div class="meters" id="${p}-meters"></div></div>
    <div class="side"><h2 id="${p}-title" tabindex="-1" style="outline:0"></h2><p id="${p}-story"></p><div class="opts" id="${p}-opts"></div><div class="res" id="${p}-res" aria-live="polite" hidden></div></div>
  </div>
  <div id="${p}-end" hidden><h2 id="${p}-score" tabindex="-1" style="outline:0;margin-top:10px"></h2><table class="cmp" id="${p}-cmp"></table><p id="${p}-first"></p><h3 style="margin:30px 0 14px">How to say it in an interview</h3><ul class="sum" id="${p}-sum"></ul><div class="row" style="margin-top:22px"><button class="btn go" id="${p}-again">Play again</button><a class="btn" href="${c.next[0]}">${c.next[1]}</a></div></div>
  <p style="margin-top:22px;font-size:15px;color:var(--ink-2)">${c.note}</p>`;
  let i, base, view, tot, charged, first, tried;
  const draw = scene(el('scene'), () => view, paint);
  const cost = (o, s) => { const x = val(o[4], s); return { lost: x?.lost ?? (o[1] ? 0 : Math.round(load(s).err * 100) * 20), min: x?.min ?? (o[1] ? 0 : 10) }; };
  const show = s => { view = s; showMeters(el('meters'), meters(s)); draw();
    el('tot').innerHTML = `<span>Your run so far</span><span>Monthly bill<b>${usd(bill(s))}</b></span><span>Customers lost<b>${num(tot.lost)}</b></span><span>Minutes lost<b>${num(tot.min)}</b></span>`; };
  const rail = () => el('rail').innerHTML = c.rounds.map((r, k) => `<li class="${k < i ? 'done' : k === i ? 'now' : ''}"><span style="position:absolute;clip-path:inset(50%)">Round ${k + 1}${k < i ? ', done' : ''}</span></li>`).join('');
  function round(focus) {
    const r = c.rounds[i]; base = apply(base, r.set); tried = false; charged = new Set(); rail(); el('play').hidden = false; el('end').hidden = true;
    el('title').textContent = r.title; el('story').textContent = val(r.story, base); el('res').hidden = true;
    el('opts').innerHTML = r.o.map(([n], k) => `<button class="btn" id="${p}-o${k}" aria-pressed="false">${val(n, base)}</button>`).join('');
    r.o.forEach((_, k) => el('o' + k).onclick = () => pick(k)); show(base);
    if (focus) { el('title').focus({ preventScroll: true }); innerWidth > 900 ? scrollTo(0, 0) : el('title').scrollIntoView(); } // one column: skip the page intro
  }
  function pick(k) {
    const r = c.rounds[i], o = r.o[k], ok = o[1], s = apply(base, o[2]), x = cost(o, s), more = bill(s) - bill(base);
    if (!tried && ok === 2) first++; tried = true;
    if (!ok && !charged.has(k)) { charged.add(k); tot.lost += x.lost; tot.min += x.min; }
    r.o.forEach((_, j) => el('o' + j).setAttribute('aria-pressed', j === k)); show(s);
    const price = [ok && more > 0 && usd(more) + ' a month more', x.min && x.min + ' minutes', x.lost && num(x.lost) + ' customers'].filter(Boolean).join(', ');
    const v = ok === 2 ? ['good', 'That fixes it.'] : ok === 1 ? ['', 'It works, at a price.'] : ['bad', val(o[4], s)?.v || 'Still broken.'];
    el('res').hidden = false;
    el('res').innerHTML = `<p><b class="v-${v[0]}">${v[1]}</b> ${val(o[3], s)}</p>` + (price ? `<p><b>${ok ? 'The price:' : 'That cost you'}</b> ${price}.</p>` : '')
      + (ok && more < 0 ? `<p><b>You save</b> ${usd(-more)} a month.</p>` : '')
      + (ok === 2 ? `<p><b>Say it in an interview:</b> ${r.say[1]}</p>` : '')
      + (ok ? `<button class="btn go" id="${p}-next">${ok === 1 ? 'Keep it and move on' : i < N - 1 ? 'Next round' : 'See how you did'}</button>` : '') + (ok === 2 ? '' : ok ? '<p>Or try another fix.</p>' : `<button class="btn go" id="${p}-back">Roll it back</button>`);
    if (!ok) el('back').onclick = () => { show(base); r.o.forEach((_, j) => el('o' + j).setAttribute('aria-pressed', false)); el('res').innerHTML = '<p>Rolled back. Try another fix.</p>'; el('o0').focus({ preventScroll: true }); };
    if (ok) el('next').onclick = () => { tot.lost += x.lost; tot.min += x.min; base = s; i++; i < N ? round(true) : end(); };
  }
  function end() {
    rail(); el('play').hidden = true; el('end').hidden = false; show(base);
    let b = { ...c.start }, pl = 0, pm = 0;
    for (const r of c.rounds) { b = apply(b, r.set); const o = r.o.find(z => z[1] === 2), s = apply(b, o[2]), x = cost(o, s); pl += x.lost; pm += x.min; b = s; }
    const rows = [['Monthly bill', bill(base), bill(b), usd], ['Customers lost', tot.lost, pl, num], ['Minutes lost', tot.min, pm, num]];
    el('score').textContent = rows.every(r => r[1] <= r[2]) ? 'You matched the pandit’s run' : 'Your run against the pandit’s';
    el('cmp').innerHTML = '<tr><th></th><th>You</th><th>The pandit</th></tr>' + rows.map(([n, a, z, f]) => `<tr><td>${n}</td><td class="${a > z ? 'v-bad' : ''}">${f(a)}</td><td>${f(z)}</td></tr>`).join('');
    el('first').textContent = `You picked the best fix first in ${first} of ${N} rounds.`;
    el('sum').innerHTML = c.rounds.map(r => `<li><b>${r.say[0]}</b>${r.say[1]}</li>`).join('');
    el('score').focus({ preventScroll: true }); scrollTo(0, 0);
  }
  const begin = focus => { i = first = 0; tot = { lost: 0, min: 0 }; base = { ...c.start }; round(focus); };
  el('again').onclick = () => begin(true);
  addEventListener('keydown', e => { if (!el('play').hidden && /^[123]$/.test(e.key) && !e.metaKey && !e.ctrlKey && !e.altKey && !/INPUT|TEXTAREA/.test(e.target.tagName)) pick(e.key - 1); });
  begin(false);
}
return { play, add, pct, run, bill: billOf, meters: meterList, num, usd, clamp, css: { INK, INK2, PAPER, PANEL, SOFT, DROP, BAD, OK } };
})();
