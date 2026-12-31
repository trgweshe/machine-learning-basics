/* Go dojo: application */
{
const E = createGoEngine(), D = createDrills(E), tutor = createTutor({ lessons: LESSONS, openings: OPENINGS });
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const pairs = s => { const a = (s || '').split(' ').filter(Boolean), o = []; for (let i = 0; i < a.length; i += 2) o.push([a[i], a[i + 1]]); return o; };
const col = c => c === 'B' ? 1 : 2, nameC = c => c === 1 ? 'Black' : 'White';

/* ---------- Saved progress (this browser only) ---------- */
const KEY = 'go-dojo-1';
let store = {}; try { store = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { }
store = { lessons: {}, prob: {}, drill: {}, joseki: {}, guess: {}, lesson: 'liberties', auto: true, ...store };
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { } };

/* ---------- Engine in a worker, with a fallback on the page ---------- */
const Brain = (() => {
  let w = null, id = 0; const wait = new Map();
  const ready = () => { if (!E.net && typeof NET !== 'undefined') E.loadNet(NET); };
  const local = (t, a) => new Promise(r => setTimeout(() => { ready(); r(run(E, t, a)); }, 30));
  function run(e, t, a) {
    const b = e.setup({ size: a.size, b: a.b, w: a.w }); b.ko = a.ko; b.koFor = a.koFor;
    const o = a.opts || {}; if (o.banned) o.banned = new Set(o.banned);
    return t === 'move' ? e.genmove(b, a.color, o) : e.estimate(b, a.color, o);
  }
  try {
    const src = `${createGoEngine.toString()}\nconst e=createGoEngine();${typeof NET === 'undefined' ? '' : `e.loadNet(${JSON.stringify(NET)});`}const run=${run.toString()};onmessage=m=>{try{postMessage({id:m.data.id,r:run(e,m.data.t,m.data.a)})}catch(x){postMessage({id:m.data.id,err:String(x)})}}`;
    w = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
    w.onmessage = m => { const f = wait.get(m.data.id); wait.delete(m.data.id); if (f) m.data.err ? f.no(new Error(m.data.err)) : f.ok(m.data.r); };
    w.onerror = () => { w = null; for (const f of wait.values()) local(f.t, f.a).then(f.ok, f.no); wait.clear(); };
  } catch { w = null; }
  return (t, board, color, opts) => {
    const n = c => board.points.filter(p => board.cells[p] === c).map(p => board.name(p)).join(' ');
    const a = { size: board.size, b: n(1), w: n(2), ko: board.ko, koFor: board.koFor, color, opts };
    return w ? new Promise((ok, no) => { wait.set(++id, { ok, no, t, a }); w.postMessage({ id, t, a }); }) : local(t, a);
  };
})();

/* ---------- Shared view state ---------- */
let sec = null, secId = '', B = new E.Board(19), auto = store.auto, timer = 0, token = 0;
const view = new BoardView($('#board'), p => { if (sec.play) { stopAuto(); sec.play(p); } });
const paint = o => view.render({ board: B, ...o });
const say = (html, isHtml) => { const n = $('#say'); if (n) isHtml ? n.innerHTML = html : n.textContent = html; };
const btn = (id, label, cls = '', extra = '') => `<button type="button" id="${id}" class="${cls}" ${extra}>${label}</button>`;
function panel(html) { $('#panel').innerHTML = html; $('#panel').scrollTop = 0; }
function on(id, f) { const e = $('#' + id); if (e) e.addEventListener('click', f); }
// On phones the page scrolls: bring the board back when it is needed
const showResult = () => { const n = $('#panel'), a = $('#act'); if (a && n.scrollHeight > n.clientHeight) n.scrollTop = Math.max(0, a.offsetTop + a.offsetHeight + 16 - n.clientHeight); };
const toBoard = () => { if (scrollY > 0) scrollTo(0, 0); };
function bar(html) { $('#bar').innerHTML = html; }

/* ---------- Autopilot ---------- */
function setAuto(v) { auto = v; store.auto = v; save(); const b = $('#auto'); if (b) { b.setAttribute('aria-pressed', v); b.textContent = v ? 'Pause' : sec.autoLabel || 'Autoplay'; } plan(300); }
function stopAuto() { if (auto) setAuto(false); }
function plan(ms) {
  clearTimeout(timer); if (!auto || !sec.tick) return;
  timer = setTimeout(() => { if (document.activeElement === $('#q') && $('#q').value || document.hidden) return plan(1500); sec.tick(); }, ms);
}
const readTime = t => 1600 + (t || '').length * 42;
const autoBtn = () => btn('auto', auto ? 'Pause' : sec.autoLabel || 'Autoplay', '', `aria-pressed="${auto}"`);

/* ---------- Learn ---------- */
const Learn = {
  tick() { this.step(1, true); },
  show(id) {
    const l = this.l = LESSONS.find(x => x.id === id) || LESSONS.find(x => x.id === store.lesson) || LESSONS[0];
    store.lesson = l.id; save(); this.i = 0; this.frames = this.build(l);
    const st = STAGES.find(s => s.id === l.stage), n = LESSONS.filter(x => store.lessons[x.id]).length;
    panel(`<div><p class="sub">${st.name} · ${st.level}</p><h2>${l.title}</h2></div><p id="say"></p><div id="act" class="btns"></div><p class="key" id="key" hidden></p>
      <details ${matchMedia('(min-width:861px)').matches ? 'open' : ''}><summary>All lessons (${n} of ${LESSONS.length} finished)</summary>${STAGES.map(s => `<h3>${s.name}</h3><ul class="list">${LESSONS.filter(x => x.stage === s.id).map(x => `<li><button type="button" data-go="learn-${x.id}" aria-current="${x === l}">${x.title}<small class="${store.lessons[x.id] ? 'done' : ''}">${store.lessons[x.id] ? 'Done' : ''}</small></button></li>`).join('')}</ul>`).join('')}</details>`);
    bar(btn('prev', 'Back') + `<span id="count"></span>` + btn('next', 'Next') + autoBtn());
    on('prev', () => { stopAuto(); this.step(-1); }); on('next', () => { stopAuto(); this.step(1); }); on('auto', () => setAuto(!auto));
    this.draw();
  },
  // Every step becomes a full position, so stepping back is free
  build(l) {
    let pos = l; if (l.problem) { const p = PROBLEMS.find(p => p.title === l.problem); pos = { size: 9, b: p.b, w: p.w }; }
    let b = E.setup({ size: l.size, b: pos.b, w: pos.w }), last = 0; const fr = [];
    for (const s of l.steps) {
      if (s.set) { b = E.setup({ size: l.size, ...s.set }); last = 0; }
      const mv = pairs(s.m); b = b.clone();
      const sub = [];
      for (const [c, n] of mv) { b.play(b.at(n), col(c)); last = b.at(n); sub.push({ b: b.clone(), last }); }
      const f = { t: s.t, mark: s.mark, b, last, sub, ask: s.ask };
      fr.push(f);
      if (s.ask) { b = b.clone(); last = b.at(s.ask.ok[0]); b.play(last, col(s.ask.to)); f.after = { b, last }; }
    }
    return fr;
  },
  draw(answered) {
    const f = this.f = this.frames[this.i], tk = ++token; this.done = !!answered; this.busy = false;
    $('#count').textContent = `${this.i + 1} / ${this.frames.length}`;
    $('#prev').disabled = this.i === 0; $('#next').textContent = this.i === this.frames.length - 1 && (!f.ask || answered) ? 'Next lesson' : 'Next';
    const end = this.i === this.frames.length - 1; $('#key').hidden = !end; $('#key').textContent = this.l.key;
    if (end && !store.lessons[this.l.id]) { store.lessons[this.l.id] = 1; save(); }
    say(f.t); $('#act').innerHTML = '';
    if (f.ask && !answered) { B = f.b; paint({ view: this.l.view, last: f.last, marks: f.mark, turn: col(f.ask.to) }); $('#act').innerHTML = `<b>${nameC(col(f.ask.to))} to play. Tap the board.</b>`; return plan(readTime(f.t) + 3500); }
    if (f.sub.length > 1) { // play the moves one after another
      this.busy = true; let k = 0;
      const go = () => { if (tk !== token) return; B = f.sub[k].b; k++; this.busy = k < f.sub.length; paint({ view: this.l.view, last: f.sub[k - 1].last, marks: this.busy ? {} : f.mark }); if (this.busy) setTimeout(go, 650); };
      go();
    } else { B = f.b; paint({ view: this.l.view, last: f.last, marks: f.mark }); }
    plan(readTime(f.t) + f.sub.length * 650);
  },
  reveal(p, right) {
    const f = this.f; ++token; this.done = true; let b = f.after.b, last = f.after.last;
    if (p) { b = f.b.clone(); b.play(p, col(f.ask.to)); last = p; }
    B = b; paint({ view: this.l.view, last }); $('#act').innerHTML = `<span class="${right ? 'good' : ''}">${right ? 'Correct.' : 'The move is ' + b.name(last) + '.'}</span> ${f.ask.why}`;
    if (this.i === this.frames.length - 1) $('#next').textContent = 'Next lesson';
    plan(readTime(f.ask.why));
  },
  play(p) {
    const f = this.f; if (!f.ask || this.done || B.cells[p]) return;
    if (!f.b.legal(p, col(f.ask.to))) { $('#act').innerHTML = '<span class="bad">That move is not legal.</span>'; return; }
    if (f.ask.ok.includes(B.name(p))) return this.reveal(p, true);
    this.miss = (this.miss || 0) + 1;
    $('#act').innerHTML = `<span class="bad">${B.name(p)} is not the move.</span> Try again, or press Next to see it.`;
  },
  step(d, isAuto) {
    const f = this.f; if (d > 0 && f.ask && !this.done) return this.reveal(0, false);
    if (this.i + d < 0) return;
    if (this.i + d >= this.frames.length) {
      const n = LESSONS.indexOf(this.l) + 1;
      return n < LESSONS.length ? go('learn-' + LESSONS[n].id) : isAuto ? go('open-' + OPENINGS[0].id) : go('open');
    }
    this.i += d; this.draw();
  },
  hint() { const f = this.f; return f.ask && !this.done ? `The move here is ${f.ask.ok[0]}. ${f.ask.why}` : null; },
  context() { return `Lesson "${this.l.title}", step ${this.i + 1}: ${this.f.t}`; },
};

/* ---------- Openings ---------- */
const Open = {
  tick() { if (this.test) return; if (this.i >= this.mv.length) { const n = OPENINGS.indexOf(this.o) + 1; return n < OPENINGS.length ? go('open-' + OPENINGS[n].id) : go('games-' + GAMES[0].id); } this.i++; this.draw(); },
  show(id) {
    const o = this.o = OPENINGS.find(x => x.id === id) || OPENINGS[0]; this.mv = pairs(o.moves); this.i = 0; this.test = false;
    const list = (k, t) => `<h3>${t}</h3><ul class="list">${OPENINGS.filter(x => x.kind === k).map(x => `<li><button type="button" data-go="open-${x.id}" aria-current="${x === o}">${x.name}<small class="done">${store.joseki[x.id] ? 'Memorised' : ''}</small></button></li>`).join('')}</ul>`;
    panel(`<div><p class="sub">${o.kind === 'joseki' ? 'Corner opening (joseki)' : 'Whole-board opening (fuseki)'}${o.aka ? ' · ' + o.aka : ''}</p><h2>${o.name}</h2></div><p id="say"></p><div id="act" class="btns">${btn('test', 'Test my memory', 'main')}</div>
      <div class="key" id="key"><b>What comes next.</b> ${o.next}${o.source ? `<br><span class="sub">${o.source}</span>` : ''}</div>${list('joseki', 'Corners')}${list('fuseki', 'Whole board')}`);
    bar(btn('prev', 'Back') + `<span id="count"></span>` + btn('next', 'Next') + autoBtn());
    on('prev', () => { stopAuto(); this.test = false; if (this.i) this.i--; this.draw(); }); on('next', () => { stopAuto(); if (this.i < this.mv.length) { this.i++; this.draw(); } }); on('auto', () => { this.test = false; setAuto(!auto); });
    on('test', () => { stopAuto(); this.test = true; this.err = this.fails = 0; this.i = 0; this.draw(); toBoard(); });
    this.draw();
  },
  draw(note) {
    const b = new E.Board(19), marks = {}; let last = 0;
    this.mv.slice(0, this.i).forEach(([c, n], k) => { b.play(b.at(n), col(c)); last = b.at(n); if (b.cells[last]) marks[n] = String(k + 1); });
    B = b; const nx = this.mv[this.i]; paint({ view: this.o.view, last, marks, turn: this.test && nx ? col(nx[0]) : 0 });
    $('#count').textContent = `${this.i} / ${this.mv.length}`; $('#prev').disabled = !this.i; $('#next').disabled = this.i >= this.mv.length;
    let t;
    if (this.test) t = nx ? (note || `Play move ${this.i + 1} for ${nameC(col(nx[0]))}.`) : `Finished with ${this.err} mistake${this.err === 1 ? '' : 's'}.` + (this.err ? ' Try once more from the start.' : ' This one is memorised.');
    else { const m = this.i ? this.mv[this.i - 1] : null; t = (m ? `Move ${this.i}, ${nameC(col(m[0]))} ${m[1]}. ` : '') + (this.o.c[this.i] || ''); }
    say(t); $('#test').textContent = this.test ? 'Start the test again' : 'Test my memory';
    if (this.test && !nx && !this.err) { store.joseki[this.o.id] = 1; save(); }
    plan(this.i >= this.mv.length ? 6500 : Math.max(2200, readTime(t)));
  },
  play(p) {
    if (!this.test) return; const nx = this.mv[this.i]; if (!nx || B.cells[p]) return;
    if (B.name(p) === nx[1]) { this.i++; this.draw(this.i < this.mv.length ? 'Right. ' + (this.o.c[this.i] || '') + ` Now ${nameC(col(this.mv[this.i][0]))}.` : ''); }
    else { this.err++; this.fails = (this.fails || 0) + 1; say(`${B.name(p)} is not the book move. ` + (this.fails > 1 ? `It is ${nx[1]}. ${this.o.c[this.i + 1] || ''}` : 'Try again.')); if (this.fails > 1) this.fails = 0; }
  },
  hint() { const nx = this.mv[this.i]; return nx ? `The book move is ${nx[1]} for ${nameC(col(nx[0]))}. ${this.o.c[this.i + 1] || ''}` : 'The book line ends here. ' + this.o.next; },
  context() { return `Opening "${this.o.name}", after ${this.i} of these moves: ${this.o.moves}. Notes: ${this.o.next}`; },
};

/* ---------- Calculate ---------- */
const KINDS = [['life', 'Life and death'], ['ladder', 'Ladders'], ['race', 'Capturing races'], ['value', 'Move values'], ['count', 'Counting']];
const Calc = {
  autoLabel: 'Show me how',
  tick() { if (this.over) return this.next(); this.kind === 'life' ? this.solve() : this.answer(null); },
  show(k) { this.kind = KINDS.some(x => x[0] === k) ? k : 'life'; if (auto) { auto = false; } this.next(); },
  tabs() { return `<div class="tabs">${KINDS.map(([k, n]) => `<button type="button" data-go="calc-${k}" aria-pressed="${k === this.kind}">${n}</button>`).join('')}</div>`; },
  tally() { const d = store.drill[this.kind] || [0, 0]; return d[1] ? `${d[0]} right of ${d[1]}` : 'No answers yet'; },
  record(ok) { const d = store.drill[this.kind] = store.drill[this.kind] || [0, 0]; if (ok) d[0]++; d[1]++; save(); const t = $('#tally'); if (t) t.textContent = this.tally(); },
  bars() { bar(btn('next', 'Next problem') + (this.kind === 'life' ? btn('retry', 'Start again', 'lite') + btn('sol', 'Show answer', 'lite') : '') + autoBtn()); on('next', () => { stopAuto(); this.next(); }); on('retry', () => { stopAuto(); this.load(this.pr); }); on('sol', () => { stopAuto(); this.solve(); }); on('auto', () => setAuto(!auto)); },
  next() {
    ++token; this.over = false;
    if (this.kind === 'life') return this.load(this.choose());
    const q = this.q = this.kind === 'ladder' ? D.ladder() : this.kind === 'race' ? D.race() : this.kind === 'value' ? D.value() : D.count(COUNTING);
    this.t0 = Date.now();
    let head, text, opts;
    if (this.kind === 'ladder') { head = 'Does the ladder work?'; text = `Black moves first and tries to capture the White stone at ${q.target} in a ladder. Follow the diagonal and check every stone near it.`; opts = ['It works', 'It fails']; q.ans = q.works ? opts[0] : opts[1]; }
    else if (this.kind === 'race') { head = 'Who wins the race?'; text = 'Black to move. The marked groups are cut off and have no eyes. Everything around them is alive. Count the liberties.'; opts = ['Black wins', 'White wins', 'Seki']; q.ans = { win: opts[0], loss: opts[1], seki: opts[2] }[q.result]; }
    else if (this.kind === 'value') { head = 'What is it worth?'; text = q.q; opts = q.opts; }
    else { head = 'Count the board'; text = 'The game is over and no dead stones are left. Count stones plus territory, without komi. Who is ahead?'; opts = q.opts; }
    panel(`${this.tabs()}<div><p class="sub" id="tally">${this.tally()}</p><h2>${head}</h2></div><p id="say">${text}</p><div class="opts ${opts.some(o => o.length > 16) ? '' : 'two'}">${opts.map(o => `<button type="button" data-ans="${esc(o)}">${o}</button>`).join('')}</div><div id="act"></div>`);
    this.bars(); document.querySelectorAll('[data-ans]').forEach(b => b.addEventListener('click', () => { stopAuto(); this.answer(b.dataset.ans); }));
    B = this.kind === 'value' ? new E.Board(9) : E.setup(q); paint({ marks: this.kind === 'ladder' ? { [q.target]: '?' } : this.kind === 'race' ? { [q.black]: 'B', [q.white]: 'W' } : {} });
    plan(7000);
  },
  answer(a) {
    if (this.over) return; this.over = true; const q = this.q, ok = a === q.ans, s = ((Date.now() - this.t0) / 1000).toFixed(0);
    if (a !== null) this.record(ok);
    document.querySelectorAll('[data-ans]').forEach(b => { b.disabled = true; if (b.dataset.ans === q.ans) b.classList.add('right'); else if (b.dataset.ans === a) b.classList.add('wrong'); });
    const why = q.why || (q.works ? 'White runs out of board or liberties. Watch the line.' : 'A stone on the path gives White an extra liberty. Watch where the staircase breaks.');
    $('#act').innerHTML = (a === null ? '' : `<span class="${ok ? 'good' : 'bad'}">${ok ? `Correct, in ${s} seconds.` : 'Not this time.'}</span> `) + esc(why); showResult();
    if (this.kind === 'count') paint({ owner: q.owner, exact: true });
    if (this.kind === 'ladder') {
      const tk = ++token; let i = 0, c = 1; B = B.clone();
      const go = () => { if (tk !== token || i >= q.line.length) { if (tk === token) plan(3000); return; } const n = q.line[i++]; if (n !== 'pass') B.play(B.at(n), c); c = 3 - c; paint({ last: n === 'pass' ? 0 : B.at(n) }); setTimeout(go, 260); };
      setTimeout(go, 500);
    } else plan(readTime(why) + 1500);
  },
  hint() { return this.kind === 'life' ? (this.over ? null : `Try ${this.cur().find(k => k) || 'reading once more'}. That is the only first move that works.`) : this.over ? null : { ladder: 'Follow the two diagonals the staircase will use and look for any stone within one line of them.', race: 'Count each group’s outside liberties and the shared ones separately. With no more than one shared liberty, simply compare totals.', value: 'Gote: divide the difference by two. Ko: divide by three. Reverse sente: take the full difference.', count: 'Count only one colour, stones plus territory. Double it and subtract 81.' }[this.kind]; },
  context() { return this.kind === 'life' ? `Life-and-death problem, ${this.toText()}. Correct first move: ${this.pr.ans[0]} (proved by search).` : `Drill "${this.kind}". ${this.q.q || ''} Correct answer: ${this.q.ans}. ${this.q.why || ''}`; },

  /* life and death */
  toText() { const p = this.pr; return p.goal === 'kill' ? 'White to play and kill' : 'Black to play and live'; },
  choose() {
    const now = Date.now(), pr = store.prob;
    const due = PROBLEMS.filter(p => pr[p.id] && pr[p.id].due < now && p !== this.pr);
    if (due.length) return due.sort((a, b) => pr[a.id].due - pr[b.id].due)[0];
    return PROBLEMS.find(p => !pr[p.id] && p !== this.pr) || PROBLEMS[Math.floor(Math.random() * PROBLEMS.length)];
  },
  load(p) {
    ++token; this.pr = p; this.c = p.goal === 'kill' ? 2 : 1; this.over = false; this.tried = false; B = E.setup(p); this.lastM = 0;
    const solved = PROBLEMS.filter(x => store.prob[x.id]?.ok).length;
    panel(`${this.tabs()}<div><p class="sub">Problem ${PROBLEMS.indexOf(p) + 1} of ${PROBLEMS.length} · level ${p.level} of 5 · ${solved} solved</p><h2>${this.toText()}</h2></div><p id="say">Read it out before you touch the board. The computer answers with its strongest resistance.</p><div id="act"></div>
      <details><summary>Choose a problem</summary><div class="btns" id="plist">${PROBLEMS.map((x, i) => `<button type="button" data-p="${i}" aria-label="Problem ${i + 1}${store.prob[x.id]?.ok ? ', solved' : ''}" class="${store.prob[x.id]?.ok ? 'good' : ''}">${i + 1}</button>`).join('')}</div></details>`);
    document.querySelectorAll('[data-p]').forEach(b => b.addEventListener('click', () => { stopAuto(); this.load(PROBLEMS[+b.dataset.p]); toBoard(); }));
    this.bars(); this.show9(); plan(6000);
  },
  show9() { paint({ last: this.lastM, turn: this.over ? 0 : this.c }); },
  solver() { const p = this.pr; return new E.Solver(B, B.at(p.target), p.region.split(' ').map(n => B.at(n)), p.attacker, 3e5); },
  cur() { if (B.cells[B.at(this.pr.target)] !== 1) return []; const f = this.solver().firstMoves(this.c); return Object.keys(f).filter(k => f[k] === 'win'); },
  mark(ok) { const r = store.prob[this.pr.id] || { box: 0 }, first = !this.tried; if (first) { r.box = ok ? Math.min(5, r.box + 1) : 0; r.due = Date.now() + (ok ? [0, 1, 3, 7, 16, 35][r.box] * 864e5 : 6e5); if (ok) r.ok = 1; store.prob[this.pr.id] = r; save(); this.record(ok); } this.tried = true; },
  // The reply that makes the solver work hardest while still forcing an answer
  reply() {
    const o = 3 - this.c, s = this.solver(); let best = 0, bn = -1;
    if (B.cells[B.at(this.pr.target)] !== 1) return 0;
    for (const p of s.order(o)) {
      const u = B.play(p, o); if (!u) continue;
      if (B.cells[B.at(this.pr.target)] === 1) { const t = this.solver(); if (t.outcome(o) !== 'loss') { t.outcome(this.c); if (t.nodes > bn) { bn = t.nodes; best = p; } } }
      B.undo(u);
    }
    return best;
  },
  play(p) {
    if (this.kind !== 'life' || this.over) return;
    if (B.cells[p]) return;
    if (!this.pr.region.split(' ').includes(B.name(p))) return say('That point is outside the problem. Everything outside is alive and settled.');
    B = B.clone(); if (!B.play(p, this.c)) return say('That move is not legal.');
    this.lastM = p; const tgt = B.at(this.pr.target), o = 3 - this.c, r = B.cells[tgt] !== 1 ? 'loss' : this.solver().outcome(o);
    if (r !== 'loss') {
      this.mark(false); const mine = B.name(p), f = B.cells[tgt] === 1 ? this.solver().firstMoves(o) : {}, ans = Object.keys(f).find(k => f[k] === r);
      if (ans) { B = B.clone(); this.lastM = B.at(ans); B.play(this.lastM, o); }
      this.over = true; this.show9();
      say(`<span class="bad">${mine} does not work.</span> ` + (r === 'ko' ? 'It only leads to a ko, and there is a move that wins without one.' : ans ? `${nameC(o)} answers at ${ans}, and the group ${this.pr.goal === 'kill' ? 'lives' : 'dies'}.` : `The group ${this.pr.goal === 'kill' ? 'lives' : 'dies'} as it stands.`) + ' Press “Start again”.', true); return plan(5000);
    }
    const a = this.reply();
    if (!a) return this.win();
    this.show9(); const tk = ++token; this.over = true;
    setTimeout(() => { if (tk !== token) return; this.over = false; B = B.clone(); B.play(a, o); this.lastM = a; say(`<span class="good">Right so far.</span> ${nameC(o)} resists at ${B.name(a)}. Continue.`, true); this.show9(); if (auto) plan(1600); }, 450);
  },
  win() { this.mark(true); this.over = true; this.show9(); say(`<span class="good">Solved.</span> The group is ${this.pr.goal === 'kill' ? 'dead' : 'alive'}. ${this.pr.why || 'Nothing the opponent plays now needs an answer.'}`, true); plan(5000); },
  solve() {
    if (this.over) return; this.tried = true; const m = this.cur()[0]; if (!m) return this.win();
    const was = B, k = store.drill.life; this.play(B.at(m)); if (B !== was && !this.over) return;
  },
};

/* ---------- Professional games ---------- */
const Games = {
  tick() { if (this.guess) return; if (this.i >= this.mv.length) { const n = GAMES.indexOf(this.g) + 1; return go(GAMES[n] ? 'games-' + GAMES[n].id : 'learn-' + LESSONS[0].id); } this.to(this.i + 1); },
  show(id) {
    const g = this.g = (id === 'mine' && this.mine) || GAMES.find(x => x.id === id) || GAMES[0]; this.mv = g.list || pairs(g.moves); this.i = 0; this.guess = false; this.pts = 0; this.n = 0;
    this.pos = [E.setup({ size: g.size || 19, b: g.b, w: g.w })]; this.lasts = [0];
    for (const [c, n] of this.mv) { const b = this.pos[this.pos.length - 1].clone(); let l = 0; if (n === 'pass') b.pass(); else { l = b.at(n); if (!b.play(l, col(c))) break; } this.pos.push(b); this.lasts.push(l); }
    this.mv = this.mv.slice(0, this.pos.length - 1);
    panel(`<div><p class="sub">${esc(g.event)}${g.date ? ', ' + esc(g.date) : ''}</p><h2>${esc(g.black)} – ${esc(g.white)}</h2><p class="sub">Black – White. Result ${esc(g.result)}.</p></div>
      <p id="say"></p><div id="act"></div>${g.an ? '<div><svg id="graph" role="img" aria-label="Score lead by move"></svg><p class="sub">Score lead by KataGo at a quick setting, first 110 moves. Up is good for Black. Differences under three points mean little. Tap to jump.</p></div>' : ''}
      <div class="btns">${btn('guess', 'Guess the next move', 'main')}</div>${g.note ? `<p class="key">${g.note}</p>` : ''}
      <h3>Games</h3><ul class="list">${GAMES.map(x => `<li><button type="button" data-go="games-${x.id}" aria-current="${x === g}">${x.black} – ${x.white}<small>${x.date.slice(0, 4)}</small></button></li>`).join('')}</ul>
      <details><summary>Study your own game (SGF)</summary><textarea id="sgf" aria-label="SGF text" placeholder="Paste the SGF text of a game"></textarea><p class="btns" style="margin-top:8px">${btn('load', 'Open game')}<span id="sgfmsg" class="bad"></span></p></details>`);
    bar(btn('first', 'Start', 'lite') + btn('prev', 'Back') + `<span id="count"></span>` + btn('next', 'Next') + btn('plus', '+10', 'lite') + autoBtn());
    const nav = f => () => { stopAuto(); this.guess = false; f(); };
    on('first', nav(() => this.to(0))); on('prev', nav(() => this.to(this.i - 1))); on('next', nav(() => this.to(this.i + 1))); on('plus', nav(() => this.to(this.i + 10))); on('auto', () => { this.guess = false; setAuto(!auto); });
    on('guess', () => { stopAuto(); this.guess = !this.guess; this.pts = this.n = 0; if (this.i >= this.mv.length) this.i = 0; this.to(this.i); toBoard(); });
    on('load', () => { try { const s = E.parseSgf($('#sgf').value); if (!s.moves.length && !s.b) throw new Error('That record has no moves.'); this.mine = { id: 'mine', size: s.size, b: s.b, w: s.w, list: s.moves, black: s.info.PB || 'Black', white: s.info.PW || 'White', event: s.info.EV || 'Your game', date: s.info.DT || '', result: s.info.RE || 'unknown', cm: s.comments }; this.show('mine'); } catch (e) { $('#sgfmsg').textContent = e.message; } });
    if (g.an) { const gr = $('#graph'); gr.addEventListener('click', e => { stopAuto(); const r = gr.getBoundingClientRect(); this.guess = false; this.to(Math.round((e.clientX - r.left) / r.width * (g.an.length - 1))); }); }
    this.to(0);
  },
  note(i) {
    const g = this.g, m = this.mv[i - 1]; if (!i) return 'Use Autoplay to watch the game, or cover the next move and guess it. Guessing trains your eye far more than watching.';
    let t = `Move ${i}: ${nameC(col(m[0]))} ${m[1]}.`;
    const A = g.an; if (g.cm && g.cm[i]) t += ' ' + g.cm[i];
    if (A && A[i] && A[i - 1]) {
      const s = m[0] === 'B' ? 1 : -1, loss = (A[i - 1][0] - A[i][0]) * s, top = A[i - 1][1].split(' ')[0].split(':')[0];
      const cap = this.pos[i - 1].points.filter(p => this.pos[i - 1].cells[p]).length + 1 - this.pos[i].points.filter(p => this.pos[i].cells[p]).length;
      if (cap > 0) t += ` It captures ${cap} stone${cap > 1 ? 's' : ''}.`;
      if (loss > 4) t += ` The quick check thinks this cost about ${Math.round(loss)} points${top !== m[1] ? ` and would look at ${top}` : ''}.`; else if (top === m[1]) t += ' This is also KataGo’s first choice.'; else if (loss < 1.5) t += ` KataGo’s first instinct was ${top}, but it finds this just as good.`;
      const l = A[i][0]; t += ` ${Math.abs(l) < 1.5 ? 'The game is about even.' : `${l > 0 ? 'Black' : 'White'} leads by about ${Math.abs(l).toFixed(0)}.`}`;
    }
    return t;
  },
  to(i) {
    this.i = i = Math.max(0, Math.min(this.mv.length, i)); B = this.pos[i]; const nx = this.mv[i];
    if (this.guess && !nx) this.guess = false;
    paint({ last: this.lasts[i], turn: this.guess ? col(nx[0]) : 0 }); $('#count').textContent = `${i} / ${this.mv.length}`; $('#prev').disabled = !i; $('#next').disabled = i >= this.mv.length;
    $('#guess').textContent = this.guess ? 'Stop guessing' : 'Guess the next move';
    if (this.guess) say(`${nameC(col(nx[0]))} to play move ${i + 1}. Where did the professional play?`); else { say(this.note(i)); $('#act').innerHTML = ''; }
    this.graph(); plan(i === 0 ? 3500 : i >= this.mv.length ? 5000 : i < 40 ? 1700 : 1200);
  },
  play(p) {
    if (!this.guess) return; const nx = this.mv[this.i], n = B.name(p); if (B.cells[p]) return;
    const top = this.g.an && this.g.an[this.i] ? this.g.an[this.i][1].split(' ').map(x => x.split(':')[0]) : [];
    let s, t; if (n === nx[1]) { s = 3; t = `<span class="good">${n} is what the professional played.</span>`; }
    else if (top[0] === n) { s = 2; t = `<span class="good">${n} is KataGo’s first instinct.</span> The professional chose ${nx[1]}.`; }
    else if (top.includes(n)) { s = 1; t = `${n} is a reasonable candidate. The professional chose ${nx[1]}.`; }
    else { s = 0; const near = nx[1] !== 'pass' && Math.hypot(p % B.w - B.at(nx[1]) % B.w, Math.floor(p / B.w) - Math.floor(B.at(nx[1]) / B.w)) < 3; t = `<span class="bad">The professional played ${nx[1]}.</span> ${near ? 'You had the right area.' : 'Different area: what did that side of the board need?'}`; }
    this.pts += s; this.n++; const g = store.guess; g.pts = (g.pts || 0) + s; g.n = (g.n || 0) + 1; save();
    this.to(this.i + 1); if ($('#act')) $('#act').innerHTML = `${t} <span class="sub">${this.pts} of ${this.n * 3} points this round.</span>`;
  },
  graph() {
    const s = $('#graph'), A = this.g.an; if (!s || !A) return; const W = s.clientWidth || 380, H = 110, mx = Math.max(10, ...A.map(a => Math.abs(a[0]))), X = i => i / (A.length - 1) * W, Y = v => H / 2 - v / mx * (H / 2 - 8);
    s.setAttribute('viewBox', `0 0 ${W} ${H}`); const pts = A.map((a, i) => `${X(i).toFixed(1)},${Y(a[0]).toFixed(1)}`).join(' '), i = Math.min(this.i, A.length - 1);
    s.innerHTML = `<rect width="${W}" height="${H}" fill="var(--field)"/><path d="M0 ${H / 2}H${W}" stroke="var(--soft)" stroke-dasharray="3 4"/><polyline points="${pts}" fill="none" stroke="var(--ink)" stroke-width="2"/><path d="M${X(i)} 0V${H}" stroke="#d5311c" stroke-width="2"/><text x="6" y="16" font-size="13" fill="var(--soft)">Black +${mx.toFixed(0)}</text><text x="6" y="${H - 7}" font-size="13" fill="var(--soft)">White +${mx.toFixed(0)}</text>`;
  },
  hint() { const a = this.g.an && this.g.an[this.i]; return a ? `KataGo’s first candidates here: ${a[1].split(' ').slice(0, 3).map(x => x.split(':')[0]).join(', ')}.` + (this.guess ? '' : this.mv[this.i] ? ` The professional played ${this.mv[this.i][1]}.` : '') : null; },
  context() { return `Professional game ${this.g.black} (Black) – ${this.g.white} (White), ${this.g.event}, after move ${this.i}. ${this.guess ? 'The user is guessing the next move; do not reveal it unless asked.' : this.note(this.i)}`; },
};

/* ---------- Play ---------- */
const LEVELS = [['Gentle', { ms: 250, max: 60, classic: true }, 0.3], ['Steady', { ms: 700, max: 500, classic: true }, 0.08], ['Firm', { ms: 1800 }, 0], ['Full strength', { ms: 5000 }, 0]];
const HCAP = { 19: ['Q16', 'D4', 'Q4', 'D16', 'D10', 'Q10', 'K4', 'K16', 'K10'], 13: ['K10', 'D4', 'K4', 'D10', 'D7', 'K7', 'G4', 'G10', 'G7'], 9: ['G7', 'C3', 'G3', 'C7', 'C5', 'G5', 'E3', 'E7', 'E5'] };
const hcap = (s, n) => { const h = HCAP[s]; return n < 2 ? [] : n === 5 ? [...h.slice(0, 4), h[8]] : n === 7 ? [...h.slice(0, 6), h[8]] : h.slice(0, n); };
const Play = {
  autoLabel: 'Watch the computer play',
  tick() { if (this.over) return; if (!this.busy) this.engine(); },
  show() { if (auto) auto = false; if (!this.g) { try { const g = store.game; if (g) { this.start(g.set, g.moves); return; } } catch { } this.start({ size: 9, color: 1, level: 1, hand: 0 }); } else this.draw(true); },
  start(set, moves = []) {
    ++token; this.set = set; this.g = []; this.busy = false; this.over = false; this.dead = null; this.est = null; this.msg = '';
    const h = hcap(set.size, set.hand); this.komi = h.length ? 0.5 : 7.5; this.b0 = E.setup({ size: set.size, b: h.join(' ') }); this.first = h.length ? 2 : 1;
    this.stack = [this.b0]; for (const n of moves) this.put(n); this.draw(true); toBoard();
    const l = this.g.length; if (l > 1 && this.g[l - 1] === 'pass' && this.g[l - 2] === 'pass') this.finish(); else if (this.turn() !== set.color) this.engine();
  },
  turn() { return this.g.length % 2 ? 3 - this.first : this.first; },
  // Positional superko: the whole board may not repeat
  put(n) {
    const b = this.stack[this.stack.length - 1].clone(), c = this.turn();
    if (n === 'pass') b.pass(); else { if (!b.play(b.at(n), c)) return false; if (this.stack.some(s => s.hash === b.hash)) return false; }
    this.stack.push(b); this.g.push(n); this.est = null; store.game = { set: this.set, moves: this.g }; save(); return true;
  },
  draw(full) {
    B = this.stack[this.stack.length - 1]; const t = this.turn(), s = this.set, lastN = this.g[this.g.length - 1];
    if (full) {
      const sel = (id, l, o, v) => `<label>${l}<select id="${id}">${o.map(([k, n]) => `<option value="${k}" ${String(k) === String(v) ? 'selected' : ''}>${n}</option>`).join('')}</select></label>`;
      panel(`<h2>Play the computer</h2><p id="say"></p><div id="act"></div><div class="btns">${btn('undo', 'Undo')}${btn('hintb', 'Hint')}${btn('estb', 'Estimate score')}${btn('sgfb', 'Copy SGF')}${btn('resign', 'Resign')}</div>
      <h3>New game</h3><div class="form">${sel('ssize', 'Board', [[9, '9 × 9'], [13, '13 × 13'], [19, '19 × 19']], s.size)}${sel('scol', 'You play', [[1, 'Black (first)'], [2, 'White']], s.color)}${sel('slev', 'Strength', LEVELS.map((l, i) => [i, l[0]]), s.level)}${sel('shan', 'Black handicap', [[0, 'None'], ...[2, 3, 4, 5, 6, 7, 8, 9].map(n => [n, n + ' stones'])], s.hand)}</div>${btn('new', 'Start new game', 'main')}
      <p class="sub">The opponent runs inside this page. On 19×19, Firm and Full strength use a small neural network and play at about the level of a mid-level club player. Gentle and Steady are much easier. Stronger opponents are on any Go server, and you can paste those games into the Pro games section. Chinese rules, komi ${this.komi}.</p>`);
      on('undo', () => this.undo()); on('hintb', () => this.askHint()); on('estb', () => this.askScore());
      on('resign', () => { if (this.over || auto) return; ++token; this.busy = false; this.over = true; this.msg = 'You resigned. Look for the moment the game turned, then try again.'; this.draw(); });
      on('sgfb', async () => { const t = E.writeSgf(s.size, this.g.map((n, i) => [(i % 2 ? 3 - this.first : this.first) === 1 ? 'B' : 'W', n]), { KM: this.komi, RU: 'Chinese', ...(s.hand ? { HA: s.hand } : {}) }).replace(/(KM\[[^\]]*\])/, (m) => m + (s.hand > 1 ? 'AB' + hcap(s.size, s.hand).map(n => `[${E.toSgfPoint(n, s.size)}]`).join('') : '')); try { await navigator.clipboard.writeText(t); $('#act').textContent = 'SGF copied.'; } catch { $('#act').innerHTML = `<textarea readonly aria-label="SGF text">${esc(t)}</textarea>`; } });
      on('new', () => { stopAuto(); this.start({ size: +$('#ssize').value, color: +$('#scol').value, level: +$('#slev').value, hand: +$('#shan').value }); });
      bar(btn('pass', 'Pass') + `<span id="count"></span>` + autoBtn()); on('pass', () => { if (this.busy || this.over || auto) return; this.move('pass'); }); on('auto', () => { setAuto(!auto); if (!auto && !this.busy && !this.over && this.turn() !== this.set.color) this.engine(); });
    }
    const last = lastN && lastN !== 'pass' ? B.at(lastN) : 0, e = this.dead ? B.score(this.dead, this.komi) : null;
    paint({ last, turn: this.over || this.busy || auto ? 0 : t, dead: this.dead, owner: e ? e.owner : this.est, exact: !!e, marks: this.marks });
    $('#count').textContent = this.g.length ? `Move ${this.g.length}` : 'Start'; $('#pass').disabled = this.over || this.busy; $('#undo').disabled = !this.g.length;
    if (e) { const m = e.areaMargin; this.msg = `The game is over. ${m > 0 ? 'Black' : 'White'} wins by ${Math.abs(m)}. Black has ${e.area[1]}, White has ${e.area[2]} plus ${this.komi} komi. If a group’s status is wrong, tap it to switch it between dead and alive.`; }
    say(this.msg || (this.busy ? 'The computer is thinking…' : `${lastN ? `${nameC(3 - t)} played ${lastN === 'pass' ? 'a pass' : lastN}. ` : ''}${t === this.set.color ? 'Your move' : 'Computer to move'}, ${nameC(t)}. Prisoners: Black ${B.captures[1]}, White ${B.captures[2]}.`));
  },
  move(n) { this.marks = null; this.msg = ''; const a = $('#act'); if (a) a.textContent = ''; if (!this.put(n)) { say(B.ko && B.at(n) === B.ko ? 'That is a ko. Play somewhere else first.' : 'That move is not legal here.'); return; } this.after(); },
  after() { const l = this.g.length; if (l > 1 && this.g[l - 1] === 'pass' && this.g[l - 2] === 'pass') return this.finish(); this.draw(); if (this.turn() !== this.set.color || auto) auto ? plan(350) : this.engine(); },
  async engine() {
    const tk = ++token, c = this.turn(), b = this.stack[this.stack.length - 1], lv = LEVELS[this.set.level], L = this.g.length; this.busy = true; this.draw();
    const banned = []; const seen = new Set(this.stack.map(s => s.hash)); for (const p of b.points) if (!b.cells[p]) { const u = b.play(p, c); if (u) { if (u.captured.length && seen.has(b.hash)) banned.push(p); b.undo(u); } }
    const lastN = this.g[L - 1], pt = n => n && n !== 'pass' ? b.at(n) : 0; let r; try { r = await Brain('move', b, c, { ...lv[1], komi: this.komi, last: pt(lastN), last2: pt(this.g[L - 2]), moveNo: L, banned, oppPassed: lastN === 'pass' }); } catch (e) { if (tk === token) { this.busy = false; this.msg = 'The engine stopped. Press Undo and try again.'; this.draw(); } return; }
    if (tk !== token || sec !== this) { this.busy = false; return; }
    this.busy = false;
    if (r.resign && !auto) { this.over = true; this.msg = 'The computer resigns. You win.'; return this.draw(); }
    let m = r.move; if (m && lv[2] && Math.random() < lv[2] && r.top.length > 1) m = r.top[1 + Math.floor(Math.random() * (r.top.length - 1))].p;
    if (!this.put(m ? b.name(m) : 'pass')) this.put('pass'); this.after();
  },
  async finish() { this.over = true; this.msg = 'Both sides passed. Checking which groups are dead…'; this.draw(); const tk = ++token, r = await Brain('estimate', B, 1, { playouts: 500 }); if (tk !== token || sec !== this) return; this.dead = [...r.dead]; this.draw(); },
  undo() { stopAuto(); ++token; this.busy = this.over = false; this.dead = null; this.msg = ''; this.est = null; this.marks = null; if (!this.g.length) return; do { this.g.pop(); this.stack.pop(); } while (this.g.length && this.turn() !== this.set.color); store.game = { set: this.set, moves: this.g }; save(); this.draw(); if (this.turn() !== this.set.color) this.engine(); },
  play(p) {
    if (this.dead) { if (!B.cells[p]) return; const g = B.group(p).stones, d = new Set(this.dead), on = d.has(p); g.forEach(s => on ? d.delete(s) : d.add(s)); this.dead = [...d]; return this.draw(); }
    if (this.over || this.busy || this.turn() !== this.set.color) return; if (!B.cells[p]) this.move(B.name(p));
  },
  async askHint() { if (this.over || this.busy) return; $('#act').textContent = 'Looking for a good move…'; const h = await engineHint(); if (h && sec === this) { this.marks = h.marks; this.draw(); $('#act').textContent = h.text; toBoard(); } },
  async askScore() { if (this.over) return; const e = await engineScore(); if (sec !== this) return; this.est = e.owner; this.draw(); $('#act').textContent = e.text; toBoard(); },
  context() { return `Game against the built-in engine, ${this.set.size}x${this.set.size}, user plays ${nameC(this.set.color)}, komi ${this.komi}, Chinese rules. Moves: ${this.g.join(' ')}. ${nameC(this.turn())} to play.`; },
};
const toMove = () => sec === Play ? Play.turn() : sec === Games ? (Games.mv[Games.i] ? col(Games.mv[Games.i][0]) : 1) : sec === Open ? (Open.mv[Open.i] ? col(Open.mv[Open.i][0]) : Open.i % 2 ? 2 : 1) : sec === Learn ? (Learn.f.ask ? col(Learn.f.ask.to) : 1) : Calc.c || 1;
async function engineHint() {
  const b = B, c = toMove(), v = view.state; const r = await Brain('move', b, c, { ms: 2200, komi: 7.5, last: v.last || 0, moveNo: b.points.filter(p => b.cells[p]).length });
  if (b !== B) return { text: 'The position changed while I was looking. Ask again.', marks: null };
  if (!r.move) return { text: `${nameC(c)} has nothing useful left. Passing is fine.`, marks: null };
  const t = r.top.slice(0, 3), first = t.find(k => k.p === r.move) || t[0], rest = t.filter(k => k !== first), x = b.group.bind(b), why = [];
  const o = 3 - c; for (const d of b.dirs) { const q = r.move + d; if (b.cells[q] === o && x(q).libs.length === 1) why.push('it captures stones'); else if (b.cells[q] === c && x(q).libs.length === 1) why.push('it saves stones in atari'); else if (b.cells[q] === o && x(q).libs.length === 2) why.push('it gives atari'); }
  const marks = {}; [first, ...rest].forEach((k, i) => marks[b.name(k.p)] = 'ABC'[i]);
  return { marks, text: `For ${nameC(c)} I suggest ${b.name(r.move)}${why.length ? ', because ' + why[0] : ''}.${rest.length ? ' Other candidates: ' + rest.map(k => b.name(k.p)).join(' and ') + '.' : ''}${b.size === 19 ? ' My engine is about mid-level club strength on the full board, so test this against your own reading.' : ''}` };
}
async function engineScore() { const komi = sec === Play ? Play.komi : 6.5, r = await Brain('estimate', B, 1, { playouts: B.size === 19 ? 250 : 500, komi }); const m = r.mean; return { owner: r.owner, text: `${Math.abs(m) < 2 ? 'It looks about even' : `${m > 0 ? 'Black' : 'White'} looks ahead by roughly ${Math.abs(m).toFixed(0)} points`}, komi included. This is a rough estimate from random continuations.` }; }

