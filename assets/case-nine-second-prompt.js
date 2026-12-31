"use strict";
/* The prompt that took nine seconds: one prompt's journey through an AI application. Engine in cases.js.
   State: inst, docs, hist: tokens from each tap in the request on screen. histAvg: history in an average request, which is what the bill uses. */
(() => {
const { num, clamp, css: { INK, INK2, PAPER, PANEL, SOFT, DROP, BAD, OK } } = Cases, { BLUE, CORAL, CALM, rgb, TAU } = Fluid;
const MONTH = 600000, ANSWER = 400, SHARE = .2; // questions a month, tokens in an answer, share of questions about refunds

/* ---------- The model: what one request costs and how long it takes ---------- */
function run(s) {
  const tokens = s.inst + s.docs + s.hist, fresh = tokens - (s.cached ? s.inst : 0), small = s.small || (s.routed && s.refund);
  const hit = s.answers && s.refund, out = s.out || ANSWER;
  const read = small ? .3 + fresh / 30000 : .7 + fresh / 10000, wait = s.queue && s.peak ? 1.5 : 0;
  const full = hit ? .1 : wait + read + out / (small ? 150 : 50), first = hit ? .1 : s.stream ? wait + read : full;
  // At the peak, a prompt with fewer uncached tokens fits more requests under the provider's limit.
  const refused = s.peak && !s.queue && !s.limit ? (s.storm ? .7 : s.cached ? .3 : .45) : 0;
  return { tokens: hit ? 0 : tokens, fresh, small, hit, first, full, err: refused, slow: first > (wait ? 5 : 3.5) };
}
function bill(s) {
  const input = s.inst * (s.cached ? .1 : 1) + s.docs + s.histAvg, each = (input * 4 + (s.out || ANSWER) * 20) / 1e6 * (s.small ? 1 / 3 : 1);
  return Math.round((MONTH * each * (1 - (s.answers || 0)) * (1 - (s.routed ? SHARE * 2 / 3 : 0)) + (s.extra || 0)) / 10) * 10;
}
const secs = v => v.toFixed(1) + ' s';
const meters = s => { const r = run(s); return [['First word after', secs(r.first), r.slow], ['Full answer after', secs(r.full), r.full > 11 || (r.slow && !s.stream)],
  ['Tokens sent per request', num(r.tokens), r.tokens > 30000], ['Failed requests', Math.round(r.err * 100) + '%', r.err > 0]]; };

/* ---------- The scene: user, app, prompt with three taps, answer cache, queue, model and the way back ---------- */
function draw({ g, W, H, t, dt, lv, font, face, still }, s) {
  const r = run(s), wide = W >= 620;
  // Wide: one row, left to right. Narrow: two rows, so the journey turns back under itself.
  const P = wide ? { user: [.06, .5], app: [.2, .5], prompt: [.39, .5], cache: [.575, .5], queue: [.735, .5], model: [.9, .5] }
                 : { user: [.12, .35], app: [.36, .35], prompt: [.69, .35], cache: [.8, .755], queue: [.5, .755], model: [.2, .755] };
  const tw = wide ? Math.min(92, W * .115) : Math.min(82, W * .24), th = wide ? 96 : 64, pw = wide ? tw * 1.45 : Math.min(130, W * .36), ph = wide ? 156 : 96;
  const at = k => [P[k][0] * W, P[k][1] * H], floor = H * (wide ? .87 : .95), lane = wide ? at('user')[0] : 10;
  const ease = (k, to) => lv[k] = still || lv[k] == null ? to : lv[k] + (to - lv[k]) * (1 - Math.exp(-dt * 3.5));
  const text = (str, x, y, px, max) => { font(px); if (max) font(Math.min(px, px * max / g.measureText(str).width)); g.textAlign = 'center'; g.lineJoin = 'round'; g.lineWidth = 6; g.strokeStyle = PAPER; g.fillStyle = INK; if (!max) g.strokeText(str, x, y); g.fillText(str, x, y); };
  const path = pts => { const len = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1])), all = len.reduce((a, b) => a + b, 0);
    return { all, at: d => { let i = 0; d = clamp(d, 0, all); while (i < len.length - 1 && d > len[i]) d -= len[i++]; const k = len[i] ? d / len[i] : 0, a = pts[i], b = pts[i + 1]; return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; } }; };
  const pipe = (pts, w = 14) => { g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = PANEL; g.stroke(); };
  const flow = (pts, n, bad = 0, speed = 70) => { const p = path(pts); for (let i = 0; i < n; i++) { const [x, y] = p.at((t * speed / p.all + (i + .5) / n) % 1 * p.all); g.beginPath(); g.arc(x, y, 4, 0, TAU); g.fillStyle = i < Math.round(bad * n) ? BAD : DROP; g.fill(); } };
  const many = n => clamp(Math.round(Math.sqrt(n) / 16), 2, 12);

  // Pipes, then what moves through them
  const legs = [['user', 'app'], ['app', 'prompt'], ['prompt', 'cache'], ['cache', 'queue'], ['queue', 'model']].map(l => l.map(at));
  const from = r.hit ? 'cache' : 'model', [bx, by] = at(from), [ux, uy] = at('user');
  const back = [[bx, by + th / 2], [bx, floor], [lane, floor], [lane, wide ? uy + 74 : uy], ...(wide ? [] : [[ux, uy]])];
  legs.forEach(l => pipe(l)); pipe(back, 12);
  flow(legs[0], 1); flow(legs[1], 1); flow(legs[2], many(r.hit ? 1 : r.tokens), r.hit ? 0 : r.err);
  if (!r.hit) { flow(legs[3], many(r.tokens), r.err); flow(legs[4], many(r.tokens), r.err, s.storm ? 190 : 70); }
  // Words on the way back: one at a time when streaming, all in one block when not
  const p = path(back), words = Math.round(p.all / 26), sent = r.hit || s.stream;
  for (let i = 0; i < (sent ? words : 9); i++) {
    if (sent && i % 10 < r.err * 10) continue; // refused requests send no words
    const d = sent ? (t * 60 + i * p.all / words) % p.all : (t * 60 + p.all * .3) % (p.all + 90) - i * 10; if (d < 0 || d > p.all) continue;
    const [x, y] = p.at(d), [u, v] = p.at(d + 1), [m, n] = p.at(d - 1), a = Math.atan2(v - n, u - m), w = [5, 8, 6][i % 3];
    g.beginPath(); g.moveTo(x - Math.cos(a) * w / 2, y - Math.sin(a) * w / 2); g.lineTo(x + Math.cos(a) * w / 2, y + Math.sin(a) * w / 2); g.lineWidth = 5; g.strokeStyle = INK2; g.stroke();
  }

  // User
  (wide ? [-46, 0, 46] : [0]).forEach((dy, i, all) => face(ux, uy + dy + (still ? 0 : Math.sin(t * 2 + i) * 2), s.leak || r.slow || (r.err > 0 && i < Math.max(1, r.err * all.length))));
  text('User', ux, uy - (wide ? 80 : 32), wide ? 15 : 14);

  // A vessel of water. off: a step that isn't built yet
  const tank = (k, name, note, load, o = {}) => {
    const [cx, cy] = at(k), w = o.w || tw, h = o.h || th, x = cx - w / 2, y = cy - h / 2, l = ease(k, clamp(load, 0, 1)), top = y + h - l * h * .92, dry = l < .01;
    const water = (fill, lift) => { g.beginPath(); g.moveTo(x, y + h); for (let i = 0; i <= 30; i++) g.lineTo(x + i / 30 * w, lift + (still ? 0 : Math.sin(i * .35 + t * 2 + cx) * 2.5)); g.lineTo(x + w, y + h); g.fillStyle = fill; g.fill(); };
    g.save(); g.beginPath(); g.roundRect(x, y, w, h, 18); g.fillStyle = o.off ? PAPER : PANEL; g.fill(); g.clip();
    if (!dry) { water(rgb(o.hot ? CORAL : o.calm ? CALM : BLUE), top); const c = ease(k + 'Calm', o.part || 0); if (c > .01) water(rgb(CALM), y + h - l * h * .92 * c); }
    g.restore(); g.beginPath(); g.roundRect(x, y, w, h, 18); g.lineWidth = 2; g.strokeStyle = o.off ? SOFT : INK; g.stroke();
    text(name, cx, o.under ? y + h + 20 : y - 10, wide ? 15 : 14); if (note) text(note, cx, cy + 6, 16, w - 14);
    return top;
  };
  tank('app', 'App', s.apps > 1 ? 'more idle' : 'idle', .08);
  // The Prompt's level is the square root of its tokens, so 2,000 and 40,000 can both be seen.
  const level = Math.sqrt(r.tokens / 44000), [cx, cy] = at('prompt');
  const top = tank('prompt', 'Prompt', '', level, { w: pw, h: ph, under: true, hot: r.tokens > 30000, part: s.cached && r.tokens ? s.inst / r.tokens : 0 });
  const gap = wide ? Math.max(78, W * .11) : Math.min(66, W * .182), rim = cy - ph / 2, ty = wide ? 34 : 15;
  [['Instructions', s.inst, s.cached], ['History', s.hist, false], ['Documents', s.docs, false]].forEach(([name, n, calm], i) => {
    n = r.hit ? 0 : n; const x = cx + (i - 1) * gap, inside = cx + (i - 1) * pw * .28, spout = rim - (wide ? 16 : 12), neck = ty + (wide ? 26 : 21);
    g.beginPath(); g.moveTo(x, neck); g.lineTo(inside, spout); g.lineWidth = wide ? 12 : 9; g.lineCap = 'round'; g.strokeStyle = SOFT; g.stroke();
    const w = ease('tap' + i, n ? clamp(Math.sqrt(n) / 13, 2, 14) : 0);
    if (w > .5) { g.beginPath(); for (let y = spout; y <= top; y += 6) g.lineTo(inside + (still ? 0 : Math.sin(y * .12 - t * 7 + i) * 1.2), y); g.lineTo(inside, Math.max(spout, top)); g.lineWidth = w; g.strokeStyle = rgb(calm ? CALM : BLUE); g.stroke(); }
    text(name, x, ty, wide ? 14 : 12); text(calm && n ? (wide ? num(n) + ' ' : '') + 'cached' : num(n), x, ty + (wide ? 17 : 14), wide ? 13 : 11);
  });
  text(num(r.tokens), cx, cy + 6, wide ? 22 : 18, pw - 14); // keep the number in front of the falling water
  tank('cache', 'Answer cache', s.answers ? s.leak ? 'mixed up' : 'refunds' : 'not built', s.answers ? .55 : 0, { off: !s.answers, calm: !s.leak, hot: s.leak });
  tank('queue', 'Queue', s.queue ? s.peak ? 'waiting' : 'clear' : 'not built', s.queue ? s.peak ? .6 : .12 : 0, { off: !s.queue, calm: true });
  tank('model', r.small ? 'Small model' : 'Model', r.err ? '429' : r.hit ? 'not called' : 'writing', r.hit ? .05 : r.err ? 1 : s.peak ? .8 : .4, { hot: r.err > 0 });
}

