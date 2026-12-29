"use strict";
/* =========================================================
   GAME 4: QUEUE KEEPER
   One customer floods a shared queue. Keep the others moving.
   ========================================================= */

/* The rules, with no drawing in them. Times are in milliseconds. */
const QueueRules = (() => {
  const GIANT = 3, LENGTH = 90000, WORK = 700, BOOT = 4000, SPARE = 2;
  const CUSTOMERS = [{name:'Florist', every:1500}, {name:'Bakery', every:1650}, {name:'Dentist', every:1800}, {name:'Giant', every:2200}];
  const SMALL = {waits:3000, falls:8, late:6000}, BIG = {waits:12000, falls:2, late:26000}, RISES = 6;
  const IMPORTS = [{at:15000, burst:84, until:44000, every:275}, {at:60000, burst:56, until:78000, every:275}];
  const kind = c => c === GIANT ? BIG : SMALL;

  function create(rand = Math.random){
    return {t:0, rand, done:0, late:0, lanes:[[], []], held:[], limited:false, split:false, spare:SPARE, over:null, gate:0, nextId:0, imports:0, importing:false, events:[],
      workers:[0,1,2].map(() => ({lane:0, job:null, left:0, boot:0})),
      customers:CUSTOMERS.map((c, i) => ({...c, i, next:400 + i*350, patience:100, gone:false, waiting:0}))};
  }
  const job = (s, c) => ({id:s.nextId++, c, born:s.t});
  const laneOf = (s, c) => s.split && c === GIANT ? 1 : 0;

  function limit(s){ s.limited = !s.limited; s.events.push(s.limited ? 'limit' : 'unlimit'); }
  function split(s){
    s.split = !s.split;
    if(s.split){
      s.lanes[1] = s.lanes[0].filter(j => j.c === GIANT); s.lanes[0] = s.lanes[0].filter(j => j.c !== GIANT);
      s.workers[2].lane = 1; // one of the first three moves across
    } else {
      s.lanes[0] = [...s.lanes[0], ...s.lanes[1]].sort((a, b) => a.born - b.born || a.id - b.id); s.lanes[1] = [];
      s.workers.forEach(w => { w.lane = 0; });
    }
    s.events.push(s.split ? 'split' : 'join');
  }
  function hire(s){
    if(!s.spare){ s.events.push('nospare'); return; }
    s.spare--;
    const load = l => s.lanes[l].length / Math.max(1, s.workers.filter(w => w.lane === l).length);
    s.workers.push({lane:s.split && load(1) > load(0) ? 1 : 0, job:null, left:0, boot:BOOT}); s.events.push('hire');
  }

  function step(s, dt){
    if(s.over) return;
    s.t += dt;
    // new jobs. Giant's wait at its own tap first, so that Limit has something to hold back
    s.customers.forEach(c => {
      if(c.gone) return;
      c.next -= dt;
      if(c.next <= 0){
        const imp = c.i === GIANT && s.importing;
        c.next += (imp ? IMPORTS[s.imports-1].every : c.every)*(.75 + s.rand()*.5);
        (c.i === GIANT ? s.held : s.lanes[0]).push(job(s, c.i));
      }
    });
    const imp = IMPORTS[s.imports], giant = s.customers[GIANT];
    if(imp && s.t >= imp.at){ s.imports++; if(!giant.gone){ s.importing = true; for(let k = 0; k < imp.burst; k++) s.held.push(job(s, GIANT)); s.events.push('import'); } }
    if(s.importing && s.t >= IMPORTS[s.imports-1].until){ s.importing = false; s.events.push('importdone'); }
    s.gate -= dt;
    while(s.gate <= 0){ if(!s.held.length){ s.gate = 0; break; } s.lanes[laneOf(s, GIANT)].push(s.held.shift()); s.gate += s.limited ? 1000 : 50; }
    // workers take the oldest job in their tank
    s.workers.forEach(w => {
      if(w.boot > 0){ w.boot -= dt; if(w.boot <= 0) s.events.push('ready'); return; }
      if(w.job){ w.left -= dt; if(w.left > 0) return; const c = s.customers[w.job.c]; if(!c.gone){ if(s.t - w.job.born <= kind(w.job.c).late) s.done++; else s.late++; } w.job = null; }
      const next = s.lanes[w.lane].shift(); if(next){ w.job = next; w.left = WORK; }
    });
    // patience
    s.customers.forEach(c => {
      if(c.gone) return;
      const mine = [...s.lanes[laneOf(s, c.i)], ...(c.i === GIANT ? s.held : [])].filter(j => j.c === c.i), k = kind(c.i);
      c.waiting = mine.length ? s.t - Math.min(...mine.map(j => j.born)) : 0;
      c.patience = Math.min(100, c.patience + (c.waiting > k.waits ? -k.falls : RISES)*dt/1000);
      if(c.patience <= 0){
        c.gone = true; c.patience = 0; s.lanes = s.lanes.map(l => l.filter(j => j.c !== c.i)); if(c.i === GIANT){ s.held = []; s.importing = false; }
        s.events.push('left:' + c.i);
      }
    });
    if(s.customers.filter(c => c.gone).length >= 2) s.over = 'lost'; else if(s.t >= LENGTH) s.over = 'won';
  }
  return {GIANT, LENGTH, WORK, BOOT, create, step, limit, split, hire};
})();