/* ---------- Navigation ---------- */
const SECS = [['learn', 'Lessons', Learn], ['open', 'Openings', Open], ['calc', 'Calculate', Calc], ['games', 'Pro games', Games], ['play', 'Play', Play]];
function route() {
  const h = location.hash.slice(1) || 'learn', i = h.indexOf('-'), k = i < 0 ? h : h.slice(0, i), s = SECS.find(x => x[0] === k) || SECS[0];
  clearTimeout(timer); ++token; if (sec === Play && s[2] !== Play) Play.busy = false;
  const from = secId; sec = s[2]; secId = s[0];
  if (from && from !== secId && (from === 'calc' || from === 'play')) auto = false;
  $('#nav').querySelectorAll('button').forEach(b => b.dataset.go.split('-')[0] === s[0] ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  sec.show(i < 0 ? '' : h.slice(i + 1)); toBoard();
}
function go(to) { if (location.hash.slice(1) === to) route(); else location.hash = to; }
$('#nav').innerHTML = SECS.map(([k, n]) => `<button type="button" data-go="${k}">${n}</button>`).join('');
document.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (!b) return; if (b.closest('#log')) $('#chat').classList.remove('open'); go(b.dataset.go); });
addEventListener('hashchange', route); addEventListener('resize', () => { if (sec === Games) Games.graph(); });

