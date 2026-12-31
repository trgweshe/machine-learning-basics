/* Go engine: rules, scoring, exact life-and-death solver, ladder reader, capturing races, MCTS opponent.
   Written as one self-contained factory so the same source can run in the page, in a Web Worker and in Node. */
function createGoEngine() {
  'use strict';
  const EMPTY = 0, BLACK = 1, WHITE = 2, WALL = 3;
  const LETTERS = 'ABCDEFGHJKLMNOPQRSTUVWXYZ';
  const MAXP = 21 * 21;

  // Zobrist keys (deterministic, two 32-bit halves folded into one double-safe number)
  let seed = 88172645;
  const nextRand = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return seed >>> 0; };
  const Z = [null, new Float64Array(MAXP), new Float64Array(MAXP)];
  const Zlo = [null, new Uint32Array(MAXP), new Uint32Array(MAXP)];
  const Zhi = [null, new Uint32Array(MAXP), new Uint32Array(MAXP)];
  for (let c = 1; c < 3; c++) for (let i = 0; i < MAXP; i++) { Zlo[c][i] = nextRand(); Zhi[c][i] = nextRand() & 0xfffff; Z[c][i] = 0; }

  /* ---------- Board ---------- */
  class Board {
    constructor(size = 19) {
      this.size = size;
      this.w = size + 2;
      this.cells = new Uint8Array(this.w * this.w).fill(WALL);
      this.points = [];
      for (let y = 1; y <= size; y++) for (let x = 1; x <= size; x++) {
        const p = y * this.w + x;
        this.cells[p] = EMPTY;
        this.points.push(p);
      }
      this.dirs = [1, -1, this.w, -this.w];
      this.ko = 0; this.koFor = 0;
      this.captures = [0, 0, 0];       // captures[c] = stones taken BY colour c
      this.hlo = 0; this.hhi = 0;
    }
    clone() {
      const b = Object.create(Board.prototype);
      b.size = this.size; b.w = this.w; b.points = this.points; b.dirs = this.dirs;
      b.cells = this.cells.slice(); b.ko = this.ko; b.koFor = this.koFor; b.captures = this.captures.slice();
      b.hlo = this.hlo; b.hhi = this.hhi;
      return b;
    }
    get hash() { return this.hhi * 4294967296 + this.hlo; }
    toggle(p, c) { this.hlo = (this.hlo ^ Zlo[c][p]) >>> 0; this.hhi ^= Zhi[c][p]; }
    // x: 0 = left; row: 1 = bottom, as printed on a real board
    at(name) { return parse(name, this.size, this.w); }
    name(p) { return nameOf(p, this.size, this.w); }
    set(p, c) {
      if (this.cells[p]) this.toggle(p, this.cells[p]);
      this.cells[p] = c;
      if (c) this.toggle(p, c);
    }
    group(p) {
      const c = this.cells[p], stones = [p], libs = [];
      const seen = new Uint8Array(this.cells.length);
      seen[p] = 1;
      for (let i = 0; i < stones.length; i++) for (const d of this.dirs) {
        const q = stones[i] + d;
        if (seen[q]) continue;
        if (this.cells[q] === c) { seen[q] = 1; stones.push(q); }
        else if (this.cells[q] === EMPTY) { seen[q] = 1; libs.push(q); }
      }
      return { stones, libs };
    }
    // Returns null if illegal, otherwise { captured, prevKo }
    play(p, c) {
      if (this.cells[p] !== EMPTY || (p === this.ko && this.koFor === c)) return null;
      const o = 3 - c;
      this.set(p, c);
      const captured = [];
      for (const d of this.dirs) {
        const q = p + d;
        if (this.cells[q] === o) {
          const g = this.group(q);
          if (!g.libs.length) for (const s of g.stones) { this.set(s, EMPTY); captured.push(s); }
        }
      }
      const own = this.group(p);
      if (!own.libs.length) { this.set(p, EMPTY); return null; }  // suicide (never captures anything)
      const undo = { p, c, captured, ko: this.ko, koFor: this.koFor };
      this.captures[c] += captured.length;
      if (captured.length === 1 && own.stones.length === 1 && own.libs.length === 1) { this.ko = captured[0]; this.koFor = o; }
      else { this.ko = 0; this.koFor = 0; }
      return undo;
    }
    undo(u) {
      this.set(u.p, EMPTY);
      for (const s of u.captured) this.set(s, 3 - u.c);
      this.captures[u.c] -= u.captured.length;
      this.ko = u.ko; this.koFor = u.koFor;
    }
    legal(p, c) { const u = this.play(p, c); if (!u) return false; this.undo(u); return true; }
    pass() { this.ko = 0; this.koFor = 0; }
    isEye(p, c) {
      for (const d of this.dirs) { const v = this.cells[p + d]; if (v !== c && v !== WALL) return false; }
      let bad = 0, edge = 0;
      for (const d of [this.w + 1, this.w - 1, -this.w + 1, -this.w - 1]) {
        const v = this.cells[p + d];
        if (v === WALL) edge = 1; else if (v === 3 - c) bad++;
      }
      return bad + edge < 2;
    }
    // Area + territory scoring. dead: iterable of points treated as removed.
    score(dead = [], komi = 0) {
      const b = this.clone();
      const prisoners = [0, this.captures[1], this.captures[2]];
      for (const p of dead) { const c = b.cells[p]; if (c === 1 || c === 2) { b.set(p, EMPTY); prisoners[3 - c]++; } }
      const owner = new Uint8Array(b.cells.length), stones = [0, 0, 0], terr = [0, 0, 0];
      const seen = new Uint8Array(b.cells.length);
      for (const p of b.points) {
        const c = b.cells[p];
        if (c) { stones[c]++; owner[p] = c; continue; }
        if (seen[p]) continue;
        const reg = [p]; seen[p] = 1; let touch = 0;
        for (let i = 0; i < reg.length; i++) for (const d of b.dirs) {
          const q = reg[i] + d, v = b.cells[q];
          if (v === EMPTY) { if (!seen[q]) { seen[q] = 1; reg.push(q); } } else if (v !== WALL) touch |= v;
        }
        if (touch === 1 || touch === 2) { terr[touch] += reg.length; for (const q of reg) owner[q] = touch; }
      }
      const area = [0, stones[1] + terr[1], stones[2] + terr[2]];
      const territory = [0, terr[1] + prisoners[1], terr[2] + prisoners[2]];
      return { owner, stones, terr, prisoners, area, territory,
        areaMargin: area[1] - area[2] - komi, territoryMargin: territory[1] - territory[2] - komi };
    }
  }
  function parse(name, size, w = size + 2) {
    const m = /^([A-HJ-Z])(\d{1,2})$/.exec(String(name).trim().toUpperCase());
    if (!m) return 0;
    const x = LETTERS.indexOf(m[1]), row = +m[2];
    if (x < 0 || x >= size || row < 1 || row > size) return 0;
    return (size - row + 1) * w + x + 1;
  }
  function nameOf(p, size, w = size + 2) {
    if (!p) return 'pass';
    return LETTERS[p % w - 1] + (size - Math.floor(p / w) + 1);
  }
  // Build a position from { size, b:'A1 B2', w:'C3', moves:'D4 E5', first:'B' }
  function setup(o) {
    const b = new Board(o.size || 19);
    const put = (s, c) => { for (const n of (s || '').split(/\s+/).filter(Boolean)) {
      const p = b.at(n); if (!p) throw new Error('Bad point ' + n);
      if (b.cells[p]) throw new Error('Duplicate stone ' + n);
      b.set(p, c); } };
    put(o.b, 1); put(o.w, 2);
    for (const p of b.points) if (b.cells[p] && !b.group(p).libs.length) throw new Error('Group without liberties at ' + b.name(p));
    return b;
  }

  /* ---------- Exact life-and-death solver ----------
     goal 'kill': attacker moves first and must capture `target`; goal 'live': defender moves first.
     Everything outside `region` is off limits. Ko is resolved with the simple ko rule, and `koWin`
     says who wins ko fights: a result that depends on it is reported as 'ko'. Seki counts as alive. */
  class Solver {
    constructor(board, target, region, attacker, limit = 4e5) {
      this.b = board.clone(); this.target = target; this.region = region; this.att = attacker;
      this.limit = limit; this.nodes = 0; this.tt = new Map(); this.koWinner = 0;
    }
    key(c) { return this.b.hhi + ':' + this.b.hlo + ':' + this.b.ko + ':' + c; }
    dead() { return this.b.cells[this.target] !== 3 - this.att; }
    // true when the attacker captures with colour c to move
    attackerWins(c, depth, passed) {
      if (this.dead()) return true;
      if (++this.nodes > this.limit) throw new Error('limit');
      if (depth <= 0) return false;
      const k = this.key(c) + (passed ? 'p' : '');
      const hit = this.tt.get(k);
      if (hit !== undefined) return hit;
      this.tt.set(k, false); // repetition = no progress = alive
      const mine = c === this.att;
      let res = !mine;
      for (const p of this.order(c)) {
        const u = this.b.play(p, c);
        if (!u) continue;
        const r = this.attackerWins(3 - c, depth - 1, false);
        this.b.undo(u);
        if (r === mine) { res = mine; break; }
      }
      if (res !== mine) {
        // the side to move may also retake a banned ko if it is assumed to have the ko threats
        if (this.b.ko && this.b.koFor === c && this.koWinner === c) {
          const s = [this.b.ko, this.b.koFor], p = s[0]; this.b.ko = 0; this.b.koFor = 0;
          const u = this.b.play(p, c);
          if (u) { const r = this.attackerWins(3 - c, depth - 1, false); this.b.undo(u); if (r === mine) res = mine; }
          [this.b.ko, this.b.koFor] = s;
        }
      }
      if (res !== mine) {
        // passing is allowed: a defender is never forced to fill its own eyes
        if (passed) res = false;
        else {
          const s = [this.b.ko, this.b.koFor]; this.b.pass();
          res = this.attackerWins(3 - c, depth - 1, true);
          [this.b.ko, this.b.koFor] = s;
        }
      }
      this.tt.set(k, res);
      return res;
    }
    order(c) {
      const b = this.b, g = b.group(this.target), libs = new Set(g.libs), out = [];
      for (const p of this.region) if (b.cells[p] === EMPTY) {
        let s = libs.has(p) ? 4 : 0;
        for (const d of b.dirs) { const v = b.cells[p + d]; if (v === 3 - c && b.group(p + d).libs.length === 1) s += 10; else if (v === c && b.group(p + d).libs.length === 1) s += 6; else if (v === EMPTY) s++; }
        out.push([s, p]);
      }
      return out.sort((a, z) => z[0] - a[0]).map(e => e[1]);
    }
    run(c, koWinner, depth = 40) { this.koWinner = koWinner; this.tt.clear(); this.nodes = 0; return this.attackerWins(c, depth, false); }
    // Outcome for the side to move c: 'win' | 'ko' | 'loss'
    outcome(c) {
      const mine = c === this.att;
      const hard = this.run(c, 3 - c) === mine; if (hard) return 'win';
      return this.run(c, c) === mine ? 'ko' : 'loss';
    }
    // Evaluate every first move for colour c
    firstMoves(c) {
      const res = {};
      for (const p of this.region) {
        const u = this.b.play(p, c); if (!u) continue;
        const o = this.outcome(3 - c);
        res[this.b.name(p)] = o === 'win' ? 'loss' : o === 'loss' ? 'win' : 'ko';
        this.b.undo(u);
      }
      return res;
    }
  }
  function solverFor(prob) {
    const b = setup(prob);
    const region = prob.region.split(/\s+/).map(n => b.at(n));
    return new Solver(b, b.at(prob.target), region, prob.attacker, prob.limit);
  }

  /* ---------- Ladder reader ---------- */
  // Can `att` capture the group at p by continuous atari, attacker to move? The group should have 2 liberties.
  function ladderCaptures(b, p, depth = 120) {
    const def = b.cells[p], att = 3 - def, g = b.group(p);
    if (g.libs.length === 1) return g.libs[0];
    if (g.libs.length > 2 || depth <= 0) return 0;
    for (const l of g.libs) {
      const u = b.play(l, att); if (!u) continue;
      const ok = !ladderEscapes(b, p, depth - 1); b.undo(u);
      if (ok) return l;
    }
    return 0;
  }
  // Group at p is in atari, defender to move: returns an escaping move or 0
  function ladderEscapes(b, p, depth = 120) {
    const def = b.cells[p], g = b.group(p);
    if (g.libs.length > 1) return p;
    if (depth <= 0) return p;
    const tries = [];
    const seen = new Set();
    for (const s of g.stones) for (const d of b.dirs) {
      const q = s + d;
      if (b.cells[q] === 3 - def && !seen.has(q)) { const h = b.group(q); h.stones.forEach(t => seen.add(t)); if (h.libs.length === 1) tries.push(h.libs[0]); }
    }
    if (g.libs[0]) tries.push(g.libs[0]);
    for (const t of tries) {
      const u = b.play(t, def); if (!u) continue;
      const n = b.group(p).libs.length;
      const safe = n > 2 || n === 2 && !ladderCaptures(b, p, depth - 1);
      b.undo(u);
      if (safe) return t;
    }
    return 0;
  }
  // The sequence that is played when both sides follow the ladder
  function ladderLine(b, p) {
    b = b.clone(); const def = b.cells[p], att = 3 - def, line = [];
    for (let i = 0; i < 150 && b.cells[p] === def; i++) {
      const g = b.group(p), a = i % 2 === 0;
      let m;
      if (a) { m = ladderCaptures(b, p); if (!m) break; }
      else m = ladderEscapes(b, p) || g.libs[0];
      if (!b.play(m, a ? att : def)) { if (a) break; line.push('pass'); continue; }   // nowhere left to run
      line.push(b.name(m));
      if (!a && b.group(p).libs.length > 2) break;
    }
    return line;
  }

  /* ---------- Capturing race with no eyes ----------
     mine/theirs = outside liberties, shared = common liberties. Result for the side to move: win | seki | loss */
  const raceMemo = new Map();
  function race(mine, theirs, shared, passed = false) {
    if (theirs + shared <= 1) return 'win';               // opponent is in atari: capture
    const k = mine + ',' + theirs + ',' + shared + passed;
    if (raceMemo.has(k)) return raceMemo.get(k);
    const rank = { loss: 0, seki: 1, win: 2 }, flip = { loss: 'win', seki: 'seki', win: 'loss' };
    let best = passed ? 'seki' : flip[race(theirs, mine, shared, true)];
    const consider = r => { if (rank[r] > rank[best]) best = r; };
    if (theirs > 0) consider(flip[race(theirs - 1, mine, shared)]);
    if (shared > 0) consider(flip[race(theirs, mine, shared - 1)]);
    raceMemo.set(k, best);
    return best;
  }

  /* ---------- Fast playout board + MCTS ---------- */
  let rs = 0x2545F491;
  const rnd = n => { rs ^= rs << 13; rs ^= rs >>> 17; rs ^= rs << 5; return (rs >>> 0) % n; };
  function seedRandom(s) { rs = (s | 0) || 1; }

  class Fast {
    constructor(size) {
      this.size = size; this.w = size + 2; const n = this.w * this.w; this.n = n;
      this.c = new Uint8Array(n); this.head = new Int16Array(n); this.next = new Int16Array(n);
      this.libs = new Int32Array(n); this.sum = new Int32Array(n); this.sq = new Int32Array(n); this.sz = new Int16Array(n);
      this.empty = new Int16Array(size * size); this.pos = new Int16Array(n); this.ne = 0; this.ko = 0;
      this.last = 0; this.last2 = 0; this.stones = new Int32Array(3); this.capBuf = 0;
    }
    load(b) {
      this.c.set(b.cells); this.ne = 0; this.stones.fill(0); this.ko = b.ko && b.koFor ? b.ko : 0;
      this.libs.fill(0); this.sum.fill(0); this.sq.fill(0); this.sz.fill(0); this.head.fill(0);
      for (const p of b.points) {
        const v = this.c[p];
        if (!v) { this.pos[p] = this.ne; this.empty[this.ne++] = p; continue; }
        this.stones[v]++;
        if (this.head[p]) continue;
        const g = b.group(p).stones;
        for (let i = 0; i < g.length; i++) { this.head[g[i]] = p; this.next[g[i]] = g[(i + 1) % g.length]; }
        this.sz[p] = g.length;
        for (const s of g) this.addLibs(p, s);
      }
    }
    addLibs(h, s) { const w = this.w, c = this.c; let q;
      q = s + 1; if (!c[q]) this.inc(h, q); q = s - 1; if (!c[q]) this.inc(h, q); q = s + w; if (!c[q]) this.inc(h, q); q = s - w; if (!c[q]) this.inc(h, q); }
    inc(h, q) { this.libs[h]++; this.sum[h] += q; this.sq[h] += q * q; }
    dec(h, q) { this.libs[h]--; this.sum[h] -= q; this.sq[h] -= q * q; }
    copy(f) {
      this.c.set(f.c); this.head.set(f.head); this.next.set(f.next); this.libs.set(f.libs); this.sum.set(f.sum); this.sq.set(f.sq); this.sz.set(f.sz);
      this.empty.set(f.empty); this.pos.set(f.pos); this.ne = f.ne; this.ko = f.ko; this.last = f.last; this.last2 = f.last2; this.stones.set(f.stones);
    }
    atari(h) { return this.libs[h] * this.sq[h] === this.sum[h] * this.sum[h]; }
    atariPoint(h) { return this.sum[h] / this.libs[h]; }
    legal(p, col) {
      if (this.c[p] || p === this.ko) return false;
      const c = this.c, w = this.w;
      for (let i = 0; i < 4; i++) {
        const q = p + (i === 0 ? 1 : i === 1 ? -1 : i === 2 ? w : -w), v = c[q];
        if (v === 0) return true;
        if (v === 3) continue;
        const a = this.atari(this.head[q]);
        if (v === col ? !a : a) return true;
      }
      return false;
    }
    eye(p, col) {
      const c = this.c, w = this.w; let v;
      v = c[p + 1]; if (v !== col && v !== 3) return false; v = c[p - 1]; if (v !== col && v !== 3) return false;
      v = c[p + w]; if (v !== col && v !== 3) return false; v = c[p - w]; if (v !== col && v !== 3) return false;
      let bad = 0, edge = 0; const o = 3 - col;
      v = c[p + w + 1]; if (v === o) bad++; else if (v === 3) edge = 1; v = c[p + w - 1]; if (v === o) bad++; else if (v === 3) edge = 1;
      v = c[p - w + 1]; if (v === o) bad++; else if (v === 3) edge = 1; v = c[p - w - 1]; if (v === o) bad++; else if (v === 3) edge = 1;
      return bad + edge < 2;
    }
    play(p, col) {
      const c = this.c, w = this.w, o = 3 - col, head = this.head;
      const i0 = this.pos[p], lastE = this.empty[--this.ne]; this.empty[i0] = lastE; this.pos[lastE] = i0;
      c[p] = col; this.stones[col]++; head[p] = p; this.next[p] = p; this.sz[p] = 1; this.libs[p] = this.sum[p] = this.sq[p] = 0;
      this.addLibs(p, p);
      let captured = 0, capPoint = 0, i, q, v;
      for (i = 0; i < 4; i++) { q = p + (i === 0 ? 1 : i === 1 ? -1 : i === 2 ? w : -w); v = c[q]; if (v === 1 || v === 2) this.dec(head[q], p); }
      for (i = 0; i < 4; i++) {
        q = p + (i === 0 ? 1 : i === 1 ? -1 : i === 2 ? w : -w); v = c[q];
        if (v === col) {
          let a = head[p], b = head[q];
          if (a !== b) {
            if (this.sz[a] < this.sz[b]) { const t = a; a = b; b = t; }
            this.sz[a] += this.sz[b]; this.libs[a] += this.libs[b]; this.sum[a] += this.sum[b]; this.sq[a] += this.sq[b];
            let s = b; do { head[s] = a; s = this.next[s]; } while (s !== b);
            const t = this.next[a]; this.next[a] = this.next[b]; this.next[b] = t;
          }
        } else if (v === o && this.libs[head[q]] === 0) {
          const h = head[q]; let s = h; captured += this.sz[h]; capPoint = q;
          do { c[s] = 0; this.pos[s] = this.ne; this.empty[this.ne++] = s; s = this.next[s]; } while (s !== h);
          this.stones[o] -= this.sz[h];
          s = h;
          do { let r; r = s + 1; if (c[r] === col) this.inc(head[r], s); r = s - 1; if (c[r] === col) this.inc(head[r], s); r = s + w; if (c[r] === col) this.inc(head[r], s); r = s - w; if (c[r] === col) this.inc(head[r], s); s = this.next[s]; } while (s !== h);
        }
      }
      const h = head[p];
      this.ko = captured === 1 && this.sz[h] === 1 && this.libs[h] === 1 ? capPoint : 0;
      this.last2 = this.last; this.last = p;
      return captured;
    }
    pass() { this.ko = 0; this.last2 = this.last; this.last = 0; }
    // would playing p leave our own stones in atari?
    selfAtari(p, col) {
      const c = this.c, w = this.w; let e = 0, lib = 0, big = 0;
      for (let i = 0; i < 4; i++) {
        const q = p + (i === 0 ? 1 : i === 1 ? -1 : i === 2 ? w : -w), v = c[q];
        if (v === 0) { e++; lib = q; if (e > 1) return 0; }
        else if (v === 3 - col) { if (this.atari(this.head[q])) return 0; }
        else if (v === col) {
          const h = this.head[q]; if (this.atari(h)) { big += this.sz[h]; continue; }
          // group has >=2 libs; any lib other than p and not equal `lib` makes us safe
          const n = this.libs[h];
          let k = 0; for (let j = 0; j < 4; j++) if (this.head[p + (j === 0 ? 1 : j === 1 ? -1 : j === 2 ? w : -w)] === h && c[p + (j === 0 ? 1 : j === 1 ? -1 : j === 2 ? w : -w)] === col) k++;
          const rn = n - k, rs2 = this.sum[h] - k * p, rq = this.sq[h] - k * p * p;
          if (rn * rq !== rs2 * rs2) return 0;
          const only = rs2 / rn; if (e && only !== lib) return 0; if (!e) { lib = only; e = 1; }
          big += this.sz[h];
        }
      }
      return 1 + big;
    }
    // 3x3 shape worth answering locally: hane, cut, or edge block
    shape(p, col) {
      const c = this.c, w = this.w, o = 3 - col;
      const n = c[p - w], s = c[p + w], e = c[p + 1], q = c[p - 1];
      const ne = c[p - w + 1], nw = c[p - w - 1], se = c[p + w + 1], sw = c[p + w - 1];
      const side = (a, b1, b2, l, r) => a === o && (b1 === col && !l || b2 === col && !r || b1 === col && r === 0 && l !== o || b2 === col && l === 0 && r !== o);
      if (side(n, nw, ne, q, e) || side(s, sw, se, q, e) || side(e, ne, se, n, s) || side(q, nw, sw, n, s)) return true;
      const ob = (n === o) + (s === o) + (e === o) + (q === o), my = (n === col) + (s === col) + (e === col) + (q === col);
      return ob === 2 && my >= 1 && ob + my < 4 || my === 2 && ob === 1 && (ne === o || nw === o || se === o || sw === o);
    }
    choose(col) {
      const c = this.c, w = this.w, last = this.last, o = 3 - col;
      if (last && c[last] === o) {
        const h = this.head[last];
        if (this.atari(h)) { const a = this.atariPoint(h); if (this.legal(a, col)) return a; }
        // rescue our stones that the last move put in atari
        for (let i = 0; i < 4; i++) {
          const q = last + (i === 0 ? 1 : i === 1 ? -1 : i === 2 ? w : -w);
          if (c[q] === col && this.atari(this.head[q])) { const a = this.atariPoint(this.head[q]); if (this.legal(a, col) && !this.selfAtari(a, col)) return a; }
        }
        let found = 0, pick = 0;
        for (let dy = -w; dy <= w; dy += w) for (let dx = -1; dx < 2; dx++) {
          const p = last + dy + dx;
          if (c[p] === 0 && p !== this.ko && this.shape(p, col) && this.legal(p, col) && !this.selfAtari(p, col)) { if (rnd(++found) === 0) pick = p; }
        }
        if (pick) return pick;
      }
      const n = this.ne; if (!n) return 0;
      const st = rnd(n);
      for (let i = 0; i < n; i++) {
        const p = this.empty[(st + i) % n];
        if (this.eye(p, col) || !this.legal(p, col)) continue;
        if (this.selfAtari(p, col) > 2 && rnd(8)) continue;
        return p;
      }
      return 0;
    }
    // plays to the end; returns area margin for black (no komi). amaf[p] receives first colour to play p
    playout(col, amaf) {
      let passes = 0, t = 0; const max = this.size * this.size * 3;
      while (passes < 2 && t++ < max) {
        const p = this.choose(col);
        if (p) { if (amaf && !amaf[p]) amaf[p] = col; this.play(p, col); passes = 0; } else { this.pass(); passes++; }
        col = 3 - col;
      }
      return this.area();
    }
    area() {
      let s = this.stones[1] - this.stones[2]; const c = this.c, w = this.w;
      for (let i = 0; i < this.ne; i++) { const p = this.empty[i];
        let t = 0; for (let k = 0; k < 4; k++) { const v = c[p + (k === 0 ? 1 : k === 1 ? -1 : k === 2 ? w : -w)]; if (v === 1 || v === 2) t |= v; }
        if (t === 1) s++; else if (t === 2) s--; }
      return s;
    }
  }

  class Node { constructor(p) { this.p = p; this.n = 0; this.w = 0; this.rn = 0; this.rw = 0; this.bias = 0; this.kids = null; } }

  // Knowledge used to seed the search
  function priors(b, col, last, moveNo) {
    const S = b.size, w = b.w, o = 3 - col, out = [];
    const line = p => { const x = p % w, y = Math.floor(p / w); return Math.min(x, y, S + 1 - x, S + 1 - y); };
    const f = new Fast(S); f.load(b);
    const dist = (p, q) => Math.abs(p % w - q % w) + Math.abs(Math.floor(p / w) - Math.floor(q / w));
    // distance to nearest stone, for spacing in the opening
    const stones = b.points.filter(p => b.cells[p]);
    const done = new Set(), boost = new Map(), add = (p, v) => boost.set(p, (boost.get(p) || 0) + v);
    const probe = b.clone();
    for (const p of stones) {
      if (done.has(p)) continue;
      const g = b.group(p); g.stones.forEach(s => done.add(s));
      if (g.libs.length > 2) continue;
      const size = g.stones.length;
      if (b.cells[p] === o) {
        if (g.libs.length === 1) add(g.libs[0], 12 + size * 4);
        else { const l = ladderCaptures(probe, p, 60); if (l) add(l, 8 + size * 2); }
      } else if (g.libs.length === 1) {
        const e = ladderEscapes(probe, p, 60);
        if (e) add(e, 12 + size * 4); else add(g.libs[0], -20);
      } else if (ladderCaptures(probe, p, 60)) {
        for (const l of g.libs) { const u = probe.play(l, col); if (!u) continue; const safe = b.cells[p] && !ladderCaptures(probe, p, 60); probe.undo(u); if (safe) add(l, 6 + size * 2); }
      }
    }
    for (const p of b.points) {
      if (b.cells[p] || f.eye(p, col) || !b.legal(p, col)) continue;
      let v = 0; const L = line(p);
      let near = 99; for (const s of stones) { const d = dist(p, s); if (d < near) near = d; }
      if (S >= 13) {
        const early = moveNo < S * 3;
        if (early) { if (L === 1) v -= 12; else if (L === 2) v -= 7; else if (L === 3 || L === 4) v += 3; else v -= 1; }
        else if (L === 1) v -= 4;
        if (early && near > 4 && (L === 3 || L === 4)) v += 4;
        const x = p % w, y = Math.floor(p / w), cx = Math.min(x, S + 1 - x), cy = Math.min(y, S + 1 - y);
        if (early && near > 6 && Math.min(cx, cy) >= 3 && Math.max(cx, cy) <= 4) v += 16;
      } else { if (moveNo < 12) { if (L === 1) v -= 10; else if (L === 2) v -= 5; else if (L === 3 || L === 4) v += 2; } else if (L === 1) v -= 2; if (moveNo < 2 && L === 5) v += 6; }
      if (last) { const d = dist(p, last); if (d <= 3) v += 5 - d; }
      if (f.shape(p, col)) v += 4;
      const sa = f.selfAtari(p, col); if (sa) v -= 6 + sa * 2;
      v += boost.get(p) || 0;
      out.push([p, v]);
    }
    return out;
  }

  class Search {
    constructor(board, color, opts = {}) {
      this.b = board; this.color = color; this.komi = opts.komi ?? 7; this.last = opts.last || 0; this.moveNo = opts.moveNo || 0;
      this.f0 = new Fast(board.size); this.f0.load(board); this.f0.last = this.last;
      this.f = new Fast(board.size); this.amaf = new Uint8Array(this.f0.n);
      this.root = new Node(0); this.owner = new Float32Array(this.f0.n); this.playouts = 0; this.sumScore = 0;
      this.allowed = opts.allowed || null; this.expandRoot();
    }
    expandRoot() {
      const pr = priors(this.b, this.color, this.last, this.moveNo);
      // On big boards the playouts cannot tell good moves from bad ones, so only the most sensible candidates are searched
      const keep = this.b.size < 13 ? 99 : this.b.size < 19 ? 36 : 24;
      const list = pr.filter(([p]) => !this.allowed || this.allowed(p)).sort((a, b) => b[1] - a[1] || rnd(3) - 1).slice(0, keep);
      this.root.kids = list.map(([p, v]) => {
        const k = new Node(p), q = 1 / (1 + Math.exp(-v / 7)), eq = 12 + Math.min(20, Math.abs(v));
        k.rn = eq; k.rw = q * eq; k.bias = this.b.size < 13 ? 0 : v; return k; });
    }
    expand(node, f, col) {
      const kids = [];
      for (let i = 0; i < f.ne; i++) {
        const p = f.empty[i]; if (f.eye(p, col) || !f.legal(p, col)) continue;
        const k = new Node(p); let q = 0.5;
        if (f.last) { const d = Math.abs(p % f.w - f.last % f.w) + Math.abs((p / f.w | 0) - (f.last / f.w | 0)); if (d <= 2) q += 0.12; else if (d === 3) q += 0.05; }
        if (f.shape(p, col)) q += 0.12;
        const w = f.w; for (const d of [1, -1, w, -w]) { const v = f.c[p + d]; if ((v === 1 || v === 2) && f.atari(f.head[p + d])) q += 0.25; }
        if (f.selfAtari(p, col)) q -= 0.3;
        const x = p % w, y = p / w | 0; if (x === 1 || y === 1 || x === f.size || y === f.size) q -= 0.12;
        k.rn = 10; k.rw = 10 * Math.max(0.05, Math.min(0.95, q)); kids.push(k);
      }
      node.kids = kids;
    }
    iterate() {
      const f = this.f; f.copy(this.f0); this.amaf.fill(0);
      let node = this.root, col = this.color; const path = [node], cols = [3 - col], moves = [];
      while (node.kids && node.kids.length) {
        let best = null, bv = -1e9; const ln = Math.log(node.n + 1);
        for (const k of node.kids) {
          const beta = k.rn / (k.rn + k.n + k.rn * k.n * 0.0015);
          const v = beta * (k.rw / k.rn) + (1 - beta) * (k.n ? k.w / k.n : 0) + 0.12 * Math.sqrt(ln / (k.n + 1)) * (k.n ? 1 : 0.6) + (k.bias ? k.bias * 0.35 / (k.n + 20) : 0);
          if (v > bv) { bv = v; best = k; }
        }
        if (!f.legal(best.p, col)) { node.kids.splice(node.kids.indexOf(best), 1); continue; }
        f.play(best.p, col); moves.push(best.p); if (!this.amaf[best.p]) this.amaf[best.p] = col;
        node = best; path.push(node); cols.push(col); col = 3 - col;
        if (node.n < 6) break;
        if (!node.kids) this.expand(node, f, col);
      }
      const score = f.playout(col, this.amaf) - this.komi;
      const win = score > 0 ? 1 : 2, soft = 1 / (1 + Math.exp(-Math.abs(score) / 6)) * 0.12 - 0.06;
      for (let i = 0; i < path.length; i++) {
        const nd = path[i], c = cols[i]; nd.n++; nd.w += c === win ? 0.94 + soft : 0.06 - soft;
        if (nd.kids) { const mv = 3 - c, r = mv === win ? 0.94 + soft : 0.06 - soft; for (const k of nd.kids) if (this.amaf[k.p] === mv) { k.rn++; k.rw += r; } }
      }
      const own = this.owner, cc = f.c, w = f.w;
      for (const p of this.b.points) { const v = cc[p] || cc[p + 1] % 3 || cc[p - 1] % 3 || cc[p + w] % 3 || cc[p - w] % 3; if (v === 1) own[p]++; else if (v === 2) own[p]--; }
      this.playouts++; this.sumScore += score;
    }
    run(ms, max = 1e9) {
      const end = Date.now() + ms;
      while (this.playouts < max) { for (let i = 0; i < 16; i++) this.iterate(); if (Date.now() >= end) break; }
      return this.result();
    }
    result() {
      const N = Math.max(1, this.playouts);
      const kids = this.root.kids.slice().sort((a, b) => b.n - a.n);
      const top = kids.slice(0, 5).filter(k => k.n).map(k => ({ p: k.p, move: nameOf(k.p, this.b.size), visits: k.n, win: k.w / k.n }));
      const own = Float32Array.from(this.owner, v => v / N);
      return { top, playouts: this.playouts, win: this.root.n ? 1 - this.root.w / this.root.n : 0.5, score: this.sumScore / N, owner: own };
    }
  }

  /* ---------- Move-prediction network (19x19) ----------
     A small convolutional network trained for this app on positions labelled by KataGo. See tools/net/README.md. */
  const NPLANES = 16;
  // Input features from the side to move: stones, liberties, last moves, captures, ladders, self-atari, ko
  function planes(b, c, last, last2) {
    const n = b.size, w = b.w, N = n * n, x = new Float32Array(NPLANES * N), at = p => (Math.floor(p / w) - 1) * n + p % w - 1;
    const set = (k, p) => { x[k * N + at(p)] = 1; }, done = new Uint8Array(b.cells.length), probe = b.clone(), tac = planes.tactics = [];
    for (const p of b.points) {
      const v = b.cells[p]; if (!v || done[p]) continue;
      const g = b.group(p), z = g.stones.length, L = g.libs.length, own = v === c;
      for (const s of g.stones) { done[s] = 1; set(own ? 0 : 1, s); if (L < 4) set((own ? 1 : 4) + L, s); }
      if (L === 1 && !own) { set(10, g.libs[0]); tac.push([g.libs[0], z]); }
      if (L === 1 && own) { const e = ladderEscapes(probe, p, 80); if (e) tac.push([e, z]); }
      if (L === 2) { const l = ladderCaptures(probe, p, 80); if (l) { if (own) { for (const s of g.stones) set(12, s); for (const e of g.libs) tac.push([e, z / 2]); } else { set(11, l); tac.push([l, z]); } } }
    }
    const f = planes.f && planes.f.size === n ? planes.f : planes.f = new Fast(n); f.load(b);
    for (const p of b.points) if (!b.cells[p] && f.selfAtari(p, c)) set(13, p);
    if (last) set(8, last); if (last2) set(9, last2); if (b.ko && b.koFor === c) set(14, b.ko);
    x.fill(1, 15 * N, 16 * N);
    return x;
  }
  const CONV = 'AGFzbQEAAAABDAFgCH9/f39/f39/AAMCAQAFAwEAAgYPAn8BQYCIBAt/AEGAiAQLBx8DBm1lbW9yeQIABGNvbnYAAAtfX2hlYXBfYmFzZQMBCuEIAd4IBQ1/DHsHfwF9AXsCQCAHQQFIDQAgB0HAAWwhCEEAIQkCQCAGQQF1IgpBAEgNACAEQTBsIQtBACAKayEMIAAgCiAEbCAHQX9zbEECdGohDSAEQQJ0IQ4gByAEbEECdCEPIARBAUghEANAIAEgCCAJbGohEUEAIRIgDSETA0AgESASQcABbGohFCAD/QAAsAEhFSAD/QAAoAEhFiAD/QAAkAEhFyAD/QAAgAEhGCAD/QAAcCEZIAP9AABgIRogA/0AAFAhGyAD/QAAQCEcIAP9AAAwIR0gA/0AACAhHiAD/QAAECEfIAP9AAAAISACQCAQDQAgEyEhIAwhIgNAAkAgIiAJaiAHTw0AICIgCmogBmwgCmohIyAhISQgDCElA0ACQCAlIBJqIAdPDQAgAiALICMgJWpsQQJ0aiEAICQhJiAEIScDQAJAICYqAgAiKEMAAAAAWw0AICAgKP0TIikgAP0AAAD95gH95AEhICAVICkgAEGwAWr9AAAA/eYB/eQBIRUgFiApIABBoAFq/QAAAP3mAf3kASEWIBcgKSAAQZABav0AAAD95gH95AEhFyAYICkgAEGAAWr9AAAA/eYB/eQBIRggGSApIABB8ABq/QAAAP3mAf3kASEZIBogKSAAQeAAav0AAAD95gH95AEhGiAbICkgAEHQAGr9AAAA/eYB/eQBIRsgHCApIABBwABq/QAAAP3mAf3kASEcIB0gKSAAQTBq/QAAAP3mAf3kASEdIB4gKSAAQSBq/QAAAP3mAf3kASEeIB8gKSAAQRBq/QAAAP3mAf3kASEfCyAmQQRqISYgAEHAAWohACAnQX9qIicNAAsLICQgDmohJCAlIApGIQAgJUEBaiElIABFDQALCyAhIA9qISEgIiAKRiEAICJBAWohIiAARQ0ACwsgFCAV/QsAsAEgFCAW/QsAoAEgFCAX/QsAkAEgFCAY/QsAgAEgFCAZ/QsAcCAUIBr9CwBgIBQgG/0LAFAgFCAc/QsAQCAUIB39CwAwIBQgHv0LACAgFCAf/QsAECAUICD9CwAAIBMgDmohEyASQQFqIhIgB0cNAAsgDSAPaiENIAlBAWoiCSAHRw0ADAILC0EAIScDQCAHISYgASEAA0AgA/0AAAAhKSAD/QAAECEVIAP9AAAgIRYgA/0AADAhFyAD/QAAQCEYIAP9AABQIRkgA/0AAGAhGiAD/QAAcCEbIAP9AACAASEcIAP9AACQASEdIAP9AACgASEeIABBsAFqIAP9AACwAf0LAAAgAEGgAWogHv0LAAAgAEGQAWogHf0LAAAgAEGAAWogHP0LAAAgAEHwAGogG/0LAAAgAEHgAGogGv0LAAAgAEHQAGogGf0LAAAgAEHAAGogGP0LAAAgAEEwaiAX/QsAACAAQSBqIBb9CwAAIABBEGogFf0LAAAgACAp/QsAACAAQcABaiEAICZBf2oiJg0ACyABIAhqIQEgJ0EBaiInIAdHDQALCwsALgRuYW1lAAoJY29udi53YXNtAQcBAARjb252BxIBAA9fX3N0YWNrX3BvaW50ZXIAOAlwcm9kdWNlcnMBDHByb2Nlc3NlZC1ieQEMVWJ1bnR1IGNsYW5nETE4LjEuMyAoMXVidW50dTEpAEIPdGFyZ2V0X2ZlYXR1cmVzBCsLYnVsay1tZW1vcnkrD211dGFibGUtZ2xvYmFscysIc2lnbi1leHQrB3NpbWQxMjg=';
  const bytes = s => typeof atob === 'function' ? Uint8Array.from(atob(s), c => c.charCodeAt(0)) : new Uint8Array(Buffer.from(s, 'base64'));
  let net = null;
  // def: { C, B, scale: [...], data: base64 int8 weights } in the order conv weights, bias per layer, then output and position terms
  function loadNet(def) {
    const { C, B } = def, q = bytes(def.data), sc = new Float32Array(bytes(def.scale).buffer), bi = new Float32Array(bytes(def.bias).buffer);
    const layers = []; let o = 0, so = 0, bo = 0; const shapes = [[NPLANES, 5], ...Array(2 * B).fill([C, 3])];
    const total = shapes.reduce((a, [ci, k]) => a + ci * C * k * k + C, 0), maps = 3 * 361 * C + 361 * NPLANES;
    let ex = null, mem, top = 0;
    try {
      const inst = new WebAssembly.Instance(new WebAssembly.Module(bytes(CONV)), {}); ex = inst.exports;
      top = (ex.__heap_base.value + 15) & ~15; const need = top + (total + maps) * 4 + 64 - ex.memory.buffer.byteLength;
      if (need > 0) ex.memory.grow(Math.ceil(need / 65536)); mem = new Float32Array(ex.memory.buffer);
    } catch { ex = null; mem = new Float32Array(total + maps); top = 0; }
    let p = top / 4; const take = n => { const r = p; p += n; return r; };
    for (const [ci, k] of shapes) {
      const w = take(ci * C * k * k), b = take(C);
      for (let i = 0; i < ci * k * k; i++) for (let c = 0; c < C; c++) mem[w + i * C + c] = q[o] > 127 ? (q[o++] - 256) * sc[so + c] : q[o++] * sc[so + c];
      so += C; for (let c = 0; c < C; c++) mem[b + c] = bi[bo++];
      layers.push({ ci, k, w, b });
    }
    const buf = [take(361 * C), take(361 * C), take(361 * C)], inp = take(361 * NPLANES), head = bi.slice(bo, bo + C + 1), pos = bi.slice(bo + C + 1);
    const conv = ex ? (i, u, l) => ex.conv(i * 4, u * 4, l.w * 4, l.b * 4, l.ci, C, l.k, 19) : (I, U, { ci, k, w, b }) => {
      const r = k >> 1, acc = new Float32Array(C);
      for (let y = 0; y < 19; y++) for (let x = 0; x < 19; x++) {
        for (let c = 0; c < C; c++) acc[c] = mem[b + c];
        for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
          const yy = y + dy, xx = x + dx; if (yy < 0 || xx < 0 || yy > 18 || xx > 18) continue;
          const a = I + (yy * 19 + xx) * ci; let ww = w + ((dy + r) * k + dx + r) * ci * C;
          for (let q = 0; q < ci; q++, ww += C) { const v = mem[a + q]; if (v !== 0) for (let c = 0; c < C; c++) acc[c] += v * mem[ww + c]; }
        }
        const t = U + (y * 19 + x) * C; for (let c = 0; c < C; c++) mem[t + c] = acc[c];
      }
    };
    const relu = u => { for (let i = u, e = u + 361 * C; i < e; i++) if (mem[i] < 0) mem[i] = 0; };
    const cls = new Uint8Array(361), key = {}; let nk = 0;
    for (let y = 0; y < 19; y++) for (let x = 0; x < 19; x++) { const a = Math.min(y, 18 - y), b = Math.min(x, 18 - x), k = Math.min(a, b) * 19 + Math.max(a, b); if (!(k in key)) key[k] = nk++; cls[y * 19 + x] = key[k]; }
    net = { wasm: !!ex, run(x) { // planes in, one logit per point out
      for (let c = 0; c < NPLANES; c++) for (let i = 0; i < 361; i++) mem[inp + i * NPLANES + c] = x[c * 361 + i];
      let [h, t, u] = buf; conv(inp, h, layers[0]); relu(h);
      for (let k = 0; k < B; k++) { conv(h, t, layers[1 + 2 * k]); relu(t); conv(t, u, layers[2 + 2 * k]); for (let i = 0; i < 361 * C; i++) { const v = mem[h + i] + mem[u + i]; mem[h + i] = v > 0 ? v : 0; } }
      const out = new Float32Array(361); for (let i = 0; i < 361; i++) { let s = head[C] + pos[cls[i]]; for (let c = 0; c < C; c++) s += head[c] * mem[h + i * C + c]; out[i] = s; }
      return out;
    } };
    return net;
  }
  // Sorted [point, probability] over sensible legal moves
  function policy(b, c, last, last2, temp = 1) {
    const out = net.run(planes(b, c, last, last2)), f = planes.f, r = []; let mx = -1e9;
    for (const p of b.points) { if (b.cells[p] || f.eye(p, c) || !b.legal(p, c)) continue; const v = out[(Math.floor(p / b.w) - 1) * 19 + p % b.w - 1] / temp; r.push([p, v]); if (v > mx) mx = v; }
    let s = 0; for (const e of r) s += e[1] = Math.exp(e[1] - mx); for (const e of r) e[1] /= s;
    // The network rarely saw big groups in atari, so captures, rescues and ladders always get a minimum weight
    for (const [p, z] of planes.tactics) { const e = r.find(q => q[0] === p); if (e) e[1] = Math.max(e[1], Math.min(0.4, 0.03 + 0.05 * z)); }
    s = 0; for (const e of r) s += e[1]; for (const e of r) e[1] /= s;
    return r.sort((a, z) => z[1] - a[1]);
  }

  /* Search guided by the network: it proposes moves, playouts judge them */
  const NS = { cpuct: 1.6, expand: 40, keep: 24, fpu: 0.08, scale: 14 };
  class NetSearch {
    constructor(board, color, opts = {}) {
      this.b = board; this.color = color; this.komi = opts.komi ?? 7.5; this.last = opts.last || 0; this.last2 = opts.last2 || 0;
      this.f0 = new Fast(19); this.f0.load(board); this.f0.last = this.last; this.f = new Fast(19); this.owner = new Float32Array(this.f0.n); this.playouts = 0; this.evals = 0; this.sumScore = 0;
      this.root = { p: 0, n: 0, w: 0, prior: 1, kids: null }; this.allowed = opts.allowed; this.expand(this.root, board, color, this.last, this.last2);
      if (this.allowed) this.root.kids = this.root.kids.filter(k => this.allowed(k.p));
    }
    expand(nd, b, c, l1, l2) { this.evals++; nd.kids = policy(b, c, l1, l2).slice(0, NS.keep).filter((e, i) => i < 4 || e[1] > 0.002).map(([p, q]) => ({ p, n: 0, w: 0, prior: q, kids: null })); }
    iterate() {
      const f = this.f; f.copy(this.f0); let nd = this.root, c = this.color; const path = [nd];
      while (nd.kids && nd.kids.length) {
        const sq = Math.sqrt(nd.n + 1) * NS.cpuct, par = nd.n ? 1 - nd.w / nd.n : 0.5; let best = null, bv = -1e9;
        for (const k of nd.kids) { const v = (k.n ? k.w / k.n : par - NS.fpu) + sq * k.prior / (1 + k.n); if (v > bv) { bv = v; best = k; } }
        if (!f.legal(best.p, c)) { nd.kids.splice(nd.kids.indexOf(best), 1); continue; }
        f.play(best.p, c); nd = best; path.push(nd); c = 3 - c;
        if (!nd.kids && nd.n >= NS.expand) {
          const b = this.b.clone(); let q = this.color, ok = true; for (let i = 1; i < path.length; i++) { if (!b.play(path[i].p, q)) { ok = false; break; } q = 3 - q; }
          if (ok) this.expand(nd, b, c, nd.p, path.length > 2 ? path[path.length - 2].p : this.last); else nd.kids = [];
        }
      }
      const score = f.playout(c, null) - this.komi, v = 1 / (1 + Math.exp(-score / NS.scale)); let who = 3 - this.color;
      for (const p of path) { p.n++; p.w += who === 1 ? v : 1 - v; who = 3 - who; }
      const own = this.owner, cc = f.c, w = f.w; for (const p of this.b.points) { const t = cc[p] || cc[p + 1] % 3 || cc[p - 1] % 3 || cc[p + w] % 3 || cc[p - w] % 3; if (t === 1) own[p]++; else if (t === 2) own[p]--; }
      this.playouts++; this.sumScore += score;
    }
    run(ms, max = 1e9) { const end = Date.now() + ms; while (this.playouts < max) { for (let i = 0; i < 8; i++) this.iterate(); if (Date.now() >= end) break; } return this.result(); }
    result() {
      const N = Math.max(1, this.playouts), kids = this.root.kids.slice().sort((a, b) => b.n - a.n || b.prior - a.prior);
      return { top: kids.slice(0, 5).map(k => ({ p: k.p, move: nameOf(k.p, 19), visits: k.n, win: k.n ? k.w / k.n : 0.5, prior: k.prior })), playouts: this.playouts, evals: this.evals, win: this.root.n ? 1 - this.root.w / this.root.n : 0.5, score: this.sumScore / N, owner: Float32Array.from(this.owner, v => v / N) };
    }
  }

  // Pick a move for the computer. Returns { move: point or 0 (pass), resign, ... }
  function genmove(board, color, opts = {}) {
    const s = new (net && board.size === 19 && !opts.classic ? NetSearch : Search)(board, color, { ...opts, allowed: opts.banned ? p => !opts.banned.has(p) : null });
    if (!s.root.kids.length) return { move: 0, top: [], win: 0.5, score: 0, playouts: 0 };
    const r = s.run(opts.ms ?? 1500, opts.max);
    let pick = r.top[0] ? r.top[0].p : 0;
    // Everything settled: pass once no useful point is left. A useful point is one whose owner is still in doubt.
    if (pick) {
      const doubt = board.points.some(p => !board.cells[p] && Math.abs(r.owner[p]) < 0.7);
      const useful = p => Math.abs(r.owner[p]) < 0.85 || board.dirs.some(d => { const v = board.cells[p + d]; return (v === 1 || v === 2) && Math.abs(r.owner[p + d]) < 0.8; });
      if (opts.oppPassed || board.points.filter(p => board.cells[p]).length > board.points.length * 0.45) {
        const t = r.top.find(k => useful(k.p));
        if (t && t.visits > r.top[0].visits * 0.15) pick = t.p; else if (!doubt || opts.oppPassed) pick = 0;
      }
    }
    const win = r.top[0] ? r.top[0].win : 0.5;
    return { ...r, move: pick, win, resign: win < 0.08 && r.playouts > 300 && (opts.moveNo || 0) > board.size * 5 };
  }
  // Statistical score estimate and dead stones
  function estimate(board, color, opts = {}) {
    const f0 = new Fast(board.size), f = new Fast(board.size); f0.load(board);
    const own = new Float32Array(f0.n), N = opts.playouts || 400; let sum = 0; const w = f.w;
    for (let i = 0; i < N; i++) {
      f.copy(f0); f.last = 0; sum += f.playout(i & 1 ? 1 : 2, null); const cc = f.c;
      for (const p of board.points) { const v = cc[p] || cc[p + 1] % 3 || cc[p - 1] % 3 || cc[p + w] % 3 || cc[p - w] % 3; own[p] += v === 1 ? 1 : v === 2 ? -1 : 0; }
    }
    for (let i = 0; i < own.length; i++) own[i] /= N;
    const dead = [], done = new Set();
    for (const p of board.points) {
      const c = board.cells[p]; if (!c || done.has(p)) continue;
      const g = board.group(p).stones; let t = 0; for (const s of g) { done.add(s); t += own[s]; }
      t /= g.length; if (c === 1 ? t < -0.4 : t > 0.4) dead.push(...g);
    }
    return { owner: own, dead, mean: sum / N - (opts.komi || 0) };
  }

  /* ---------- SGF (main line) ---------- */
  function fromSgfPoint(s, size) { if (!s || s === 'tt' && size <= 19) return 'pass'; return LETTERS[s.charCodeAt(0) - 97] + (size - (s.charCodeAt(1) - 97)); }
  function toSgfPoint(n, size) { if (n === 'pass') return ''; const m = /([A-Z])(\d+)/.exec(n); return String.fromCharCode(97 + LETTERS.indexOf(m[1])) + String.fromCharCode(97 + size - +m[2]); }
  function parseSgf(text) {
    const nodes = []; let i = 0, depth = 0, closed = false, cur = null;
    while (i < text.length && !closed) {
      const ch = text[i];
      if (ch === '(') { depth++; i++; } else if (ch === ')') { closed = nodes.length > 0; i++; }
      else if (ch === ';') { cur = {}; nodes.push(cur); i++; }
      else if (/[A-Za-z]/.test(ch) && depth) {
        if (!cur) { cur = {}; nodes.push(cur); }   // some exports put the header before the first ';'
        let id = ''; while (/[A-Za-z]/.test(text[i] || '')) { if (/[A-Z]/.test(text[i])) id += text[i]; i++; }
        const vals = [];
        for (;;) {
          while (/\s/.test(text[i] || '')) i++;
          if (text[i] !== '[') break;
          let v = ''; i++;
          while (i < text.length && text[i] !== ']') { if (text[i] === '\\') i++; v += text[i++] ?? ''; }
          i++; vals.push(v);
        }
        cur[id] = vals;
      } else i++;
    }
    if (!nodes.length) throw new Error('No SGF game found in that text.');
    const root = nodes[0], size = +(root.SZ || ['19'])[0] || 19;
    if (![9, 13, 19].includes(size)) throw new Error('Only 9×9, 13×13 and 19×19 games are supported.');
    const moves = [], comments = [], ab = [], aw = [];
    for (const n of nodes) {
      if (n.AB) ab.push(...n.AB); if (n.AW) aw.push(...n.AW);
      for (const c of ['B', 'W']) if (n[c]) { moves.push([c, fromSgfPoint(n[c][0], size)]); if (n.C) comments[moves.length] = n.C[0]; }
    }
    return { size, moves, comments, b: ab.map(s => fromSgfPoint(s, size)).join(' '), w: aw.map(s => fromSgfPoint(s, size)).join(' '),
      info: Object.fromEntries(Object.entries(root).map(([k, v]) => [k, v[0]])) };
  }
  function writeSgf(size, moves, info = {}) {
    const esc = s => String(s).replace(/([\]\\])/g, '\\$1');
    return `(;GM[1]FF[4]SZ[${size}]` + Object.entries(info).map(([k, v]) => `${k}[${esc(v)}]`).join('') + moves.map(([c, n]) => `;${c}[${toSgfPoint(n, size)}]`).join('') + ')';
  }

  return { EMPTY, BLACK, WHITE, WALL, LETTERS, Board, Solver, Fast, Search, setup, parse, nameOf, solverFor, ladderCaptures, ladderEscapes, ladderLine,
    race, genmove, estimate, planes, NPLANES, loadNet, policy, NS, get net() { return net; }, seedRandom, parseSgf, writeSgf, fromSgfPoint, toSgfPoint };
}
if (typeof module !== 'undefined') module.exports = createGoEngine();
