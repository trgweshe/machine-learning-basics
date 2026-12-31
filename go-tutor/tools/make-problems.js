// Generates js/data-problems.js. Every problem is proved by exhaustive search.
//   node tools/make-problems.js 45 <seed> cand1.json      search for candidates (run several seeds in parallel)
//   node tools/make-problems.js merge cand1.json cand2.json   pick a graded set and write the data file
const E = require('../js/engine.js'), fs = require('fs'), path = require('path');
const SIZE = 9, W = SIZE + 2;
let sd = +(process.argv[3]) || 7; const R = n => { sd ^= sd << 13; sd ^= sd >>> 17; sd ^= sd << 5; return (sd >>> 0) % n; };
const on = p => { const x = p % W, y = Math.floor(p / W); return x >= 1 && x <= SIZE && y >= 1 && y <= SIZE; };
const N4 = [1, -1, W, -W], N8 = [...N4, W + 1, W - 1, -W + 1, -W - 1];
const nm = p => E.nameOf(p, SIZE);
function build(space, { gaps = [], inside = [] } = {}) {
  const S = new Set(space), wall = new Set(), out = new Set();
  for (const p of S) for (const d of N8) if (on(p + d) && !S.has(p + d)) wall.add(p + d);
  for (const p of wall) for (const d of N8) if (on(p + d) && !S.has(p + d) && !wall.has(p + d)) out.add(p + d);
  for (const g of gaps) wall.delete(g);
  const region = [...S, ...gaps];
  const def = [...wall], att = [...out, ...inside];
  return { size: SIZE, b: def.map(nm).join(' '), w: att.map(nm).join(' '), region: region.map(nm).join(' '), target: nm(def[0]), attacker: 2 };
}
function connectedDef(p) {
  const b = E.setup(p), g = b.group(b.at(p.target));
  return b.points.filter(q => b.cells[q] === 1).length === g.stones.length;
}
function analyse(prob, side, limit) {
  const s = E.solverFor({ ...prob, limit });
  const fm = s.firstMoves(side); const win = Object.keys(fm).filter(k => fm[k] === 'win'), ko = Object.keys(fm).filter(k => fm[k] === 'ko');
  return { win, ko, n: Object.keys(fm).length, nodes: s.nodes, s };
}
const P = s => s.split(' ').map(n => E.parse(n, SIZE));
const classic = [
  ['Straight three', 'D1 E1 F1', 'kill', 'Three in a row has one vital point: the middle. White takes it and Black can never make two eyes. If it were Black’s turn, the same point would make life.'],
  ['Bent three', 'A1 B1 A2', 'live', 'The bend is the vital point. Black takes the corner point itself and splits the space into two eyes.'],
  ['Pyramid four', 'D1 E1 F1 E2', 'kill', 'The point that touches the other three is vital. After White takes it, three separate single points remain and Black cannot turn them into two eyes.'],
  ['Bulky five', 'D1 E1 D2 E2 F1', 'kill', 'Five points with a two-by-two block in them. The point with the most neighbours kills.'],
  ['Crossed five', 'E4 E5 E6 D5 F5', 'kill', 'A plus sign. Only the centre kills; anything else lets Black take the centre and live.'],
  ['Rabbity six', 'D4 E4 D5 E5 F5 E6', 'kill', 'The largest space with a killing point in its middle. White’s first move must be the point with four neighbours.'],
  ['Crossed five, to live', 'E4 E5 E6 D5 F5', 'live', 'Your opponent’s vital point is your vital point. Taking the centre makes four eyes at once.'],
  ['Pyramid four on the side', 'A4 A5 A6 B5', 'live', 'Same shape, turned on its side. Learn the shape, not the picture.'],
];
const problems = [], seen = new Set();
for (const [title, sp, goal, why] of classic) {
  const pr = build(P(sp)), a = analyse(pr, goal === 'kill' ? 2 : 1, 4e5);
  if (a.win.length !== 1) { console.log('CLASSIC FAIL', title, goal, a.win, a.ko); continue; }
  problems.push({ ...pr, title, goal, why, ans: a.win, level: 1 });
}
const canon = pr => { // same shape under rotation and reflection
  const pts = s => s.split(' ').filter(Boolean).map(n => { const p = E.parse(n, SIZE); return [p % W - 1, Math.floor(p / W) - 1]; });
  const A = [pts(pr.b), pts(pr.w), pts(pr.region)], out = [];
  for (let t = 0; t < 8; t++) out.push(A.map(l => l.map(([x, y]) => { if (t & 1) x = 8 - x; if (t & 2) y = 8 - y; if (t & 4) [x, y] = [y, x]; return y * 9 + x; }).sort((a, b) => a - b).join()).join('|'));
  return out.sort()[0]; };
