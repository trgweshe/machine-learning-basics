/* Generated calculation exercises. Every answer is computed by the engine. */
function createDrills(E) {
  const R = n => Math.floor(Math.random() * n), pick = a => a[R(a.length)];
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = R(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  /* Ladders: does it work? */
  function ladder(size = 19) {
    const want = Math.random() < 0.5;
    for (let tries = 0; tries < 400; tries++) {
      const fx = R(2), fy = R(2), sw = R(2), ox = 2 + R(5), oy = 2 + R(5);
      const pt = (x, y) => { let X = x + ox, Y = y + oy; if (sw) [X, Y] = [Y, X]; if (fx) X = size - 1 - X; if (fy) Y = size - 1 - Y; return X < 0 || Y < 0 || X >= size || Y >= size ? null : E.LETTERS[X] + (Y + 1); };
      const b = [pt(0, 1), pt(1, 0), pt(2, 0)], w = [pt(1, 1)], used = new Set([...b, ...w]);
      const n = want ? 1 + R(3) : 1 + R(2);
      for (let i = 0; i < n; i++) {
        const d = 5 + R(Math.max(1, size - 8 - Math.max(ox, oy))), off = want ? pick([-3, -2, 3, 4]) : pick([-1, 0, 1, 1]);
        const q = pt(d, d + off); if (!q || used.has(q)) continue; used.add(q); (i === 0 || Math.random() < 0.6 ? w : b).push(q);
      }
      const pos = { size, b: b.join(' '), w: w.join(' ') }, bd = E.setup(pos), t = bd.at(w[0]);
      if (w.length < 2) continue;
      const works = !!E.ladderCaptures(bd, t);
      if (works !== want) continue;
      return { ...pos, target: w[0], works, line: works ? E.ladderLine(bd, t) : failLine(bd, t) };
    }
    return ladder(size);
  }
  function failLine(b, t) {
    b = b.clone(); const def = b.cells[t], att = 3 - def, line = [];
    for (let i = 0; i < 60; i++) {
      const g = b.group(t); if (g.libs.length !== 2) break;
      let best = null;
      for (const l of g.libs) {
        const u = b.play(l, att); if (!u) continue;
        const e = E.ladderEscapes(b, t, 80) || b.group(t).libs[0], v = b.play(e, def);
        const n = v ? b.group(t).libs.length : 0; if (v) b.undo(v); b.undo(u);
        if (v && (!best || n < best.n)) best = { l, e, n };
      }
      if (!best) break;
      b.play(best.l, att); b.play(best.e, def); line.push(b.name(best.l), b.name(best.e));
      if (best.n > 2) break;
      if (b.group(b.at(line[line.length - 2])).libs.length < 1) break;
    }
    return line;
  }

  /* Capturing races, drawn on a real board. mine = Black's outside liberties, theirs = White's, shared = common ones. Black moves. */
  function raceBoard(mine, theirs, shared) {
    const H = Math.max(mine, theirs, shared, 3), b = [], w = [], P = (x, y) => E.LETTERS[x - 1] + y;
    for (let y = 1; y <= H; y++) {
      b.push(P(7, y)); w.push(P(5, y)); if (y > shared) w.push(P(6, y));
      if (y > mine) w.push(P(8, y)); if (y > theirs) b.push(P(4, y));
      if (y <= mine) w.push(P(9, y)); if (y <= theirs) b.push(P(3, y));
    }
    w.push(P(7, H + 1), P(8, H + 1)); b.push(P(5, H + 1), P(6, H + 1), P(4, H + 1));
    if (mine === H) w.push(P(9, H + 1)); if (theirs === H) b.push(P(3, H + 1));
    return { size: 13, b: b.join(' '), w: w.join(' '), black: P(7, 1), white: P(5, 1) };
  }
  function race() {
    const want = pick(['win', 'win', 'loss', 'loss', 'seki']);
    for (;;) {
      const mine = 1 + R(5), theirs = 1 + R(5), shared = R(5);
      if (Math.abs(mine - theirs) > 2 || mine + shared < 2 || theirs + shared < 2) continue;
      const result = E.race(mine, theirs, shared); if (result !== want) continue;
      let why;
      if (shared < 2) why = `Black has ${mine + shared} liberties and White has ${theirs + shared}. Black moves first, so ${result === 'win' ? 'Black needs at least as many as White, and has them.' : 'being behind by one or more is not enough.'}`;
      else why = `There are ${shared} shared liberties, and nobody wants to fill them first. Outside, Black has ${mine} and White has ${theirs}. ` + (result === 'win' ? 'Black’s lead outside is big enough to pay for filling the shared ones too.' : result === 'seki' ? 'The lead outside is not big enough to fill the shared ones, so both live in seki.' : 'White is so far ahead outside that White can fill the shared ones and still win.');
      return { ...raceBoard(mine, theirs, shared), mine, theirs, shared, result, why };
    }
  }

  /* Endgame arithmetic */
  const fmt = n => { const w = Math.floor(n + 1e-9), f = n - w; if (f < 0.01) return String(w); const fr = Math.abs(f - 0.5) < 0.01 ? '½' : Math.abs(f - 1 / 3) < 0.01 ? '⅓' : '⅔'; return (w || '') + fr; };
  function options(ans, near) { const s = new Set([fmt(ans)]); const out = [ans]; for (const v of shuffle(near)) { if (out.length === 4) break; if (v > 0 && !s.has(fmt(v))) { s.add(fmt(v)); out.push(v); } } return shuffle(out.map(fmt)); }
  function value() {
    const kind = pick(['gote', 'gote', 'reverse', 'ko', 'first', 'first']);
    const x = 1 + R(9), y = 1 + R(9), d = x + y;
    if (kind === 'gote') return { kind, q: `If Black plays here first, Black gains ${x} point${x > 1 ? 's' : ''}. If White plays first, Black loses ${y} instead. Neither move needs an answer. What is one move here worth?`, ans: fmt(d / 2), opts: options(d / 2, [d, d / 2 + 1, d / 2 - 1, x, y, d / 3, d / 2 + 2]), why: `The two outcomes differ by ${x} + ${y} = ${d}. Two moves share that difference, so each is worth ${fmt(d / 2)}.` };
    if (kind === 'reverse') return { kind, q: `White has a sente move here that takes ${d} points from Black. Black can play first and prevent it, but loses the turn. What is Black’s reverse-sente move worth?`, ans: fmt(d), opts: options(d, [d / 2, d * 2, d + 1, d - 1, d / 3, d + 2]), why: `White would have got the ${d} points for free, keeping the turn. So one Black move gains the full ${d}. Compare it directly with gote moves worth ${d} per move.` };
    if (kind === 'ko') { const k = 3 * (1 + R(6)) + pick([0, 0, 1, 2]); return { kind, q: `Winning this ko instead of losing it makes a difference of ${k} points in total. What is one move in the ko worth?`, ans: fmt(k / 3), opts: options(k / 3, [k / 2, k, k / 3 + 1, k / 3 - 1, k / 3 + 2, k / 4 | 0]), why: `A ko takes three moves to decide: two by the winner and one elsewhere by the loser as compensation. ${k} divided by 3 is ${fmt(k / 3)}.` }; }
    for (;;) {
      const g1 = 4 + R(14), g2 = 4 + R(14), rs = 2 + R(8), k = 3 * (1 + R(6));
      const it = shuffle([[`a gote move with a ${g1}-point difference`, g1 / 2], [`a gote move with a ${g2}-point difference`, g2 / 2], [`a ${rs}-point reverse sente`, rs], [`a ko with a ${k}-point difference`, k / 3]]);
      const s = it.map(i => i[1]).sort((a, b) => b - a); if (s[0] - s[1] < 0.4 || g1 === g2) continue;
      const best = it.find(i => i[1] === s[0]);
      return { kind, q: 'Four places are left. Nobody has sente moves remaining. Which do you play first?', ans: best[0], opts: it.map(i => i[0]), why: 'Per move: ' + it.map(i => `${i[0]} = ${fmt(i[1])}`).join('; ') + '.' };
    }
  }
  /* Count a finished board */
  function count(boards) {
    const t = pick(boards), flip = R(8), inv = R(2);
    const tr = s => s.split(' ').filter(Boolean).map(n => { let x = E.LETTERS.indexOf(n[0]), y = +n.slice(1) - 1; if (flip & 1) x = 8 - x; if (flip & 2) y = 8 - y; if (flip & 4) [x, y] = [y, x]; return E.LETTERS[x] + (y + 1); }).join(' ');
    const pos = { size: 9, b: tr(inv ? t.w : t.b), w: tr(inv ? t.b : t.w) }, sc = E.setup(pos).score(), m = sc.areaMargin;
    const say = v => v > 0 ? 'Black by ' + v : 'White by ' + -v;
    const near = shuffle([-6, -4, -2, 2, 4, 6]).slice(0, 3).map(d => m + d);
    return { ...pos, ans: say(m), opts: [m, ...near].sort((a, b) => b - a).map(say), black: sc.area[1], white: sc.area[2], owner: sc.owner,
      why: `Black: ${sc.stones[1]} stones + ${sc.terr[1]} territory = ${sc.area[1]}. White: ${sc.stones[2]} stones + ${sc.terr[2]} territory = ${sc.area[2]}. A shortcut: the whole board is 81, so count only one colour, double it and subtract 81.` };
  }
  return { ladder, race, raceBoard, value, count, fmt };
}
if (typeof module !== 'undefined') module.exports = createDrills;
