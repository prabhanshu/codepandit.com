"use strict";
/* =========================================================
   GAME 2: SQUASH PROD BUGS
   ========================================================= */
const BG = (() => {
  const NAMES = ['auth','gateway','search','jobs','kafka','redis','postgres','recs','sso','cdn','mailer','reports'];
  const grid = $('#bg-grid');
  const tiles = NAMES.map(n => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'tile';
    b.innerHTML = `<span class="t-name">${n}</span><span class="t-stat">p95 ${120 + Math.floor(Math.random()*180)} ms</span>`;
    grid.appendChild(b);
    return {el:b, name:n, state:'ok', timer:0};
  });
  let run = false, score = 0, inc = 0, combo = 0, left = 40, spawnT = 0, clockT = 0, statT = 0, t0 = 0;
  let best = +(store.get('cp-bg-best') || 0);
  $('#bg-best').textContent = best;
  const msg = m => $('#bg-msg').textContent = m;
  function setState(t, s, label){
    t.state = s;
    t.el.classList.remove('is-bug','is-deploy','is-incident','is-squash');
    if(s !== 'ok') t.el.classList.add('is-' + s);
    t.el.querySelector('.t-stat').textContent = label || `p95 ${120 + Math.floor(Math.random()*180)} ms`;
    t.el.setAttribute('aria-label', `${t.name}: ${s === 'ok' ? 'healthy' : s}`);
  }
  function hud(){ $('#bg-score').textContent = score; $('#bg-inc').textContent = inc; $('#bg-time').textContent = left; }
  function spawn(){
    const free = tiles.filter(t => t.state === 'ok'); if(!free.length) return;
    const t = free[Math.floor(Math.random()*free.length)];
    const elapsed = (performance.now() - t0)/1000;
    if(Math.random() < 0.2){
      setState(t, 'deploy', 'deploying v2.' + Math.floor(Math.random()*90+10));
      t.timer = setTimeout(() => { if(t.state === 'deploy') setState(t, 'ok'); }, 1900);
    } else {
      setState(t, 'bug', '5xx rising');
      t.timer = setTimeout(() => {
        if(t.state !== 'bug' || !run) return;
        inc++; combo = 0; hud(); msg(`${t.name} paged someone. Incident opened.`);
        setState(t, 'incident', 'Incident');
        t.timer = setTimeout(() => setState(t, 'ok'), 900);
      }, Math.max(750, 1750 - elapsed*25));
    }
  }
  tiles.forEach(t => t.el.addEventListener('pointerdown', e => {
    e.preventDefault();
    if(!run) return;
    if(t.state === 'bug'){
      clearTimeout(t.timer); combo++; score += 10 + Math.min(combo, 10)*2; hud();
      msg(combo > 2 ? `Squashed. ${combo} in a row.` : 'Squashed.');
      setState(t, 'squash', 'fixed'); t.timer = setTimeout(() => setState(t, 'ok'), 400);
    } else if(t.state === 'deploy'){
      clearTimeout(t.timer); score = Math.max(0, score - 15); combo = 0; hud();
      msg(`You rolled back a healthy deploy on ${t.name}. −15`);
      setState(t, 'incident', 'rolled back'); t.timer = setTimeout(() => setState(t, 'ok'), 700);
    }
  }));
  tiles.forEach(t => t.el.addEventListener('keydown', e => { if(e.key === 'Enter' || e.key === ' '){ e.preventDefault(); t.el.dispatchEvent(new PointerEvent('pointerdown')); } }));
  function tick(){
    if(!run) return;
    const elapsed = (performance.now() - t0)/1000;
    left = Math.max(0, 40 - Math.floor(elapsed)); hud();
    if(left <= 0){ stop(true); return; }
    spawnT = setTimeout(() => { spawn(); if(elapsed > 15 && Math.random() < .35) spawn(); tick(); }, Math.max(420, 950 - elapsed*14));
  }
  function start(){
    stop(false); run = true; score = 0; inc = 0; combo = 0; left = 40; t0 = performance.now(); hud();
    msg('Shift started. Watch the board.'); $('#bg-start').textContent = 'Restart shift';
    clockT = setInterval(() => { if(run){ left = Math.max(0, 40 - Math.floor((performance.now()-t0)/1000)); hud(); if(left <= 0) stop(true); } }, 250);
    statT = setInterval(() => tiles.forEach(t => { if(t.state === 'ok') t.el.querySelector('.t-stat').textContent = `p95 ${120 + Math.floor(Math.random()*180)} ms`; }), 1500);
    tick();
  }
  function stop(finished){
    const was = run;
    run = false; clearTimeout(spawnT); clearInterval(clockT); clearInterval(statT);
    tiles.forEach(t => { clearTimeout(t.timer); setState(t, 'ok'); });
    if(finished && was){
      const up = Math.max(0, 100 - inc*0.25).toFixed(2);
      if(score > best){ best = score; store.set('cp-bg-best', best); $('#bg-best').textContent = best; }
      msg(`Shift over. Score ${score}, ${inc} incident${inc === 1 ? '' : 's'}, ${up}% uptime. ` + (inc <= 2 ? 'Quiet shift. Nice.' : inc <= 6 ? 'A normal on-call week.' : 'Time for a postmortem.'));
      $('#bg-start').textContent = 'Start another shift';
    } else if(was){ msg('Paused. Start a new shift when you’re ready.'); $('#bg-start').textContent = 'Start a 40-second shift'; }
  }
  $('#bg-start').addEventListener('click', start);
  document.addEventListener('visibilitychange', () => { if(document.hidden) stop(false); });

  /* The board as water: each service is a soft drop behind its button. It only reads tile state, never changes it. */
  {
    const F = Fluid, canvas = $('.bugs-pool canvas'), spray = [];
    const INKY = {ok:[159,203,191], bug:F.CORAL, deploy:[47,107,94], incident:[180,72,43], squash:F.CORAL};
    const drops = tiles.map((t, i) => ({t, seen:'ok', col:INKY.ok, heat:0, grow:1, jolt:0, seed:i*1.7, k:.93 + (i*37 % 10)*.012}));
    const burst = (x, y, r) => { for(let i = 0; i < 18; i++){ const a = Math.random()*F.TAU, v = 80 + Math.random()*260; spray.push({x:x + Math.cos(a)*r*.5, y:y + Math.sin(a)*r*.4, vx:Math.cos(a)*v, vy:Math.sin(a)*v - 120, r:3 + Math.random()*r*.16}); } };
    const refresh = F.animate(canvas, (g, w, h, dt, t) => {
      const calm = F.still.matches, ease = k => calm ? 1 : 1 - Math.exp(-dt*k);
      // splashes go behind the drops so they never cross a label
      for(let i = spray.length; i--;){ const p = spray[i]; p.vy += 620*dt; p.x += p.vx*dt; p.y += p.vy*dt; p.r *= Math.exp(-dt*1.6); if(p.r < 1 || p.y > h + 20){ spray.splice(i, 1); continue; } g.fillStyle = F.rgb(F.CORAL); F.circle(g, p.x, p.y, p.r); g.fill(); }
      for(const d of drops){
        const e = d.t.el, s = d.t.state, x = e.offsetLeft + e.offsetWidth/2, y = e.offsetTop + e.offsetHeight/2, rx = e.offsetWidth/2*d.k, ry = e.offsetHeight/2*d.k;
        if(s !== d.seen){
          if(s === 'squash' && !calm){ burst(x, y, ry); d.grow = .25; }
          if(s === 'incident') d.jolt = 1;
          if(s === 'deploy' || s === 'incident') d.col = INKY[s]; // white text needs its dark drop at once
          if(s === 'ok' && (d.seen === 'deploy' || d.seen === 'incident')) d.col = INKY.ok;
          if(s === 'squash'){ d.col = INKY.ok; d.heat = 0; }
          d.seen = s;
        }
        d.col = F.blend(d.col, s === 'squash' ? INKY.ok : INKY[s], ease(12));
        d.heat += ((s === 'bug') - d.heat)*ease(12); d.grow += (1 - d.grow)*ease(7); d.jolt *= Math.exp(-dt*3);
        const wob = .022 + d.heat*.02 + d.jolt*.07, sx = calm ? 0 : Math.sin(t*(d.heat > .5 ? 9 : .6) + d.seed)*(1 + d.heat*2);
        g.beginPath();
        for(let k = 0; k <= 56; k++){
          const a = k/56*F.TAU, m = d.grow*(1 + wob*Math.sin(a*3 + t*2 + d.seed) + wob*.8*Math.sin(a*2 - t*(2.4 + d.jolt*9) + d.seed)), ca = Math.cos(a), sa = Math.sin(a);
          g.lineTo(x + sx + Math.sign(ca)*Math.abs(ca)**.82*rx*m, y + Math.sign(sa)*Math.abs(sa)**.82*ry*m);
        }
        g.closePath(); g.fillStyle = F.rgb(d.col); g.fill();
        if(d.heat > .05){ // eyes and feelers, above the name
          g.globalAlpha = d.heat; g.strokeStyle = g.fillStyle = F.rgb(F.INK); g.lineWidth = 2.5; g.lineCap = 'round';
          for(const q of [-1, 1]){
            F.circle(g, x + sx + q*ry*.24, y - ry*.5, 4); g.fill();
            g.beginPath(); g.moveTo(x + sx + q*ry*.26, y - ry*.9); g.quadraticCurveTo(x + sx + q*ry*.32, y - ry*1.16, x + sx + q*ry*.56, y - ry*1.16 + (calm ? 0 : Math.sin(t*12 + q)*2)); g.stroke();
          }
          g.globalAlpha = 1;
        }
      }
    });
    // with reduced motion nothing loops, so redraw when a tile changes
    new MutationObserver(() => { if(F.still.matches) refresh(); }).observe(grid, {subtree:true, attributes:true, attributeFilter:['class']});
  }
  return {stop};
})();
