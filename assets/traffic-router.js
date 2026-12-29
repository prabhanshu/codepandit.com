"use strict";
/* =========================================================
   GAME 1: TRAFFIC ROUTER
   ========================================================= */
const TR = (() => {
  const cv = $('#tr-canvas'), ctx = cv.getContext('2d');
  const CAP = 4, BUDGET = 10, QMAX = 11, TTL = 6500;
  const SVC = [{name:'Rails API', ms:620},{name:'Search', ms:900},{name:'Recs (slow)', ms:1450}];
  // m margin, gap between tanks, q* the row of waiting requests, ty/th the tanks, fy footer, my message
  const layout = o => { const w = (o.W - o.m*2 - o.gap*2)/3; return {...o, box:i => ({x:o.m + i*(w + o.gap), y:o.ty - o.head, w, h:o.th + o.head})}; };
  const WIDE = layout({tall:false, W:720, H:396, m:12, gap:20, qx:34, qy:76, qs:48, qr:17, ty:142, th:220, head:24, fy:386, mx:708, my:386});
  const TALL = layout({tall:true, W:360, H:520, m:8, gap:10, qx:24, qy:78, qs:31, qr:12.5, ty:164, th:296, head:40, fy:486, mx:8, my:508});
  let L = WIDE;
  let st, raf = 0, last = 0;
  let best = +(store.get('cp-tr-best') || 0);
  $('#tr-best').textContent = best;

  function size(){
    const pw = cv.parentElement.clientWidth || 720;
    L = pw > 0 && pw < 560 ? TALL : WIDE;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = L.W*dpr; cv.height = L.H*dpr; ctx.setTransform(dpr,0,0,dpr,0,0);
    cv.style.aspectRatio = L.W + '/' + L.H;
  }
  function reset(){
    st = {t:0, q:[], svcs:SVC.map(s => ({...s, q:0, inflight:0, prog:0, down:0, flash:0})), pk:[], served:0, dropped:0,
          next:700, spike:0, nextSpike:16000, phase:'ready', msg:'', msgT:0, shake:0};
  }
  function say(m, c){ st.msg = m; st.msgT = 2200; st.msgC = c || 'muted'; }
  function start(){ reset(); st.phase = 'run'; last = performance.now(); say('Route requests with 1, 2, 3', 'muted'); loop(last); }
  function over(){
    st.phase = 'over';
    if(st.served > best){ best = st.served; store.set('cp-tr-best', best); $('#tr-best').textContent = best; }
  }
  function drop(reason){ st.dropped++; st.shake = 160; say(reason, 'red'); if(st.dropped >= BUDGET) over(); }
  function route(i){
    if(!st || st.phase !== 'run'){ if(!st || st.phase !== 'run') start(); return; }
    const s = st.svcs[i];
    if(!st.q.length){ say('Gateway is empty', 'muted'); return; }
    if(s.down > 0){ s.flash = 300; say(s.name + ': breaker open, failing fast', 'amber'); return; }
    if(s.q + s.inflight >= CAP){ st.q.shift(); s.down = 2600; drop(s.name + ' overloaded. Breaker opened.'); return; }
    st.q.shift(); s.inflight++; st.pk.push({i, t:0});
  }
  function update(dt){
    st.t += dt;
    if(st.msgT > 0) st.msgT -= dt;
    if(st.shake > 0) st.shake -= dt;
    st.nextSpike -= dt;
    if(st.nextSpike <= 0){ st.spike = 4500; st.nextSpike = 17000 + Math.random()*6000; say('Traffic spike', 'red'); }
    if(st.spike > 0) st.spike -= dt;
    st.next -= dt;
    if(st.next <= 0){
      const base = Math.max(360, 1150 - st.t/1000*14);
      st.next = base / (st.spike > 0 ? 2.4 : 1) * (0.7 + Math.random()*0.6);
      if(st.q.length >= QMAX) drop('Gateway queue full. Request rejected.');
      else st.q.push({age:0});
    }
    for(let k = st.q.length-1; k >= 0; k--){
      st.q[k].age += dt;
      if(st.q[k].age >= TTL){ st.q.splice(k,1); drop('Request timed out at the gateway'); if(st.phase !== 'run') return; }
    }
    st.pk = st.pk.filter(p => { p.t += dt/260; if(p.t >= 1){ const s = st.svcs[p.i]; s.inflight--; s.q++; return false; } return true; });
    st.svcs.forEach(s => {
      if(s.down > 0) s.down -= dt;
      if(s.flash > 0) s.flash -= dt;
      if(s.q > 0){ s.prog += dt / s.ms; if(s.prog >= 1){ s.prog = 0; s.q--; st.served++; } } else s.prog = 0;
    });
  }
  function rrect(x,y,w,h,r){ ctx.beginPath(); ctx.moveTo(x+r,y); ctx.arcTo(x+w,y,x+w,y+h,r); ctx.arcTo(x+w,y+h,x,y+h,r); ctx.arcTo(x,y+h,x,y,r); ctx.arcTo(x,y,x+w,y,r); ctx.closePath(); }
  function pill(x,y,w,h,col){ ctx.fillStyle = col; rrect(x,y,w,h,Math.min(w,h)/2); ctx.fill(); }

  // How the tanks look right now. Follows the game state and never feeds back into it.
  const F = Fluid, spray = [];
  let look, vt = 0;
  function calmLook(){ look = SVC.map(() => ({level:0, slosh:0, warm:0, q:0, down:false})); spray.length = 0; vt = 0; }
  calmLook();
  const midX = i => { const b = L.box(i); return b.x + b.w/2; };
  const surface = i => L.ty + L.th - look[i].level*L.th*.9;
  function splash(x, y, n, v){ if(!reduced) for(let k = 0; k < n; k++) spray.push({x, y, vx:(Math.random()-.5)*v, vy:-60 - Math.random()*v*.6, r:2 + Math.random()*3.5}); }
  function follow(dt){
    st.svcs.forEach((s, i) => {
      const k = look[i], down = s.down > 0, ease = r => reduced ? 1 : 1 - Math.exp(-dt*r);
      if(s.q > k.q){ k.slosh = Math.min(1.4, k.slosh + .6); splash(midX(i), surface(i), 5, 130); }
      if(down && !k.down){ k.slosh = 1.8; splash(midX(i), L.ty, 22, 330); }
      k.q = s.q; k.down = down; k.slosh = reduced ? 0 : k.slosh*Math.exp(-dt*1.5);
      k.level += (Math.max(0, s.q - s.prog)/CAP - k.level)*ease(12);
      k.warm += ((down || s.q + s.inflight >= CAP) - k.warm)*ease(9);
    });
    for(let i = spray.length; i--;){ const p = spray[i]; p.vy += 700*dt; p.x += p.vx*dt; p.y += p.vy*dt; p.r *= Math.exp(-dt); if(p.y > L.ty + L.th || p.r < 1) spray.splice(i, 1); }
  }
  // A request is a drop of water that drains as its time runs out.
  function drop1(x, y, r, left, col, back, t, seed){
    const shape = () => { ctx.beginPath(); for(let k = 0; k <= 36; k++){ const a = k/36*F.TAU, m = r*(1 + (reduced ? 0 : .05*Math.sin(a*3 + t*2.4 + seed) + .03*Math.sin(a*2 - t*3))); ctx.lineTo(x + Math.cos(a)*m, y + Math.sin(a)*m); } ctx.closePath(); };
    shape(); ctx.fillStyle = back; ctx.fill();
    ctx.save(); shape(); ctx.clip(); ctx.fillStyle = col; const top = y + r*1.1 - Math.max(.16, left)*r*2.2;
    ctx.beginPath(); ctx.moveTo(x - r*1.2, y + r*1.3); for(let k = 0; k <= 8; k++) ctx.lineTo(x - r*1.2 + k*r*.3, top + (reduced ? 0 : Math.sin(k*1.1 + t*4 + seed)*1.4)); ctx.lineTo(x + r*1.2, y + r*1.3); ctx.closePath(); ctx.fill(); ctx.restore();
  }

  function draw(){
    if(!st) reset();
    const c = colors(), mono = c.mono || 'monospace', disp = c.disp || 'sans-serif', t = st.t/1000;
    const {W, H, tall} = L, BLUE = F.rgb(F.BLUE), CORAL = F.rgb(F.CORAL);
    if(st.t < vt) calmLook();
    follow(Math.min(.05, (st.t - vt)/1000)); vt = st.t;
    const text = (str, x, y, size, col, bold, align) => { ctx.font = `${bold ? '600 ' : ''}${size}px ${mono}`; ctx.fillStyle = col; ctx.textAlign = align || 'left'; ctx.fillText(str, x, y); ctx.textAlign = 'left'; };
    ctx.save();
    ctx.fillStyle = c.paper; ctx.fillRect(0,0,W,H);
    if(st.shake > 0 && !reduced) ctx.translate((Math.random()-.5)*4, (Math.random()-.5)*4);
    ctx.textBaseline = 'alphabetic'; ctx.lineJoin = 'round';
    // HUD
    text(`Served ${st.served}`, L.m, 18, 13, c.ink, true);
    text('Error budget', W - L.m - 146, 18, 12, c.muted, false, 'right');
    for(let k = 0; k < BUDGET; k++) pill(W - L.m - 136 + k*14, 10, 10, 8, k < BUDGET - st.dropped ? c.ok : c.coralSoft);
    // gateway: the row of waiting requests, next one first
    text(`Gateway queue ${st.q.length}/${QMAX}`, L.m, 46, 12, c.muted);
    for(let k = 0; k < QMAX; k++){
      const r = st.q[k], x = L.qx + k*L.qs;
      if(!r){ ctx.fillStyle = c.panel; F.circle(ctx, x, L.qy, L.qr*.45); ctx.fill(); continue; }
      const left = 1 - r.age/TTL;
      drop1(x, L.qy, L.qr, left, left > .5 ? BLUE : left > .25 ? c.rise : CORAL, c.panel, t, k*1.7);
      if(k === 0){ ctx.strokeStyle = c.ink; ctx.lineWidth = 1.5; F.circle(ctx, x, L.qy, L.qr + 4); ctx.stroke(); text('Next', x, L.qy + L.qr + 18, 12, c.ink, true, 'center'); }
    }
    // tanks: the water is the work still waiting, four requests to the brim
    const labels = []; // drawn after the splashes, so water never covers them
    st.svcs.forEach((s, i) => {
      const label = (...a) => labels.push(a);
      const b = L.box(i), k = look[i], down = s.down > 0, n = s.q + s.inflight, x = b.x, w = b.w, top = surface(i), end = L.ty + L.th;
      label(`${i+1}  ${s.name}`.replace('  ', tall ? ' ' : '  '), x + 2, L.ty - (tall ? 26 : 10), tall ? 12 : 13, c.ink, true);
      if(tall) label(`${s.ms} ms`, x + 2, L.ty - 10, 12, c.muted); else label(`${s.ms} ms each`, x + w - 2, L.ty - 10, 12, c.muted, false, 'right');
      ctx.save(); rrect(x, L.ty, w, L.th, tall ? 20 : 28); ctx.fillStyle = c.panel; ctx.fill(); ctx.clip();
      ctx.fillStyle = c.soft; for(let q = 1; q <= CAP; q++) ctx.fillRect(x, end - q/CAP*L.th*.9, w, 1.5); // one line per request
      for(const [lift, a, sp] of [[9, .4, 1.4], [0, 1, 1.9]]){
        if(k.level < .004 && !k.slosh) break;
        ctx.beginPath(); ctx.moveTo(x, end);
        for(let p = 0; p <= 36; p++){ const u = p/36, amp = reduced ? 0 : Math.min(1, k.level*6); ctx.lineTo(x + u*w, top - lift*Math.min(1, k.level*6) + amp*(Math.sin(u*8 + t*sp + i)*(2 + k.slosh*6) + Math.sin(u*17 - t*3.1)*k.slosh*4)); }
        ctx.lineTo(x + w, end); ctx.closePath(); ctx.fillStyle = F.rgb(F.blend(F.BLUE, F.CORAL, k.warm), a); ctx.fill();
      }
      ctx.restore();
      if(down){
        pill(x + 6, L.ty - 5, w - 12, 12, s.flash > 0 ? c.red : c.ink); // the lid slams shut
        label('Breaker open', x + w/2, end - 34, tall ? 12 : 13, c.ink, true, 'center'); label(`${(s.down/1000).toFixed(1)}s`, x + w/2, end - 16, 12, c.ink, false, 'center');
      } else label(`${n} of ${CAP}`, x + w/2, end - 16, 12, c.ink, n >= CAP, 'center');
    });
    // requests on their way: a splash of water that arcs from the gateway into its tank
    st.pk.forEach(p => {
      const x1 = midX(p.i), y1 = surface(p.i);
      for(let k = 0; k < 6; k++){
        const u = p.t - k*.05; if(u < 0) break;
        const v = 1 - u, x = v*v*L.qx + 2*v*u*x1 + u*u*x1, y = v*v*L.qy + 2*v*u*(L.qy - 6) + u*u*y1;
        ctx.fillStyle = BLUE; F.circle(ctx, x, y, (tall ? 7 : 9)*(1 - k*.13)); ctx.fill();
      }
    });
    spray.forEach(p => { ctx.fillStyle = BLUE; F.circle(ctx, p.x, p.y, p.r); ctx.fill(); });
    labels.forEach(a => text(...a));
    // footer
    text(`T+${Math.floor(t)}s`, L.m, L.fy, 12, c.muted);
    if(st.spike > 0 && st.phase === 'run') text('Traffic spike', L.m + 60, L.fy, 12, c.red, true);
    if(st.msgT > 0 && st.phase === 'run' && st.msg !== 'Traffic spike') text(st.msg, L.mx, L.my, 12, c[st.msgC] || c.muted, false, tall ? 'left' : 'right');
    // overlay
    if(st.phase !== 'run'){
      ctx.fillStyle = c.paper; ctx.globalAlpha = .7; ctx.fillRect(0,0,W,H); ctx.globalAlpha = 1;
      const bw = Math.min(380, W - 32), bh = 224, bx = (W - bw)/2, by = (H - bh)/2;
      ctx.fillStyle = c.panel; rrect(bx, by, bw, bh, 20); ctx.fill();
      ctx.textAlign = 'center'; ctx.fillStyle = c.ink;
      ctx.font = `500 28px ${disp}`;
      ctx.fillText(st.phase === 'over' ? 'Error budget spent' : st.phase === 'paused' ? 'Paused' : 'Traffic Router', W/2, by + 46);
      let lines;
      if(st.phase === 'over'){
        const tip = st.served >= 120 ? ['That would hold up at','27k requests a minute.'] : st.served >= 60 ? ['Solid. Watch the slow','service during spikes.'] : ['Tip: keep Recs light.','It is the slowest service.'];
        lines = [`Served ${st.served} requests`, `in ${Math.floor(st.t/1000)} seconds.`, ...tip];
      } else lines = ['Send each request to a service','before it times out.','Full service = breaker opens.','10 drops = game over.'];
      ctx.font = `13px ${mono}`; ctx.fillStyle = c.muted;
      lines.forEach((t, k) => ctx.fillText(t, W/2, by + 78 + k*19));
      pill(W/2 - 90, by + bh - 56, 180, 40, c.ink);
      ctx.fillStyle = c.paper; ctx.font = `600 14px ${mono}`;
      ctx.fillText(st.phase === 'over' ? 'Play again' : st.phase === 'paused' ? 'Resume' : 'Start', W/2, by + bh - 31);
      ctx.textAlign = 'left';
    }
    ctx.restore();
  }
  function loop(now){
    cancelAnimationFrame(raf);
    const step = t => {
      const dt = Math.min(50, t - last); last = t;
      if(st.phase === 'run') update(dt);
      draw();
      if(st.phase === 'run') raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  }
  function resume(){ st.phase = 'run'; last = performance.now(); loop(last); }
  function pause(){ if(st && st.phase === 'run'){ st.phase = 'paused'; cancelAnimationFrame(raf); draw(); } }
  function hit(e){
    const r = cv.getBoundingClientRect(), x = (e.clientX - r.left) * L.W / r.width, y = (e.clientY - r.top) * L.H / r.height, BOX = L.box;
    if(st.phase === 'paused'){ resume(); return; }
    if(st.phase !== 'run'){ start(); return; }
    for(let i = 0; i < 3; i++){ const b = BOX(i); if(x >= b.x && x <= b.x+b.w && y >= b.y && y <= b.y+b.h){ route(i); return; } }
  }
  cv.addEventListener('pointerdown', e => { e.preventDefault(); cv.focus({preventScroll:true}); hit(e); });
  document.querySelectorAll('[data-route]').forEach(b => b.addEventListener('click', () => {
    if(st.phase === 'paused') resume(); else route(+b.dataset.route);
  }));
  window.addEventListener('keydown', e => {
    if(e.target.tagName === 'INPUT') return;
    const r = $('#game').getBoundingClientRect(); if(r.bottom < 0 || r.top > innerHeight) return;
    if(['1','2','3'].includes(e.key)){ e.preventDefault(); if(st.phase === 'paused') resume(); else route(+e.key - 1); }
    else if(e.key === ' ' && document.activeElement === cv){ e.preventDefault(); if(st.phase === 'paused') resume(); else if(st.phase !== 'run') start(); }
  });
  document.addEventListener('visibilitychange', () => { if(document.hidden) pause(); });
  size(); reset(); draw();
  let rzT; window.addEventListener('resize', () => { clearTimeout(rzT); rzT = setTimeout(() => { size(); draw(); }, 120); });
  if(document.fonts) document.fonts.load('500 26px "Schibsted Grotesk"').then(() => draw()).catch(() => {});
  return {pause, draw, redraw(){ size(); draw(); }};
})();