const before = s => s.small ? 'You moved to the smaller model, so the bill started lower, but it has doubled all the same. ' : '';
Cases.play({ id: 'nine-second-prompt', title: 'The prompt that took nine seconds', sub: 'AI in production: one prompt’s journey, and five places it goes wrong.', next: ['/cases/made-things-up/', 'Next case: the model that made things up'],
  start: { inst: 1500, docs: 500, hist: 0, histAvg: 0, apps: 1 },
  system: { run, bill, meters, draw, label: 'One prompt’s journey from the user through the app, prompt, answer cache, queue and model, and the answer coming back. The water in the prompt shows how many tokens are sent.' },
  note: 'Prices, speeds, limits and customer counts are round game numbers, not a quote from any provider: $4 per million tokens sent, $20 per million written, and 50 tokens written a second. Cached instructions cost a tenth, and the smaller model costs a third. Small extra charges, such as writing to the cache, are left out.',
  rounds: [
  { title: 'Nine seconds of nothing', set: {}, story: 'Customers ask a question and look at a blank box for about nine seconds. Then the whole answer appears at once, and many have already left.',
    say: ['Time to first token', 'Time to first token and total time are different numbers. Streaming doesn’t make the model faster, but it fixes the one users feel.'],
    o: [['Add app servers', 0, { apps: 2 }, 'They were idle. The app spends those nine seconds waiting for the model, which writes a 400-token answer at 50 tokens a second. That alone is eight seconds.', { v: 'Still nine seconds.', lost: 200, min: 10 }],
        ['Show the answer as it’s written', 2, { stream: true }, 'The model’s API can send each piece of text as soon as it’s written, and the app passes it on. The first words arrive in under a second. The full answer takes as long as before, but people are reading instead of waiting.'],
        ['Switch to a smaller, faster model', 1, { small: true }, 'The full answer now takes three seconds, and each one costs a third as much. The answers are worse too: it misses details in harder questions, and some customers give up on it.', { lost: 400 }]] },
  { title: 'The bill doubled and traffic didn’t', set: { inst: 6000 }, story: s => before(s) + 'Over a few months the instructions and tool definitions grew from 1,500 tokens to 6,000. Every request sends all of them again, for the same 20,000 questions a day.',
    say: ['Cache the stable prefix', 'With long instructions and short answers, input dominates the cost. So I cache the stable start of the prompt and keep it byte-identical, with anything that changes after it.'],
    o: [['Turn on prompt caching for the instructions', 2, { cached: true }, 'The provider keeps its work on the start of the prompt and charges far less to reuse it. It only matches if that part is exactly the same each time, so the date and the customer’s name go after it. One changed character near the top and everything behind it is paid for in full.'],
        ['Delete half the instructions', 1, { inst: 3000 }, 'The bill falls. But some of those lines were there for a reason, and the assistant now promises refunds it shouldn’t and answers questions it should pass to a person.', { lost: 300 }],
        ['Cap answers at 100 tokens', 0, { out: 100 }, 'Written tokens were only about a quarter of the bill, so it barely moves. Answers now stop in the middle of a sentence, and customers ask again.', { v: 'Wrong tap.', lost: 250, min: 10 }]] },
  { title: 'Long chats get slow', set: { hist: 33500, histAvg: 8000 }, story: s => `Customers now stay for longer chats, and every turn sends the whole conversation again. By turn 30, the request on screen is ${num(s.inst + s.docs + 33500)} tokens, and ` + (s.stream ? 'even with streaming the first word is slow again.' : 'even the smaller model is slow to answer.'),
    say: ['A budget for history', 'The model has no memory between requests. The app resends the history every time, so history needs a budget: recent turns word for word, older ones summarised.'],
    o: [['Keep only the last four messages', 1, { hist: 1500, histAvg: 1200 }, 'Fast and cheap. But the customer gave their order number in the first message, and now the assistant asks for it again.', { lost: 350 }],
        ['Move to a model with a bigger context window', 0, {}, 'The request already fitted. The trouble is reading it and paying for it on every turn. A bigger window lets the chat grow further, so cost and delay grow with it.', { v: 'It fits, and it’s still slow.', lost: 200, min: 20 }],
        ['Summarise older turns, keep recent ones in full', 2, { hist: 3000, histAvg: 2000, extra: 300 }, 'Older turns become a short summary that keeps facts like the order number, and the last few stay word for word. The summary is an extra model call, so you make it now and then, not on every turn.']] },
  { title: 'Monday, 9 am', set: s => ({ hist: s.histAvg, peak: true }), story: s => `Questions arrive in bursts, and the model provider refuses some of them with “429 too many requests”. ${s.cached ? 'About 3 in 10 fail. It would be worse, but this provider doesn’t count cached tokens towards the limit.' : 'Nearly half fail, because every request sends its full instructions and uses up the token limit faster.'}`,
    say: ['A rate-limited dependency', 'A model API is a shared, rate-limited dependency, so I treat it like one: queue requests, back off when it refuses, and add jitter so retries don’t arrive together.'],
    o: [['Queue requests, and retry with growing random waits', 2, { queue: true }, 'Each retry waits longer than the last, plus a random amount so they don’t all return together. If the provider says how long to wait, use that. The bursts are short, so the queue clears in seconds, and the customer sees that the assistant is working. If you were over the limit all day, you’d need a higher one.'],
        ['Retry straight away until it works', 0, { storm: true }, 'Every refused request comes straight back and joins the new ones. Refused requests can count towards the limit too, so now even more of them fail.', { v: 'You made it worse.', min: 15 }],
        ['Pay for a higher rate limit', 1, s => ({ limit: true, extra: (s.extra || 0) + 2000 }), 'The refusals stop. You pay for the higher limit all month to cover one busy hour, and a bigger Monday would hit the new limit as well.']] },
  { title: 'The same question 4,000 times a day', set: { peak: false, refund: true, hist: 0 }, story: '“What is your refund policy?” is one in five of all your questions. The answer is the same for everyone, and the model writes it from scratch each time.',
    say: ['What’s safe to cache', 'Answer caching is only safe for answers that are the same for everyone. I never cache anything that used a customer’s account, and I clear the cache when the policy changes.'],
    o: [[s => s.small ? 'Send simple questions to an even smaller model' : 'Send simple questions to a smaller, cheaper model', 1, { routed: true }, 'A refund question doesn’t need the bigger model, so this works. It saves less than a cache would, because you still pay for all 4,000 requests. You also need something to decide which questions are simple.'],
        ['Cache every answer by its question text', 0, { answers: .35, leak: true }, 'A customer asks “Where is my order?” and gets the answer saved for someone else, with that person’s name and address in it. The words were the same, but the right answer wasn’t.', { v: 'You leaked customer data.', lost: 2000, min: 60 }],
        ['Cache answers that need no personal data', 2, { answers: SHARE }, 'The refund answer comes back at once and the model isn’t called. Anything that looked at an account is never saved. When the policy changes, you clear the saved answer.']] }
] });
})();
