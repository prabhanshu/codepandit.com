"use strict";
/* =========================================================
   GAME 1: TRAFFIC ROUTER
   ========================================================= */
const TR = (() => {
  const cv = $('#tr-canvas'), ctx = cv.getContext('2d');
  const CAP = 4, BUDGET = 10, QMAX = 11, TTL = 6500;
  const SVC = [{name:'Rails API', ms:620},{name:'Search', ms:900},{name:'Recs (slow)', ms:1450}];
  // m margin, gap between services, nx/ny/nr the next request, w* the ones waiting behind it, ty/th the services, fy footer, my message
  const layout = o => { const w = (o.W - o.m*2 - o.gap*2)/3; return {...o, box:i => ({x:o.m + i*(w + o.gap), y:o.ty - o.head, w, h:o.th + o.head})}; };
  const WIDE = layout({tall:false, W:720, H:408, m:12, gap:20, nx:360, ny:64, nr:20, wx:408, wy:64, ws:29, wr:10, ty:134, th:232, head:26, fy:396, mx:708, my:396});
  const TALL = layout({tall:true, W:360, H:500, m:8, gap:10, nx:180, ny:100, nr:17, wx:112, wy:58, ws:25, wr:9, ty:182, th:264, head:40, fy:468, mx:8, my:490});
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
  function calmLook(){ look = SVC.map(() => ({shift:0, land:0, warm:0, q:0, down:false})); spray.length = 0; vt = 0; }
  calmLook();
  const midX = i => { const b = L.box(i); return b.x + b.w/2; };
  const PAD = 8, slotH = () => (L.th - PAD*(CAP+1))/CAP, slotY = k => L.ty + L.th - (k+1)*(slotH() + PAD); // k = 0 is the bottom space
  const landing = i => slotY(Math.min(CAP-1, st.svcs[i].q)) + slotH()/2;
  function splash(x, y, n, v){ if(!reduced) for(let k = 0; k < n; k++) spray.push({x, y, vx:(Math.random()-.5)*v, vy:-60 - Math.random()*v*.6, r:2 + Math.random()*3.5}); }
  function follow(dt){
    st.svcs.forEach((s, i) => {
      const k = look[i], down = s.down > 0, ease = r => reduced ? 1 : 1 - Math.exp(-dt*r);
      if(s.q > k.q){ k.land = 1; splash(midX(i), slotY(s.q-1) + 4, 5, 130); }
      if(s.q < k.q) k.shift = 1; // one finished, the rest move down
      if(down && !k.down) splash(midX(i), L.ty, 22, 330);
      k.q = s.q; k.down = down; k.shift *= 1 - ease(14); k.land *= 1 - ease(6);
      k.warm += ((down || s.q + s.inflight >= CAP) - k.warm)*ease(12);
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
    // the next request sits in the middle, with the others lined up behind it
    const tone = left => left > .5 ? BLUE : left > .25 ? c.rise : CORAL, low = L.ny + L.nr + 5, path = (i, u, end, y0) => { const v = 1 - u, x1 = midX(i); return [v*v*L.nx + 2*v*u*x1 + u*u*x1, v*v*y0 + 2*v*u*low + u*u*end]; };
    text(tall ? `Waiting ${st.q.length}/${QMAX}` : `Waiting ${st.q.length} of ${QMAX}`, L.m, tall ? L.wy + 4 : L.ny + 4, 12, st.q.length > QMAX - 3 ? c.red : c.muted, st.q.length > QMAX - 3);
    st.svcs.forEach((s, i) => { // faint routes from the next request to each service
      ctx.strokeStyle = c.soft; ctx.lineWidth = 2; ctx.setLineDash(s.down > 0 ? [3,7] : []);
      ctx.beginPath(); for(let k = 0; k <= 20; k++) ctx.lineTo(...path(i, k/20, L.ty - L.head + 2, low)); ctx.stroke(); ctx.setLineDash([]);
    });
    for(let k = 1; k < QMAX; k++){
      const r = st.q[k], x = L.wx + (k-1)*L.ws;
      if(!r){ ctx.fillStyle = c.panel; F.circle(ctx, x, L.wy, 3); ctx.fill(); continue; }
      const left = 1 - r.age/TTL; drop1(x, L.wy, L.wr, left, tone(left), c.panel, t, k*1.7);
    }
    ctx.fillStyle = c.paper; F.circle(ctx, L.nx, L.ny, L.nr + 6); ctx.fill();
    ctx.strokeStyle = st.q.length ? c.ink : c.soft; ctx.lineWidth = 2; F.circle(ctx, L.nx, L.ny, L.nr + 5); ctx.stroke();
    if(st.q.length){ const left = 1 - st.q[0].age/TTL; drop1(L.nx, L.ny, L.nr, left, tone(left), c.panel, t, 0); }
    text('Next', L.nx - L.nr - 14, L.ny + 4, 13, st.q.length ? c.ink : c.muted, true, 'right');
    // services: four spaces each. A request fills one space, and the bottom one drains while it is worked on
    const labels = [], lids = []; // drawn after the splashes, so water never covers them
    st.svcs.forEach((s, i) => {
      const label = (...a) => labels.push(a), b = L.box(i), k = look[i], down = s.down > 0, full = s.q + s.inflight >= CAP, x = b.x, w = b.w, sh = slotH(), rad = Math.min(16, sh/2);
      const water = F.rgb(F.blend(F.BLUE, F.CORAL, k.warm)), state = full && !down ? ['Full', c.red, true] : [tall ? `${s.ms} ms` : `${s.ms} ms each`, c.muted, false];
      label(`${i+1} ${s.name}`, x + 2, L.ty - (tall ? 26 : 10), tall ? 12 : 13, c.ink, true);
      if(tall) label(state[0], x + 2, L.ty - 10, 12, state[1], state[2]); else label(state[0], x + w - 2, L.ty - 10, 12, state[1], state[2], 'right');
      ctx.fillStyle = k.warm > .5 ? c.coralSoft : c.panel; rrect(x, L.ty, w, L.th, 22); ctx.fill();
      for(let q = 0; q < CAP; q++){ ctx.fillStyle = c.paper; ctx.globalAlpha = .75; rrect(x + PAD, slotY(q), w - PAD*2, sh, rad); ctx.fill(); ctx.globalAlpha = 1; }
      ctx.save(); rrect(x, L.ty, w, L.th, 22); ctx.clip();
      for(let q = 0; q < s.q; q++){
        const y = slotY(q) - k.shift*(sh + PAD), left = q === 0 ? 1 - s.prog : 1, squash = q === s.q - 1 ? k.land : 0, top = y + sh*(1 - left), amp = reduced || left > .97 ? 0 : 2.2;
        ctx.save(); rrect(x + PAD - squash*3, y + squash*4, w - PAD*2 + squash*6, sh - squash*4, rad); ctx.clip(); ctx.fillStyle = water;
        ctx.beginPath(); ctx.moveTo(x, y + sh + 6); for(let p = 0; p <= 24; p++) ctx.lineTo(x + p/24*w, top + Math.sin(p*.7 + t*5 + i)*amp); ctx.lineTo(x + w, y + sh + 6); ctx.closePath(); ctx.fill(); ctx.restore();
      }
      ctx.restore();
      if(down){ // the lid slams shut
        lids.push([x - 2, L.ty - 4, w + 4, 28, s.flash > 0 ? c.red : c.ink]);
        label(tall ? `Breaker ${(s.down/1000).toFixed(1)}s` : `Breaker open ${(s.down/1000).toFixed(1)}s`, x + w/2, L.ty + 14, 12, c.paper, true, 'center');
      }
    });
    // requests on their way
    st.pk.forEach(p => {
      for(let k = 5; k >= 0; k--){ const u = p.t - k*.045; if(u < 0) continue; const [x, y] = path(p.i, u, landing(p.i), L.ny); ctx.fillStyle = BLUE; F.circle(ctx, x, y, (tall ? 9 : 12)*(1 - k*.14)); ctx.fill(); }
    });
    spray.forEach(p => { ctx.fillStyle = BLUE; F.circle(ctx, p.x, p.y, p.r); ctx.fill(); });
    lids.forEach(a => pill(...a)); labels.forEach(a => text(...a));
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
      } else lines = ['Press 1, 2 or 3, or tap a service,','to send it the next request.','Each holds 4. A 5th trips its breaker.','Lose 10 requests and it’s over.'];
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
