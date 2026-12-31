"use strict";
/* The model that made things up: a trigram language model counted from the sentences below, with temperature and top-p sampling. */
(() => {
const $ = id => document.getElementById(id);
const pct = v => v > 0 && v < .01 ? '<1%' : Math.round(v * 100) + '%';
const store = { get(k) { try { return localStorage.getItem(k) } catch { return null } }, set(k, v) { try { localStorage.setItem(k, v) } catch {} } };

/* ---------- Next word: a real trigram model, counted from this text ---------- */
const CORPUS = `the server crashed because the disk was full
the server crashed because the deploy was bad
the server crashed because the memory ran out
the server was slow because the cache was empty
the server was slow because the database was busy
the database crashed because the disk was full
the database was slow because the index was missing
the database was busy because the cache was empty
the cache was empty because the server restarted
the cache was full so old keys were dropped
the queue was full because the worker crashed
the queue was slow because one customer sent a million jobs
the worker crashed because the memory ran out
the worker was stuck because the lock was never released
the deploy was bad because the test was skipped
the deploy failed because the migration was slow
the migration was slow because the table was huge
the index was missing because the migration failed
the engineer fixed the server and went to sleep
the engineer fixed the query and the page was fast
the engineer restarted the worker and the queue drained
the engineer restarted the database and lost the cache
the engineer rolled back the deploy and the errors stopped
the customer sent a million jobs and the queue was full
the customer was happy because the page was fast
the page was slow because the query read the whole table
the page was fast because the cache was warm
the test was skipped because the engineer was tired
the alert fired because the disk was full
the alert fired and the engineer fixed the server`.split('\n');
const END = '.', C = [{}, {}, {}], bump = (o, k, w) => { (o[k] ||= {})[w] = (o[k][w] || 0) + 1; };
for (const l of CORPUS) { const w = ['^', '^', ...l.split(' '), END]; for (let i = 2; i < w.length; i++) { bump(C[0], '', w[i]); bump(C[1], w[i - 1], w[i]); bump(C[2], w[i - 2] + ' ' + w[i - 1], w[i]); } }
const VOC = Object.keys(C[0]['']);
function base(words) {
  const w = ['^', '^', ...words], a = w.at(-2), b = w.at(-1), sets = [C[0][''], C[1][b], C[2][a + ' ' + b]], wt = [.02, .33, .65];
  const tot = sets.map(s => s ? Object.values(s).reduce((x, y) => x + y, 0) : 0), sum = wt.reduce((x, y, i) => x + (tot[i] ? y : 0), 0);
  return VOC.map(v => [v, sets.reduce((p, s, i) => p + (tot[i] ? wt[i] * (s[v] || 0) / tot[i] : 0), 0) / sum]);
}
function dist(words, T, P) {
  let d = base(words).sort((a, b) => b[1] - a[1]);
  if (T === 0) d = d.map(([w], i) => [w, i ? 0 : 1]);
  else { d = d.map(([w, p]) => [w, p ** (1 / T)]); const z = d.reduce((s, x) => s + x[1], 0); d = d.map(([w, p]) => [w, p / z]); }
  let c = 0; d = d.map(([w, p]) => { const keep = c < P - 1e-9 && p > 0; c += p; return [w, p, keep]; });
  const z = d.reduce((s, x) => s + (x[2] ? x[1] : 0), 0); return d.map(([w, p, k]) => [w, k ? p / z : 0, k]);
}
const START = ['the', 'server']; let words = [...START], odd = false, touched = false, prev = null; const done = new Set((store.get('cp-word') || '').split(',').filter(Boolean));
const over = () => words.at(-1) === END || words.length >= 24, TT = () => +$('n-t').value, PP = () => +$('n-p').value;
const GOALS = [['same', 'Make it repeat itself', 'Get the same finished sentence twice in a row without choosing words yourself.'], ['odd', 'Steer it with one word', 'Tap a word with less than a 10% chance, then let the model finish.'], ['new', 'Catch it inventing', 'Finish a sentence that isn’t in the training text.']];
function lesson(note = '') {
  const fin = over();
  $('n-text').innerHTML = words.map((w, i) => w === END ? '.' : `${i && w !== END ? ' ' : ''}<span class="${i >= START.length && i === words.length - 1 ? 'new' : ''}">${w}</span>`).join('') + (fin ? '' : ' <span class="cur" aria-hidden="true"></span>');
  $('n-note').textContent = note; $('n-tv').textContent = TT().toFixed(1); $('n-pv').textContent = PP().toFixed(2);
  const d = fin ? [] : dist(words, TT(), PP()).slice(0, 6);
  $('n-tk').innerHTML = (fin ? Array(6).fill(['', 0, false]) : d).map(([w, p, k], i) => `<button id="n-w${i}" class="${k ? '' : 'cut'}" ${fin ? 'disabled aria-label="Sentence finished"' : ''}><i style="height:${p * 100}%;${p ? '' : 'border:0'}"></i><b>${w === END ? '(end)' : w}</b><span>${fin ? '' : pct(p)}</span></button>`).join('');
  d.forEach(([w, p], i) => $('n-w' + i).onclick = () => { touched = true; if (p < .1) odd = true; add(w); $('n-w' + i)?.focus({ preventScroll: true }); });
  $('n-one').disabled = $('n-all').disabled = fin;
  $('n-goals').innerHTML = GOALS.map(([k, a, b]) => `<li class="${done.has(k) ? 'ok' : ''}"><b>${done.has(k) ? 'Done: ' : ''}${a}</b>${b}</li>`).join('');
}
function sample() { let r = Math.random(); const d = dist(words, TT(), PP()); for (const [w, p] of d) if ((r -= p) <= 0 && p) return w; return d[0][0]; }
function add(w) { words.push(w); lesson(over() ? finish() : ''); }
function finish() {
  if (words.at(-1) !== END) return 'It lost the thread and never reached an end, so we stopped it. Real models have a length limit for the same reason.';
  const s = words.slice(0, -1).join(' '), known = CORPUS.includes(s), same = !touched && s === prev;
  if (same) done.add('same'); if (odd) done.add('odd'); if (!known) done.add('new'); prev = touched ? null : s; store.set('cp-word', [...done].join());
  return (known ? 'This sentence is in the training text, word for word.' : 'This sentence was never in the training text. The model made it up from familiar pieces.') + (same ? ' It’s also the same as last time.' : '');
}
const restart = () => { words = [...START]; odd = touched = false; };
$('n-one').onclick = () => add(sample());
$('n-all').onclick = () => { while (!over()) words.push(sample()); lesson(finish()); };
$('n-reset').onclick = () => { restart(); lesson(); }; $('n-t').oninput = $('n-p').oninput = () => lesson($('n-note').textContent);
$('n-corpus').innerHTML = CORPUS.map(l => `<li>${l}.</li>`).join('');

lesson();
})();