/* ---------- Chat ---------- */
const log = $('#log'), hist = []; let sample = null, busyChat = false;
function add(who, text, links = []) {
  const d = document.createElement('div'); d.className = who; d.textContent = text; log.append(d);
  if (links.length) { const l = document.createElement('div'); l.className = 'links'; for (const k of links) { const b = document.createElement('button'); b.type = 'button'; b.dataset.go = k.to; b.textContent = k.label; l.append(b); } d.append(l); }
  log.scrollTop = log.scrollHeight; return d;
}
function ascii() { const b = B; let s = '   ' + [...E.LETTERS.slice(0, b.size)].join(' ') + '\n'; for (let y = 1; y <= b.size; y++) { s += String(b.size - y + 1).padStart(2) + ' '; for (let x = 1; x <= b.size; x++) s += '.XO'[b.cells[y * b.w + x]] + ' '; s += '\n'; } return s; }
async function local(q) {
  const a = tutor.answer(q);
  if (a.action === 'liberties') { const p = B.at(a.point); if (!p) return { text: `${a.point} is not on this board.` }; if (!B.cells[p]) return { text: `${a.point} is empty.` }; const g = B.group(p); return { text: `The ${nameC(B.cells[p])} group at ${a.point} has ${g.stones.length} stone${g.stones.length > 1 ? 's' : ''} and ${g.libs.length} libert${g.libs.length === 1 ? 'y' : 'ies'}: ${g.libs.slice(0, 12).map(l => B.name(l)).join(', ')}${g.libs.length > 12 ? '…' : ''}.` + (g.libs.length === 1 ? ' It is in atari.' : g.libs.length === 2 && E.ladderCaptures(B.clone(), p) ? ' Careful: it can be captured by continuous atari if the opponent moves first.' : '') }; }
  if (a.action === 'hint') { const h = sec.hint && sec.hint(); if (h) return { text: h }; if (!B.points.some(p => B.cells[p]) && sec !== Play) return { text: 'The board on screen is empty. In general: take an empty corner first, at a 4-4 or 3-4 point.' }; const r = await engineHint(); if (sec === Play && r.marks && !Play.over && !Play.busy) { Play.marks = r.marks; Play.draw(); } return r; }
  if (a.action === 'score') { if (sec === Games && Games.g.an && Games.g.an[Games.i]) { const l = Games.g.an[Games.i][0]; return { text: `KataGo’s quick check at move ${Games.i}: ${Math.abs(l) < 1 ? 'about even' : `${l > 0 ? 'Black' : 'White'} leads by about ${Math.abs(l).toFixed(1)} points`}, komi included.` }; } return engineScore(); }
  return a;
}
async function ask(q) {
  if (busyChat || !q.trim()) return; busyChat = true; $('#send').disabled = true; $('#chat').classList.add('open'); const mine = add('me', q);
  const box = add('bot', '…'); let done = false;
  const top = () => { log.scrollTop = mine.offsetTop - 8; };   // keep the start of the answer in view
  if (sample) {
    try {
      const sys = `You are a patient, precise Go (weiqi, baduk) teacher inside a teaching app. Answer the user's question in plain text, no markdown, normally under 150 words. Use coordinates as on the board (letters skip I, row 1 at the bottom). Be honest when a position needs reading you cannot verify, and never invent game records. If a question is not about Go or learning it, say briefly that you only teach Go.\n\nWhat the user is looking at: ${sec.context()}\nBoard (X = Black, O = White):\n${ascii()}\nApp notes that may help:\n${tutor.notes(q)}`;
      const turns = [...hist.slice(-8), { role: 'user', content: q }]; turns[0] = { role: 'user', content: sys + '\n\nConversation starts here.\n' + turns[0].content };
      const r = await sample(turns, { cache: false, onText: ({ text }) => { box.textContent = text; top(); } });
      box.textContent = r.text; const l = tutor.answer(q).links; done = true; hist.push({ role: 'user', content: q }, { role: 'assistant', content: r.text });
      if (l && l.length) { const d = add('bot', '', l.slice(0, 2)); d.style.marginTop = '-10px'; }
    } catch (e) { if (e && e.code === 'not_granted') { sample = null; $('#mode').textContent = 'Built-in tutor'; } }
  }
  if (!done) { let a; try { a = await local(q); } catch { a = { text: 'Something went wrong while I looked at the board. Please ask again.' }; } box.remove(); add('bot', a.text, a.links || []); }
  top(); busyChat = false; $('#send').disabled = false;
}
$('#ask').addEventListener('submit', e => { e.preventDefault(); const q = $('#q').value; $('#q').value = ''; store.draft = ''; save(); ask(q); });
$('#q').addEventListener('input', e => { store.draft = e.target.value; save(); }); $('#q').value = store.draft || '';
$('#closechat').addEventListener('click', () => $('#chat').classList.remove('open'));
add('bot', 'Ask me about any term, opening or strategy, or about the board on screen.');
{ const d = document.createElement('div'); d.className = 'links'; for (const t of ['What should I play?', 'How do I read better?', 'What is sente?']) { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.addEventListener('click', () => ask(t)); d.append(b); } log.append(d); }
if (window.claude && window.claude.use) window.claude.use('sample').then(s => { if (s) { sample = s; $('#mode').textContent = 'Answers by Claude'; } }).catch(() => { });

route();
window.dojo = { E, get board() { return B; }, get section() { return sec; }, get auto() { return auto; }, ask, tutor };
}
