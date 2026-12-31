/* SVG board. new BoardView(element, onPlay). render({board, view, last, marks, ghost, dead, owner, hints, turn}) */
class BoardView {
  constructor(el, onPlay) {
    this.el = el; this.onPlay = onPlay; this.state = null; this.cursor = null;
    el.tabIndex = 0;
    el.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') this.hover(this.hit(e)); });
    el.addEventListener('pointerleave', () => this.hover(0));
    el.addEventListener('click', e => { const p = this.hit(e); if (p) this.onPlay(p); });
    el.addEventListener('keydown', e => {
      const s = this.state, k = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (!s) return;
      if (k) { e.preventDefault(); const c = this.cursor || [Math.round((this.x0 + this.x1) / 2), Math.round((this.y0 + this.y1) / 2)];
        this.cursor = [Math.min(this.x1, Math.max(this.x0, c[0] + k[0])), Math.min(this.y1, Math.max(this.y0, c[1] + k[1]))]; this.draw(); }
      else if ((e.key === 'Enter' || e.key === ' ') && this.cursor) { e.preventDefault(); this.onPlay(this.cursor[1] * s.board.w + this.cursor[0]); }
    });
  }
  hit(e) {
    const svg = this.el.querySelector('svg'); if (!svg) return 0;
    const r = svg.getBoundingClientRect(), u = r.width / this.W;
    const x = Math.round((e.clientX - r.left) / u + this.x0 - this.pad), y = Math.round((e.clientY - r.top) / u + this.y0 - this.pad);
    return x < this.x0 || y < this.y0 || x > this.x1 || y > this.y1 ? 0 : y * this.state.board.w + x;
  }
  hover(p) {
    const g = this.el.querySelector('.ghost'); if (!g || !this.state) return;
    const s = this.state, ok = p && s.turn && !s.board.cells[p];
    g.innerHTML = ok ? this.stone(p, s.turn, ' opacity=".45"') : '';
  }
  xy(p) { const w = this.state.board.w; return [p % w - this.x0 + this.pad, Math.floor(p / w) - this.y0 + this.pad]; }
  stone(p, c, extra = '') { const [x, y] = this.xy(p); return `<circle cx="${x}" cy="${y}" r=".475" fill="url(#${c === 1 ? 'sb' : 'sw'})"${extra}/>`; }
  render(s) { this.state = s; this.draw(); }
  draw() {
    const s = this.state, b = s.board, n = b.size; this.pad = 1.15;
    let v = s.view || 'full'; if (n < 19) v = 'full';
    this.x0 = 1; this.y0 = 1; this.x1 = n; this.y1 = n;
    if (v !== 'full') { const k = 12; if (v[1] === 'l') this.x1 = k; else this.x0 = n - k + 1; if (v[0] === 't') this.y1 = k; else this.y0 = n - k + 1; }
    const X = x => x - this.x0 + this.pad, Y = y => y - this.y0 + this.pad;
    const W = this.W = this.x1 - this.x0 + 2 * this.pad, H = this.y1 - this.y0 + 2 * this.pad;
    const lx = this.x0 > 1 ? X(this.x0) - 0.6 : X(1), rx = this.x1 < n ? X(this.x1) + 0.6 : X(n), ty = this.y0 > 1 ? Y(this.y0) - 0.6 : Y(1), by = this.y1 < n ? Y(this.y1) + 0.6 : Y(n);
    let o = '', lines = '';
    for (let x = this.x0; x <= this.x1; x++) lines += `M${X(x)} ${ty}V${by}`;
    for (let y = this.y0; y <= this.y1; y++) lines += `M${lx} ${Y(y)}H${rx}`;
    o += `<path d="${lines}" stroke="#3a2712" stroke-width=".035" fill="none" stroke-linecap="square"/>`;
    const st = n === 19 ? [4, 10, 16] : n === 13 ? [4, 7, 10] : [3, 5, 7];
    for (const x of st) for (const y of st) if (x >= this.x0 && x <= this.x1 && y >= this.y0 && y <= this.y1 && (n === 19 || (x === st[1]) === (y === st[1]))) o += `<circle cx="${X(x)}" cy="${Y(y)}" r=".1" fill="#3a2712"/>`;
    const L = createGoEngine.LETTERS || 'ABCDEFGHJKLMNOPQRST';
    for (let x = this.x0; x <= this.x1; x++) { const t = `<text x="${X(x)}" class="co"`; if (this.y0 === 1) o += `${t} y=".38">${L[x - 1]}</text>`; if (this.y1 === n) o += `${t} y="${H - 0.38}">${L[x - 1]}</text>`; }
    for (let y = this.y0; y <= this.y1; y++) { const t = `<text y="${Y(y)}" class="co"`; if (this.x0 === 1) o += `${t} x=".38">${n - y + 1}</text>`; if (this.x1 === n) o += `${t} x="${W - 0.38}">${n - y + 1}</text>`; }
    const vis = p => { const x = p % b.w, y = Math.floor(p / b.w); return x >= this.x0 && x <= this.x1 && y >= this.y0 && y <= this.y1; };
    const dead = new Set(s.dead || []);
    let sh = '', stn = '', top = '';
    for (const p of b.points) if (vis(p)) {
      const c = b.cells[p], [x, y] = this.xy(p);
      if (c) { sh += `<circle cx="${x + 0.05}" cy="${y + 0.08}" r=".475"/>`; stn += this.stone(p, c, dead.has(p) ? ' opacity=".4"' : ''); }
      if (s.owner) { const v = s.owner[p], q = s.exact ? (v === 1 ? 1 : v === 2 ? -1 : 0) : v; if (Math.abs(q) > 0.25 && (!c || (c === 1) !== (q > 0))) top += `<rect x="${x - 0.17}" y="${y - 0.17}" width=".34" height=".34" fill="${q > 0 ? '#111' : '#fff'}" stroke="#0006" stroke-width=".02" opacity="${Math.min(1, Math.abs(q) + 0.1)}"/>`; }
    }
    o += `<g fill="#2b1a08" opacity=".35">${sh}</g>${stn}<g class="ghost"></g>${top}`;
    if (s.last && b.cells[s.last] && vis(s.last) && !(s.marks && s.marks[b.name(s.last)])) { const [x, y] = this.xy(s.last); o += `<circle cx="${x}" cy="${y}" r=".2" fill="#d5311c"/>`; }
    for (const [name, t] of Object.entries(s.marks || {})) {
      const p = b.at(name); if (!p || !vis(p)) continue; const [x, y] = this.xy(p), c = b.cells[p];
      if (!c) o += `<circle cx="${x}" cy="${y}" r=".4" fill="#e3b264"/>`;
      const fs = t.length > 4 ? 0.3 : t.length > 2 ? 0.38 : 0.62;
      o += `<text x="${x}" y="${y}" class="mk" font-size="${fs}" fill="${c === 1 ? '#fff' : c === 2 ? '#111' : '#a81d0c'}">${t}</text>`;
    }
    if (this.cursor && document.activeElement === this.el) o += `<rect x="${X(this.cursor[0]) - 0.5}" y="${Y(this.cursor[1]) - 0.5}" width="1" height="1" fill="none" stroke="#d5311c" stroke-width=".08"/>`;
    this.el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true"><defs><radialGradient id="sb" cx=".36" cy=".3" r=".75"><stop offset="0" stop-color="#5d6168"/><stop offset=".45" stop-color="#1d1f23"/><stop offset="1" stop-color="#050506"/></radialGradient><radialGradient id="sw" cx=".36" cy=".3" r=".8"><stop offset="0" stop-color="#fff"/><stop offset=".6" stop-color="#f2f0ea"/><stop offset="1" stop-color="#c4c0b6"/></radialGradient></defs>${o}</svg>`;
    const cnt = c => b.points.filter(p => b.cells[p] === c).length;
    this.el.setAttribute('aria-label', `Go board, ${n} by ${n}. Black ${cnt(1)} stones, White ${cnt(2)} stones.` + (s.last ? ` Last move ${b.name(s.last)}.` : '') + ' Use the arrow keys and Enter to play.');
  }
}
