"use strict";
/* =========================================================
   GAME 5: WHICH INDEX?
   Eight slow queries. Pick the index that reads the least.
   Page counts were measured, not estimated: PostgreSQL 16, made-up data, EXPLAIN (ANALYZE, BUFFERS).
   ========================================================= */
const WI = (() => {
  const NONE = 'No new index', TABLE = {orders:{rows:'1,000,000', pages:12628}, users:{rows:'500,000', pages:5150}, products:{rows:'200,000', pages:3735}};
  // options: [index, pages read, index size in MB if the question is about size]. The first one is right.
  const QS = [
    {id:'lookup', idea:'Index the column you filter on', table:'orders', about:'Show one customer their orders.',
      sql:'SELECT * FROM orders\nWHERE customer_id = 4211', options:[['(customer_id)', 27], ['(created_at)', 12628], ['(status)', 12628], [NONE, 12628]],
      why:'The index keeps each customer’s orders together, so PostgreSQL goes straight to these 24. The other indexes are sorted by columns this query never mentions.'},
    {id:'range', idea:'Exact matches first, then ranges', table:'orders', about:'Show one customer their orders since July.',
      sql:'SELECT * FROM orders\nWHERE customer_id = 4211\nAND created_at >= \'2026-07-01\'', options:[['(customer_id, created_at)', 10], ['(created_at, customer_id)', 954], ['(created_at)', 4029], [NONE, 12628]],
      why:'Put the column you match exactly first, then the range. With created_at first, PostgreSQL has to look through everyone’s orders since July to find these 7.'},
    {id:'sort', idea:'One index can filter and sort', table:'orders', about:'Show a store its ten biggest orders.',
      sql:'SELECT * FROM orders\nWHERE store_id = 42\nORDER BY total DESC LIMIT 10', options:[['(store_id, total)', 15], ['(store_id)', 4186], ['(total)', 1998], [NONE, 12628]],
      why:'This index already has each store’s orders sorted by total, so PostgreSQL reads ten and stops. With only one of the columns, it has to sort or skip thousands of orders.'},
    {id:'function', idea:'Index the expression, not just the column', table:'users', about:'Find a user by email, ignoring capital letters.',
      sql:'SELECT * FROM users\nWHERE lower(email) = \'priya.250004@example.com\'', options:[['(lower(email))', 4], ['(email)', 5150], [NONE, 5150]],
      why:'An index on email stores the address as it was typed, but this query searches for the lowercase version. Index the same expression the query uses.'},
    {id:'like', idea:'Searching inside text needs a different index', table:'products', about:'Search for a word anywhere in a product’s name.',
      sql:'SELECT * FROM products\nWHERE name LIKE \'%walnut%\'', options:[['GIN (name gin_trgm_ops)', 122], ['(name)', 3735], ['(name text_pattern_ops)', 3735], [NONE, 3735]],
      why:'A normal index is sorted from the first letter, so it can’t find a word in the middle. A trigram index, from the pg_trgm extension, stores every three-character piece of the name.'},
    {id:'boolean', idea:'Sometimes the answer is no index', table:'users', about:'Export every active user. That’s 95% of them.',
      sql:'SELECT * FROM users\nWHERE is_active', options:[[NONE, 5150], ['(is_active)', 5150], ['(id) WHERE is_active', 5150]],
      why:'Nearly every row matches, so reading the whole table is the quickest way. PostgreSQL ignored both indexes, and they would still take up space and slow down writes.'},
    {id:'partial', idea:'Index only the rows you need', table:'orders', about:'Show the 50 oldest unpaid orders. Only 1 order in 200 is unpaid.', ask:'Which index reads the least and stays small?',
      sql:'SELECT * FROM orders\nWHERE status = \'unpaid\'\nORDER BY created_at LIMIT 50', options:[['(created_at) WHERE status = \'unpaid\'', 42, .1], ['(status, created_at)', 43, 30], ['(status)', 4136, 7], ['(created_at)', 153, 21]],
      why:'A partial index holds only the unpaid orders, already in date order. (status, created_at) reads about as little, but takes up 30 MB instead of 0.1 MB.'},
    {id:'covering', idea:'Let the index answer by itself', table:'orders', about:'Add up everything one store has sold.',
      sql:'SELECT sum(total) FROM orders\nWHERE store_id = 42', options:[['(store_id) INCLUDE (total)', 24], ['(store_id)', 4186], ['(total)', 12628], ['(total, store_id)', 3835]],
      why:'The index holds both the store and the total, so PostgreSQL never has to open the table. This depends on the table being vacuumed regularly.'}
  ];
  const num = n => n.toLocaleString('en-US'), el = id => $('#wi-' + id), buttons = () => [...document.querySelectorAll('.wi-pick')];
  let round = QS, at = 0, right = 0, missed = [], options = [], answered = false, best = Math.min(QS.length, +(store.get('cp-wi-best') || 0));

  // one tank per side; the water is the share of the table that was read
  const tanks = ['a', 'b'].map(k => { const s = {level:0, to:0}; s.redraw = Fluid.animate(el(k + '-tank').firstElementChild, (g, w, h, dt, t) => Fluid.tank(g, 0, 0, w, h, s, dt, t, colors().panel)); return s; });

  const shuffle = a => { for(let i = a.length; i-- > 1;){ const j = Math.random()*(i+1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
  function hud(){ el('at').textContent = `Question ${Math.min(at + 1, round.length)} of ${round.length}`; el('right').textContent = right; el('best').textContent = `${best} of ${QS.length}`; }
  function show(focus){
    const q = round[at], T = TABLE[q.table]; answered = false;
    options = shuffle(q.options.filter(o => o[0] !== NONE)).concat(q.options.filter(o => o[0] === NONE)); // "No new index" always comes last
    el('about').textContent = q.about; el('sql').textContent = q.sql; el('table').textContent = `The ${q.table} table has ${T.rows} rows in ${num(T.pages)} pages.`; el('ask').textContent = q.ask || 'Which index makes it read the least?';
    el('picks').replaceChildren(...options.map((o, i) => {
      const b = document.createElement('button'), k = document.createElement('span'), t = document.createElement('span'), m = document.createElement('span');
      b.type = 'button'; b.className = 'btn wi-pick'; k.className = 'kbd'; k.textContent = i + 1; t.className = 'wi-name'; t.textContent = o[0]; m.className = 'wi-mark'; b.append(k, t, m); b.addEventListener('click', () => pick(i)); return b;
    }));
    el('result').hidden = true; el('end').hidden = true; el('question').hidden = false; tanks.forEach(s => { s.level = 0; });
    hud(); if(focus) el('about').focus({preventScroll:true});
  }
  function side(k, title, o, q){
    const all = TABLE[q.table].pages, s = tanks[k === 'a' ? 0 : 1];
    el(k + '-title').textContent = title; el(k + '-name').textContent = o[0]; el(k + '-pages').textContent = `${num(o[1])} of ${num(all)} pages` + (o[2] ? `, ${o[2]} MB index` : '');
    s.level = 0; s.to = o[1]/all; s.redraw();
  }
  function pick(i){
    if(answered || !options[i]) return; answered = true;
    const q = round[at], mine = options[i], good = q.options[0], ok = mine === good;
    if(ok) right++; else missed.push(q);
    buttons().forEach((b, n) => { b.setAttribute('aria-disabled', 'true'); b.classList.toggle('on', options[n] === good); b.lastChild.textContent = options[n] === good ? (ok ? 'Your pick, and the best' : 'Best') : n === i ? 'Your pick' : ''; });
    el('verdict').textContent = ok ? 'Yes.' : 'Not this one.'; el('why').textContent = q.why;
    el('result').hidden = false;
    // a right answer is compared with having no index, or with the tempting one when "no index" is right
    const other = ok ? q.options.find(o => o[0] === (good[0] === NONE ? '(is_active)' : NONE)) || q.options[2] : mine;
    side('a', ok ? 'Instead of' : 'Your pick', other, q); side('b', ok ? 'Your pick' : 'Best', good, q);
    el('next').textContent = at + 1 < round.length ? 'Next question' : 'See your score';
    hud(); el('next').focus({preventScroll:true}); el('result').scrollIntoView({block:'nearest', behavior:reduced ? 'auto' : 'smooth'});
  }
  function next(){
    if(!answered) return;
    if(++at < round.length){ show(true); $('#game').scrollIntoView({block:'start', behavior:reduced ? 'auto' : 'smooth'}); return; }
    at = round.length - 1; const full = round === QS;
    if(full && right > best){ best = right; store.set('cp-wi-best', best); }
    el('question').hidden = true; el('end').hidden = false;
    el('score').textContent = `${right} of ${round.length} right`;
    el('note').textContent = missed.length ? (missed.length === 1 ? 'One idea to go over:' : 'Ideas to go over:') : full ? 'All eight. Your database would like to thank you.' : 'You got every one you missed before.';
    el('ideas').replaceChildren(...missed.map(q => { const li = document.createElement('li'); li.textContent = q.idea; return li; }));
    el('retry').hidden = !missed.length; el('retry').textContent = missed.length === 1 ? 'Retry the one I missed' : `Retry the ${missed.length} I missed`;
    hud(); el('score').focus({preventScroll:true}); $('#game').scrollIntoView({block:'nearest', behavior:reduced ? 'auto' : 'smooth'});
  }
  function start(qs){ round = qs; at = 0; right = 0; missed = []; show(true); }

  el('next').addEventListener('click', next);
  el('retry').addEventListener('click', () => start(missed.slice()));
  el('again').addEventListener('click', () => start(QS));
  window.addEventListener('keydown', e => {
    if(e.repeat || e.metaKey || e.ctrlKey || e.altKey || !el('end').hidden || answered) return;
    const r = $('#game').getBoundingClientRect(); if(r.bottom < 0 || r.top > innerHeight) return;
    if(/^[1-4]$/.test(e.key) && options[+e.key - 1]){ e.preventDefault(); pick(+e.key - 1); }
  });
  show(false);
  return {QS, TABLE, state:() => ({at, right, answered, options, missed:missed.map(q => q.id)})};
})();