const merge = process.argv[2] === 'merge';
const T0 = Date.now(), budget = merge ? 0 : +(process.argv[2] || 45) * 1000, cand = []; let tried = 0;
while (Date.now() - T0 < budget) {
  tried++;
  const kind = R(5), start = kind < 3 ? E.parse('A1', SIZE) : kind === 3 ? E.parse('E1', SIZE) : E.parse('E3', SIZE);
  const sp = [start], n = 4 + R(5);
  while (sp.length < n) { const q = sp[R(sp.length)] + N4[R(4)]; const x = q % W, y = Math.floor(q / W); if (on(q) && !sp.includes(q) && x < 7 && y > 3) sp.push(q); }
  const wall = new Set(); for (const p of sp) for (const d of N8) if (on(p + d) && !sp.includes(p + d)) wall.add(p + d);
  const wa = [...wall], gaps = [], inside = [];
  const g = R(3); for (let i = 0; i < g; i++) { const q = wa[R(wa.length)]; if (!gaps.includes(q)) gaps.push(q); }
  const k = R(3); for (let i = 0; i < k; i++) { const q = sp[R(sp.length)]; if (!inside.includes(q)) inside.push(q); }
  if (sp.length + gaps.length - inside.length < 4 || sp.length + gaps.length > 10) continue;
  let pr; try { pr = build(sp, { gaps, inside }); if (!connectedDef(pr)) continue; } catch { continue; }
  const id = canon(pr); if (seen.has(id)) continue; seen.add(id);
  try {
    const s = E.solverFor({ ...pr, limit: 80000 });
    const atk = s.outcome(2); if (atk === 'loss') continue;
    const df = s.outcome(1); if (df === 'loss') continue;
    if (atk !== 'win' && df !== 'win') continue;
    for (const goal of ['kill', 'live']) {
      if ((goal === 'kill' ? atk : df) !== 'win') continue;
      const a = analyse(pr, goal === 'kill' ? 2 : 1, 80000); if (a.win.length !== 1 || a.n < 4) continue;
      // difficulty: size of the proof plus how far down the obvious-move list the answer sits
      const b = E.setup(pr), c = goal === 'kill' ? 2 : 1, rank = s.order(c).map(p => b.name(p)).indexOf(a.win[0]);
      s.run(c, 3 - c); const nodes = s.nodes;
      const p = b.at(a.win[0]); const free = b.dirs.filter(d => b.cells[p + d] === 0).length;
      cand.push({ ...pr, goal, ans: a.win, diff: Math.log2(nodes + 1) + rank * 0.8 + a.ko.length * 0.7 + (free <= 1 ? 1.5 : 0) + inside.length * 0.4, nodes, sig: sp.length + '/' + kind + goal });
      break;
    }
  } catch (e) { if (e.message !== 'limit') throw e; }
}
if (!merge) { fs.writeFileSync(process.argv[4], JSON.stringify(cand)); console.log('tried', tried, 'valid', cand.length); process.exit(); }
for (const f of process.argv.slice(3)) for (const c of JSON.parse(fs.readFileSync(f))) { const id = canon(c); if (!seen.has(id)) { seen.add(id); cand.push(c); } }
cand.sort((a, z) => a.diff - z.diff);
console.log('tried', tried, 'valid', cand.length, 'classic', problems.length);
// spread the selection over the difficulty range
const want = 72, pick = []; const lo = Math.floor(cand.length * 0.12);
for (let i = 0; i < want; i++) { const c = cand[Math.floor(lo + (cand.length - lo - 1) * Math.pow(i / (want - 1), 0.8))]; if (c && !pick.includes(c)) pick.push(c); }
pick.forEach((c, i) => problems.push({ size: c.size, b: c.b, w: c.w, region: c.region, target: c.target, attacker: 2, goal: c.goal, ans: c.ans, level: 1 + Math.min(4, Math.floor(i / pick.length * 5)), diff: +c.diff.toFixed(1) }));
// Opening line of play for the solution text
problems.sort((a, z) => a.level - z.level);
problems.forEach((p, i) => p.id = 'p' + (i + 1));
fs.writeFileSync(path.join(__dirname, '../js/data-problems.js'), '// Generated by tools/make-problems.js. Every answer is proved by exhaustive search.\nconst PROBLEMS = [\n' + problems.map(p => JSON.stringify(p)).join(',\n') + '\n];\nif (typeof module !== "undefined") module.exports = PROBLEMS;\n');
const show = p => { const b = E.setup(p); let s = `${p.id} L${p.level} ${p.title || ''} ${p.goal} ans ${p.ans} diff ${p.diff}\n`; for (let y = 1; y <= 9; y++) { for (let x = 1; x <= 9; x++) { const q = y * W + x; s += (p.ans[0] === b.name(q) ? '*' : '.XO'[b.cells[q]]) + ' '; } s += '\n'; } return s; };
for (const i of [10, 40, 60, 79]) if (problems[i]) console.log(show(problems[i]));