const QK = (() => {
  const R = QueueRules, F = Fluid, cv = $('#qk-canvas'), ctx = cv.getContext('2d'), GIANT = R.GIANT;
  const FILL = [[169,207,197], F.BLUE, [44,100,140], F.CORAL], LETTER = ['F','B','D','G']; // letters too, so colour is never the only clue
  const WIDE = {tall:false, W:720, H:428, m:12, cy:36, ch:62, cols:4, cg:16, ty:134, th:206, step:33, r:13.5, wy:378, wr:17};
  const TALL = {tall:true, W:360, H:556, m:8, cy:36, ch:60, cols:2, cg:12, ty:194, th:262, step:27, r:11, wy:496, wr:15};
  let L = WIDE, s = R.create(), phase = 'ready', raf = 0, last = 0, bump = 0, drop = new Map(), spray = [], parted = 0, tried = {limit:false, split:false};
  let best = +(store.get('cp-qk-best') || 0);
  $('#qk-best').textContent = best;
  const buttons = [...document.querySelectorAll('[data-act]')], say = m => { $('#qk-msg').textContent = m; };

  const SAY = {
    import:() => 'Giant started a huge import. Everyone behind it has to wait.', importdone:() => 'Giant’s import has finished. For now.',
    limit:() => 'Giant is limited to one job a second. The rest wait outside the queue.', unlimit:() => 'Giant’s limit is off.',
    split:() => 'Giant has its own queue, and took one worker with it.', join:() => 'Back to one shared queue.',
    hire:() => 'A new worker is starting. It needs a few seconds.', ready:() => 'The new worker is ready.', nospare:() => 'No workers left to add.',
    left:i => `${s.customers[i].name} waited too long and left.`
  };
  function hear(){
    // several things can happen in one frame; the one that matters most is the one to read
    const e = s.events.splice(0), m = e.find(x => x.startsWith('left')) || e.find(x => x === 'import') || e[e.length-1];
    if(!m) return; const [k, i] = m.split(':'); say(SAY[k](i)); if(k === 'left') bump = 1;
  }
  let shown = '';
  function label(){
    const now = `${s.limited}${s.split}${s.spare}`; if(now === shown) return; shown = now;
    const set = (k, text, on) => { const b = buttons.find(x => x.dataset.act === k); b.querySelector('.what').textContent = text; b.classList.toggle('on', on); };
    set('limit', s.limited ? 'Stop limiting Giant' : 'Limit Giant', s.limited); set('split', s.split ? 'Rejoin the queues' : 'Split the queue', s.split);
    set('hire', s.spare ? `Add a worker (${s.spare} left)` : 'No workers left', false);
  }
  function act(k){
    if(phase === 'paused'){ resume(); return; }
    if(phase !== 'run'){ start(); return; }
    if(k !== 'hire') tried[k] = true;
    R[k](s); hear(); label();
  }
  function start(){ s = R.create(); drop = new Map(); spray = []; parted = 0; bump = 0; tried = {limit:false, split:false}; phase = 'run'; label(); say('Quiet so far. Workers take the oldest job first.'); resume(); }
  function resume(){ phase = 'run'; last = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(tick); }
  function pause(){ if(phase === 'run'){ phase = 'paused'; cancelAnimationFrame(raf); draw(0); } }
  function finish(){ phase = 'over'; if(s.done > best){ best = s.done; store.set('cp-qk-best', best); $('#qk-best').textContent = best; } say(s.over === 'won' ? 'Shift over.' : 'Two customers left. Shift over.'); }
  function tick(now){
    const dt = Math.min(50, now - last); last = now;
    R.step(s, dt); hear(); if(s.over) finish();
    draw(dt/1000);
    if(phase === 'run') raf = requestAnimationFrame(tick);
  }

  /* ---------- drawing ---------- */
  function rrect(x, y, w, h, r){ ctx.beginPath(); ctx.roundRect(x, y, w, h, Math.min(r, w/2, h/2)); }
  function blob(x, y, r, seed, t){ ctx.beginPath(); for(let k = 0; k <= 24; k++){ const a = k/24*F.TAU, m = r*(1 + (reduced ? 0 : .05*Math.sin(a*3 + t*2.2 + seed))); ctx.lineTo(x + Math.cos(a)*m, y + Math.sin(a)*m); } ctx.closePath(); }
  function draw(dt){
    const c = colors(), mono = c.mono || 'monospace', t = s.t/1000, {W, H, m, tall} = L, full = W - m*2, ease = k => reduced || !dt ? (reduced ? 1 : 0) : 1 - Math.exp(-dt*k);
    const text = (str, x, y, size, col, bold, align) => { ctx.font = `${bold ? '600 ' : ''}${size}px ${mono}`; ctx.fillStyle = col; ctx.textAlign = align || 'left'; ctx.fillText(str, x, y); ctx.textAlign = 'left'; };
    const job = (j, x, y, r, left = 1) => {
      ctx.save(); blob(x, y, r, j.id, t); if(left < 1){ ctx.fillStyle = c.panel; ctx.fill(); ctx.clip(); ctx.fillStyle = F.rgb(FILL[j.c]); ctx.fillRect(x - r*1.2, y + r*1.1 - left*r*2.2, r*2.4, r*2.4); } else { ctx.fillStyle = F.rgb(FILL[j.c]); ctx.fill(); }
      ctx.restore(); if(left > .75) text(LETTER[j.c], x, y + 4, tall ? 11 : 12, j.c === 2 ? '#fff' : c.ink, true, 'center');
    };
    parted += (s.split - parted)*ease(7); bump *= 1 - ease(4);
    ctx.save(); ctx.fillStyle = c.paper; ctx.fillRect(0, 0, W, H); if(bump > .05 && !reduced) ctx.translate(Math.sin(t*60)*bump*3, 0);
    text(`On time ${s.done}`, m, 18, 13, c.ink, true); text(`Late ${s.late}`, m + 110, 18, 12, c.muted);
    text(`${Math.max(0, Math.ceil((R.LENGTH - s.t)/1000))}s left`, W - m, 18, 13, c.ink, true, 'right');

    // customers and their patience
    const cw = (full - L.cg*(L.cols-1))/L.cols, spot = i => ({x:m + i%L.cols*(cw + L.cg), y:L.cy + Math.floor(i/L.cols)*(L.ch + 10)});
    s.customers.forEach((k, i) => {
      const {x, y} = spot(i), p = k.patience/100, slow = k.waiting > (i === GIANT ? 12000 : 3000);
      ctx.globalAlpha = k.gone ? .45 : 1; job({c:i, id:i}, x + 11, y + 11, 10); ctx.globalAlpha = 1;
      text(k.name, x + 28, y + 16, 13, k.gone ? c.muted : c.ink, true);
      ctx.fillStyle = c.panel; rrect(x, y + 28, cw, 9, 5); ctx.fill();
      if(p > .02){ ctx.fillStyle = p > .5 ? c.ok : p > .25 ? c.amber : c.red; rrect(x, y + 28, Math.max(9, cw*p), 9, 5); ctx.fill(); }
      const [msg, col] = k.gone ? ['Left', c.red] : i === GIANT && s.limited && s.held.length ? [`${s.held.length} held back`, slow ? c.red : c.muted] : slow ? ['Waiting too long', c.red] : ['Happy', c.muted];
      text(msg, x, y + 54, 12, col, k.gone);
    });

    // tanks: the oldest job is at the bottom left. Rows run back and forth, so each job only ever moves to the space next to it
    const gap = 14*parted, sw = full - (full*.6)*parted - (parted ? gap : 0), tanks = [{x:m, w:sw, jobs:s.lanes[0], name:'Shared', long:'Shared queue'}];
    if(parted > .02) tanks.push({x:m + sw + gap, w:full - sw - gap, jobs:s.lanes[1], name:'Giant', long:'Giant’s queue'});
    const seen = new Set();
    const move = (j, x, y, k) => { let d = drop.get(j.id); if(!d){ const q = spot(j.c); d = {x:q.x + cw/2, y:q.y + 40}; drop.set(j.id, d); } const e = dt || reduced ? ease(k) : 1; d.x += (x - d.x)*e; d.y += (y - d.y)*e; seen.add(j.id); return d; };
    tanks.forEach((q, n) => {
      const pad = 8, cols = Math.max(1, Math.floor((q.w - pad*2)/L.step)), sx = (q.w - pad*2)/cols, rows = Math.floor((L.th - pad*2 - 18)/L.step), room = cols*rows, used = Math.min(rows, Math.ceil(q.jobs.length/cols));
      const wide = q.w > 215, count = q.jobs.length;
      ctx.globalAlpha = n ? Math.min(1, parted*1.5) : 1;
      text(wide ? `${q.long}: ${count} waiting` : `${q.name}: ${count}`, q.x + 2, L.ty - 9, 12, c.ink, true);
      ctx.fillStyle = c.panel; rrect(q.x, L.ty, q.w, L.th, 22); ctx.fill();
      ctx.save(); rrect(q.x, L.ty, q.w, L.th, 22); ctx.clip();
      q.lvl = used*L.step + (used ? pad : 0); const key = n ? 'b' : 'a'; levels[key] += (q.lvl - levels[key])*(dt || reduced ? ease(5) : 1);
      const share = count ? q.jobs.filter(j => j.c === GIANT).length/count : 0; levels[key+'c'] += (share - levels[key+'c'])*(dt || reduced ? ease(4) : 1);
      const top = L.ty + L.th - levels[key]; ctx.fillStyle = F.rgb(F.blend(F.BLUE, F.CORAL, levels[key+'c']), .34);
      if(levels[key] > 1){ ctx.beginPath(); ctx.moveTo(q.x, L.ty + L.th); for(let k = 0; k <= 40; k++) ctx.lineTo(q.x + k/40*q.w, top + (reduced ? 0 : Math.sin(k*.35 + t*1.8)*3)); ctx.lineTo(q.x + q.w, L.ty + L.th); ctx.closePath(); ctx.fill(); }
      ctx.restore();
      q.jobs.forEach((j, i) => {
        if(i >= room){ seen.add(j.id); return; }
        const row = Math.floor(i/cols), col = row%2 ? cols - 1 - i%cols : i%cols, d = move(j, q.x + pad + (col + .5)*sx, L.ty + L.th - pad - L.step/2 - row*L.step, 9); job(j, d.x, d.y, L.r);
      });
      if(count > room) text(`+${count - room} more`, q.x + q.w/2, L.ty + 18, 12, c.ink, true, 'center');
      // workers under their tank
      const crew = s.workers.filter(w => w.lane === n), ws = Math.min(L.wr*2 + 22, (q.w - 4)/Math.max(1, crew.length));
      crew.forEach((w, i) => {
        const x = q.x + q.w/2 + (i - (crew.length-1)/2)*ws, y = L.wy;
        ctx.fillStyle = c.panel; ctx.fillRect(x - 5, L.ty + L.th - 1, 10, y - L.wr - L.ty - L.th);
        ctx.fillStyle = c.paper; F.circle(ctx, x, y, L.wr); ctx.fill(); ctx.strokeStyle = w.boot > 0 ? c.muted : c.ink; ctx.lineWidth = 2; ctx.setLineDash(w.boot > 0 ? [4,4] : []); F.circle(ctx, x, y, L.wr); ctx.stroke(); ctx.setLineDash([]);
        if(w.boot > 0) text(`${Math.ceil(w.boot/1000)}`, x, y + 4, 13, c.muted, true, 'center');
        if(w.job){ const d = move(w.job, x, y, 16); job(w.job, d.x, d.y, L.wr - 4, Math.max(0, Math.min(1, w.left/R.WORK))); }
      });
      text(crew.length === 1 ? '1 worker' : `${crew.length} workers`, q.x + q.w/2, L.wy + L.wr + 18, 12, c.muted, false, 'center');
      ctx.globalAlpha = 1;
    });
    s.held.forEach(j => seen.add(j.id) && drop.delete(j.id));
    for(const [id, d] of drop) if(!seen.has(id)){ if(!reduced && dt && d.y > L.ty + L.th) for(let k = 0; k < 4; k++) spray.push({x:d.x, y:d.y, vx:(Math.random()-.5)*110, vy:-50 - Math.random()*60, r:1.5 + Math.random()*2}); drop.delete(id); }
    for(let i = spray.length; i--;){ const p = spray[i]; p.vy += 500*dt; p.x += p.vx*dt; p.y += p.vy*dt; p.r *= Math.exp(-dt*2.2); if(p.r < .8 || p.y > L.wy + L.wr + 2){ spray.splice(i, 1); continue; } ctx.fillStyle = F.rgb(F.CALM); F.circle(ctx, p.x, p.y, p.r); ctx.fill(); }
    ctx.restore();

    if(phase !== 'run'){
      ctx.fillStyle = c.paper; ctx.globalAlpha = .7; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1;
      const bw = Math.min(400, W - 24), bh = 236, bx = (W - bw)/2, by = (H - bh)/2, stayed = s.customers.filter(k => !k.gone).length;
      ctx.fillStyle = c.panel; rrect(bx, by, bw, bh, 20); ctx.fill(); ctx.fillStyle = c.ink; ctx.textAlign = 'center'; ctx.font = `500 28px ${c.disp || 'sans-serif'}`;
      ctx.fillText(phase === 'paused' ? 'Paused' : phase === 'ready' ? 'Queue Keeper' : s.over === 'won' ? 'You kept it moving' : 'Two customers left', W/2, by + 46); ctx.textAlign = 'left';
      let lines = ['Workers take the oldest job first.','A customer who waits too long leaves.','Lose two and it’s over.','Keep things moving for 90 seconds.'];
      if(phase === 'over'){
        const tip = s.over === 'lost' ? (tried.limit || tried.split ? ['Tip: act sooner. Limit Giant first,','then split the queue.'] : ['Tip: more workers can’t outrun a flood.','Get Giant out of everyone’s way.'])
          : stayed === 4 ? ['Everyone stayed, even Giant.','That’s a well-kept queue.'] : s.customers[GIANT].gone ? ['The others are safe, but Giant left.','Its own queue needs more workers.'] : ['One small customer left.','Try acting sooner.'];
        lines = [`${s.done} jobs done on time`, `in ${Math.round(s.t/1000)} seconds.`, ...tip];
      }
      lines.forEach((l, k) => text(l, W/2, by + 80 + k*20, tall ? 12.5 : 13, c.muted, false, 'center'));
      ctx.fillStyle = c.ink; rrect(W/2 - 90, by + bh - 58, 180, 40, 20); ctx.fill();
      text(phase === 'over' ? 'Play again' : phase === 'paused' ? 'Resume' : 'Start', W/2, by + bh - 33, 14, c.paper, true, 'center');
    }
  }
  const levels = {a:0, ac:0, b:0, bc:1};
  function size(){
    const pw = cv.parentElement.clientWidth || 720; L = pw < 560 ? TALL : WIDE; drop = new Map();
    const d = Math.min(window.devicePixelRatio || 1, 2); cv.width = L.W*d; cv.height = L.H*d; ctx.setTransform(d, 0, 0, d, 0, 0); cv.style.aspectRatio = L.W + '/' + L.H; draw(0);
  }

  /* ---------- controls ---------- */
  buttons.forEach(b => b.addEventListener('click', () => act(b.dataset.act)));
  cv.addEventListener('click', () => { cv.focus({preventScroll:true}); if(phase === 'paused') resume(); else if(phase !== 'run') start(); });
  window.addEventListener('keydown', e => {
    if(e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    const r = $('#game').getBoundingClientRect(); if(r.bottom < 0 || r.top > innerHeight) return;
    if(['1','2','3'].includes(e.key)){ e.preventDefault(); act(['limit','split','hire'][+e.key - 1]); }
    else if((e.key === ' ' || e.key === 'Enter') && document.activeElement === cv){ e.preventDefault(); if(phase === 'paused') resume(); else if(phase !== 'run') start(); }
  });
  document.addEventListener('visibilitychange', () => { if(document.hidden) pause(); });
  let rz; window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(size, 120); });
  size(); label();
  if(document.fonts) document.fonts.load('500 28px "Schibsted Grotesk"').then(() => { if(phase !== 'run') draw(0); }).catch(() => {});
  return {pause, state:() => ({s, phase})};
})();
