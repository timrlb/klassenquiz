// ------------------------------------------------------------ structural formulas as Valenzstrichformel
// Tim, 15.12.2026: "Alle Strukturformeln sollen als Valenzstrichformel dargestellt werden, nicht als Skelettformel."
// Every atom is written out (C and H too), bonds as strokes, free electron pairs as short strokes beside the atom.
// Chains without rings are laid out on a right-angled grid like in school books (main chain across, branches up and down,
// a bond is drawn longer where the H atoms would collide); molecules with rings take SmilesDrawer's layout (it only places
// the atoms, the drawing is ours, so both look alike). Benzene rings are drawn with alternating double bonds (Kekulé).
const MOL_VAL = { B: [3], C: [4], N: [3, 5], O: [2], P: [3, 5], S: [2, 4, 6], F: [1], Cl: [1], Br: [1], I: [1] };
const MOL_E = { H: 1, B: 3, C: 4, N: 5, O: 6, P: 5, S: 6, F: 7, Cl: 7, Br: 7, I: 7, Si: 4, Se: 6 };
// SMILES -> atoms {el, arom, h, q, chiral, bracket, rc, start, tok, end} and bonds {a, b, o, arom} (aromatic bonds count 1 here,
// kekulize() adds the double bonds). h = hydrogens written in brackets or left out (lowest valence that fits; aromatic atoms
// one bond more and only the lowest valence). Explicit [H] atoms stay atoms. null when the code cannot be read.
function smilesGraph(smi) {
  smi = String(smi || '').trim(); if (!smi) return null;
  const atoms = [], bonds = [], ring = {}, stack = []; let prev = -1, bond = 0, i = 0, comps = 1, dirs = false;
  const link = (x, y, o) => {
    if (x === y || atoms[x].nb.includes(y)) return false;
    const arom = !o && atoms[x].arom && atoms[y].arom;
    bonds.push({ a: x, b: y, o: o || 1, arom }); atoms[x].nb.push(y); atoms[y].nb.push(x); return true;
  };
  while (i < smi.length) {
    const ch = smi[i];
    if (ch === '(') { if (prev < 0) return null; stack.push(prev); i++; continue; }
    if (ch === ')') { if (!stack.length) return null; prev = stack.pop(); i++; continue; }
    if ('-=#:/\\.'.includes(ch)) {
      bond = ch === '=' ? 2 : ch === '#' ? 3 : ch === '.' ? -1 : 0;
      if (ch === '/' || ch === '\\') dirs = true;
      if (ch === '.') comps++;
      i++; continue;
    }
    if (/[\d%]/.test(ch)) {
      if (prev < 0) return null;
      const d = ch === '%' ? smi.slice(i + 1, i + 3) : ch; i += ch === '%' ? 3 : 1;
      if (ring[d]) { if (!link(prev, ring[d].at, Math.max(bond, ring[d].bond))) return null; delete ring[d]; }
      else ring[d] = { at: prev, bond };
      atoms[prev].rc++; atoms[prev].end = i; bond = 0; continue;
    }
    const start = i; let a;
    if (ch === '[') {
      const j = smi.indexOf(']', i); if (j < 0) return null;
      const m = smi.slice(i + 1, j).match(/^(\d*)([A-Z][a-z]?|[a-z][a-z]?)(@{0,2})(H\d*)?([+-]\d*|\+\+|--)?(:\d+)?$/); if (!m) return null;
      const el = m[2][0].toUpperCase() + m[2].slice(1);
      if (!MOL_E[el]) return null;
      const qs = m[5] || '', q = !qs ? 0 : qs === '++' ? 2 : qs === '--' ? -2 : (qs[0] === '+' ? 1 : -1) * (Number(qs.slice(1)) || 1);
      a = { el, arom: m[2] !== el, h: m[4] ? (Number(m[4].slice(1)) || 1) : 0, q, chiral: m[3], bracket: true, iso: m[1], bh: !!m[4] };
      i = j + 1;
    } else if (/[A-Za-z]/.test(ch)) {
      const two = smi.slice(i, i + 2), el = two === 'Cl' || two === 'Br' ? two : ch.toUpperCase();
      if (!MOL_VAL[el] || (ch !== ch.toUpperCase() && !'bcnops'.includes(ch))) return null;
      a = { el, arom: ch !== ch.toUpperCase(), h: null, q: 0, chiral: '', bracket: false };
      i += el.length;
    } else return null;
    Object.assign(a, { nb: [], rc: 0, start, tok: i, end: i });
    atoms.push(a); const n = atoms.length - 1;
    if (prev >= 0 && bond !== -1) link(prev, n, bond);
    prev = n; bond = 0;
  }
  if (stack.length || Object.keys(ring).length || !atoms.length) return null;
  const order = (x, y) => { const b = bonds.find(b => (b.a === x && b.b === y) || (b.a === y && b.b === x)); return b ? b.o : 0; };
  atoms.forEach((a, k) => {
    a.bo = a.nb.reduce((s, y) => s + order(k, y), 0);
    if (a.h !== null) return;
    const used = a.bo + (a.arom ? 1 : 0), v = a.arom ? MOL_VAL[a.el][0] : MOL_VAL[a.el].find(x => x >= used) || used;
    a.h = Math.max(0, v - used);
  });
  return { atoms, bonds, comps, dirs, smi };
}
// Sum formula of a SMILES ({C: 6, H: 12, O: 6}); null when it cannot read the code.
function smilesFormula(smi) {
  const g = smilesGraph(smi); if (!g) return null;
  const count = {};
  g.atoms.forEach(a => { count[a.el] = (count[a.el] || 0) + 1; if (a.h) count.H = (count.H || 0) + a.h; });
  return count;
}
// Aromatic rings as alternating double bonds: every aromatic atom that still lacks a bond gets exactly one double bond.
function kekulize(g) {
  const need = g.atoms.map(a => a.arom && !a.q && MOL_VAL[a.el] && MOL_VAL[a.el][0] - a.bo - a.h === 1);
  const ar = g.bonds.filter(b => b.arom && need[b.a] && need[b.b]);
  const done = need.map(x => !x);
  const go = () => {
    const k = done.indexOf(false); if (k < 0) return true;
    for (const b of ar) {
      const o = b.a === k ? b.b : b.b === k ? b.a : -1; if (o < 0 || done[o]) continue;
      done[k] = done[o] = true; b.o = 2;
      if (go()) return true;
      done[k] = done[o] = false; b.o = 1;
    }
    return false;
  };
  if (!go()) { ar.forEach(b => { b.o = 1; }); return false; }
  return true;
}
// Free electron pairs: valence electrons minus charge minus bonds (incl. H), halved.
function lonePairs(a, bo) { const e = MOL_E[a.el]; return e ? Math.max(0, Math.floor((e - a.q - bo - a.h) / 2)) : 0; }

// --- layout 1: right-angled grid for chains (no rings, no aromatic atoms, one molecule, no cis/trans marks)
const GRID_DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];   // right, down, left, up
function gridLayout(g) {
  const at = g.atoms.map((a, k) => Object.assign({}, a, { k }));
  // explicit [H] atoms become H counts of their neighbour
  const heavy = at.filter(a => a.el !== 'H' || !a.nb.length || a.nb.every(y => at[y].el === 'H'));
  const idx = new Map(heavy.map((a, k) => [a.k, k]));
  const nb = heavy.map(a => a.nb.filter(y => idx.has(y)).map(y => idx.get(y)));
  const hc = heavy.map(a => a.h + a.nb.filter(y => !idx.has(y)).length);
  const n = heavy.length, nbonds = nb.reduce((s, x) => s + x.length, 0) / 2;
  if (n > 40 || nbonds !== n - 1 || nb.some((x, k) => x.length + hc[k] > 4)) return null;
  // main chain = longest path; it starts on a carbon where it can (H3C–…–OH rather than HO–…–CH3)
  const far = s => { const d = Array(n).fill(-1), p = Array(n).fill(-1), q = [s]; d[s] = 0;
    while (q.length) { const x = q.shift(); nb[x].forEach(y => { if (d[y] < 0) { d[y] = d[x] + 1; p[y] = x; q.push(y); } }); }
    let best = s; d.forEach((v, k) => { if (v > d[best] || (v === d[best] && heavy[k].el === 'C' && heavy[best].el !== 'C')) best = k; }); return { best, p }; };
  const e1 = far(0).best, r = far(e1); let path = []; for (let x = r.best; x >= 0; x = r.p[x]) path.push(x);
  if (heavy[path[0]].el !== 'C' && heavy[path[path.length - 1]].el === 'C') path.reverse();
  const cells = new Map(), log = [], pos = Array(n), hs = [];
  const key = (x, y) => x + ',' + y;
  const set = (x, y, v) => { const k = key(x, y); log.push([k, cells.get(k)]); cells.set(k, v); };
  const undo = m => { while (log.length > m) { const [k, v] = log.pop(); if (v === undefined) cells.delete(k); else cells.set(k, v); } };
  let steps = 0;
  const sideOf = (a, x, y) => { const c = cells.get(key(x, y)); return c && c.side === a; };
  // reserve the free sides of atom a at (x, y); back = direction towards its parent
  const reserve = (a, x, y, back) => GRID_DIRS.forEach(([dx, dy], d) => { if (d !== back && !cells.has(key(x + dx, y + dy))) set(x + dx, y + dy, { side: a }); });
  const putH = (a, x, y, prefs) => {
    let left = hc[a];
    for (const d of prefs) { if (!left) break; const [dx, dy] = GRID_DIRS[d];
      if (sideOf(a, x + dx, y + dy)) { set(x + dx, y + dy, { atom: true }); hs.push({ a, x: x + dx, y: y + dy }); left--; } }
    return !left;
  };
  // places atom a (coming from parent p in direction dir) and everything behind it
  const place = (a, p, x, y, dir) => {
    if (++steps > 20000) return false;
    const back = dir < 0 ? -1 : (dir + 2) % 4;
    set(x, y, { atom: true }); pos[a] = [x, y]; reserve(a, x, y, back);
    const kids = nb[a].filter(y2 => y2 !== p).sort((u, v) => depth(v, a) - depth(u, a));
    const straight = dir < 0 ? 0 : dir, prefs = [straight, (straight + 3) % 4, (straight + 1) % 4, (straight + 2) % 4].filter(d => d !== back);
    const free = prefs.filter(d => sideOf(a, x + GRID_DIRS[d][0], y + GRID_DIRS[d][1])).length;
    if (free < kids.length + hc[a]) return false;
    const go = k => {
      if (k === kids.length) return putH(a, x, y, dir < 0 ? [2, 3, 1, 0] : prefs);
      for (const d of prefs) for (let len = 1; len <= 3; len++) {
        const [dx, dy] = GRID_DIRS[d]; if (!sideOf(a, x + dx, y + dy)) break;
        let ok = true; for (let s = 2; s <= len && ok; s++) ok = !cells.has(key(x + dx * s, y + dy * s));
        if (!ok) break;
        const m = log.length; for (let s = 1; s < len; s++) set(x + dx * s, y + dy * s, { bond: true });
        if (place(kids[k], a, x + dx * len, y + dy * len, d) && go(k + 1)) return true;
        undo(m);
      }
      return false;
    };
    return go(0);
  };
  const dcache = new Map();
  const depth = (a, p) => { const k = a + '>' + p; if (!dcache.has(k)) dcache.set(k, 1 + Math.max(0, ...nb[a].filter(y => y !== p).map(y => depth(y, a)))); return dcache.get(k); };
  // main chain first, so that branches never take a place its own hydrogens need
  path.forEach((a, i) => { set(i, 0, { atom: true }); pos[a] = [i, 0]; });
  path.forEach((a, i) => reserve(a, i, 0, -1));
  const single = path.length === 1;
  for (let i = 0; i < path.length; i++) {
    const a = path[i], [x, y] = pos[a], kids = nb[a].filter(v => v !== path[i - 1] && v !== path[i + 1]);
    // branches up and down (the side away from the last branch first), then the H atoms; the ends also take left/right
    const vert = i % 2 ? [1, 3] : [3, 1], ends = i === 0 && i === path.length - 1 ? [2, 0] : i === 0 ? [2] : i === path.length - 1 ? [0] : [];
    const ok = (function go(k) {
      if (k === kids.length) return putH(a, x, y, single ? [2, 0, 1, 3] : ends.concat(vert));
      for (const d of vert.concat(ends)) for (let len = 1; len <= 3; len++) {
        const [dx, dy] = GRID_DIRS[d]; if (!sideOf(a, x + dx, y + dy)) break;
        let free = true; for (let s = 2; s <= len && free; s++) free = !cells.has(key(x + dx * s, y + dy * s));
        if (!free) break;
        const m = log.length; for (let s = 1; s < len; s++) set(x + dx * s, y + dy * s, { bond: true });
        if (place(kids[k], a, x + dx * len, y + dy * len, d) && go(k + 1)) return true;
        undo(m);
      }
      return false;
    })(0);
    if (!ok) return null;
  }
  const atomsOut = heavy.map((a, k) => ({ el: a.el, q: a.q, x: pos[k][0], y: pos[k][1] }));
  const bondsOut = g.bonds.filter(b => idx.has(b.a) && idx.has(b.b)).map(b => ({ a: idx.get(b.a), b: idx.get(b.b), o: b.o }));
  hs.forEach(hh => { atomsOut.push({ el: 'H', q: 0, x: hh.x, y: hh.y }); bondsOut.push({ a: hh.a, b: atomsOut.length - 1, o: 1 }); });
  return { atoms: atomsOut, bonds: bondsOut, unit: 1 };
}

// --- layout 2: SmilesDrawer places the atoms (rings), with every H written as its own atom
function explicitHSmiles(g) {
  let out = '', last = 0;
  g.atoms.forEach(a => {
    out += g.smi.slice(last, a.start);
    if (a.bracket) {
      // an H inside the brackets counts first among the neighbours; written after the ring digits it moves behind them,
      // so an odd number of ring digits turns the chirality around
      const ch = a.chiral && a.bh && a.rc % 2 ? (a.chiral === '@' ? '@@' : '@') : a.chiral;
      const qs = !a.q ? '' : (a.q > 0 ? '+' : '-') + (Math.abs(a.q) > 1 ? Math.abs(a.q) : '');
      out += '[' + (a.iso || '') + (a.arom ? a.el.toLowerCase() : a.el) + ch + qs + ']';
    } else out += g.smi.slice(a.start, a.tok);
    out += g.smi.slice(a.tok, a.end) + '([H])'.repeat(a.h);
    last = a.end;
  });
  return out + g.smi.slice(last);
}
function ringLayout(g) {
  const SD = lib('smiles', 'SmilesDrawer');
  const drawer = new SD.SvgDrawer({ bondLength: 30, explicitHydrogens: true, compactDrawing: false }), pre = drawer.preprocessor;
  const smi = explicitHSmiles(g); let err = null;
  SD.parse(smi, tree => { pre.initDraw(tree, 'light', false, []); pre.processGraph(); }, e => { err = e || 'SMILES'; });
  if (err) return null;
  const vs = pre.graph.vertices;
  // vertices come in the order of the code: each atom, then the H atoms written behind it
  const atoms = [], bonds = [], map = [];
  let v = 0;
  for (let k = 0; k < g.atoms.length; k++) {
    const a = g.atoms[k], vx = vs[v];
    if (!vx || vx.value.element.toUpperCase() !== a.el.toUpperCase()) return null;
    map[k] = atoms.length; atoms.push({ el: a.el, q: a.q, x: vx.position.x, y: vx.position.y, v: v++ });
    for (let j = 0; j < a.h; j++) { const hv = vs[v]; if (!hv || hv.value.element !== 'H') return null;
      atoms.push({ el: 'H', q: 0, x: hv.position.x, y: hv.position.y, v: v++ }); bonds.push({ a: map[k], b: atoms.length - 1, o: 1 }); }
  }
  if (v !== vs.length) return null;
  g.bonds.forEach(b => bonds.push({ a: map[b.a], b: map[b.b], o: b.o }));
  // wedges from the stereo centres (narrow end at the centre)
  const byV = new Map(atoms.map((a, k) => [a.v, k]));
  pre.graph.edges.forEach(e => {
    if (e.wedge !== 'up' && e.wedge !== 'down') return;
    const s = byV.get(e.sourceId), t = byV.get(e.targetId), bd = bonds.find(b => (b.a === s && b.b === t) || (b.a === t && b.b === s));
    if (!bd) return;
    const centreFirst = vs[e.sourceId].value.isStereoCenter || !vs[e.targetId].value.isStereoCenter;
    bd.a = centreFirst ? s : t; bd.b = centreFirst ? t : s; bd.w = e.wedge;
  });
  return { atoms, bonds, unit: 30 };
}

// --- drawing (same for both layouts): labels, bonds that stop before the labels, electron pairs and charges in the free gaps
const VAL_U = 34, VAL_FS = 15.5;
function valenceSvg(m) {
  const s = VAL_U / m.unit, fs = VAL_FS, gap = 2.2;
  const A = m.atoms.map(a => ({ el: a.el, q: a.q || 0, x: a.x * s, y: a.y * s, hw: fs * (a.el.length > 1 ? 0.5 : 0.36), hh: fs * 0.36 }));
  const nbAng = A.map(() => []), bo = A.map(() => 0);
  m.bonds.forEach(b => { const p = A[b.a], q = A[b.b]; nbAng[b.a].push(Math.atan2(q.y - p.y, q.x - p.x)); nbAng[b.b].push(Math.atan2(p.y - q.y, p.x - q.x)); bo[b.a] += b.o; bo[b.b] += b.o; });
  const exit = (a, ux, uy) => Math.min((a.hw + gap) / Math.max(Math.abs(ux), 1e-6), (a.hh + gap) / Math.max(Math.abs(uy), 1e-6));
  const colour = el => { const c = MOL_THEME[el.toUpperCase()]; return !c || c === MOL_INK ? 'currentColor' : c; };
  const f = v => Math.round(v * 10) / 10;
  const parts = []; let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const grow = (x, y) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); };
  const line = (ax, ay, bx, by, c, w) => parts.push('<line x1="' + f(ax) + '" y1="' + f(ay) + '" x2="' + f(bx) + '" y2="' + f(by) + '" stroke="' + (c || 'currentColor') + '" stroke-width="' + (w || 1.6) + '" stroke-linecap="round"/>');
  m.bonds.forEach(b => {
    const p = A[b.a], q = A[b.b], dx = q.x - p.x, dy = q.y - p.y, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, px = -uy, py = ux;
    const t0 = exit(p, ux, uy), t1 = L - exit(q, ux, uy); if (t1 <= t0) return;
    const sx = p.x + ux * t0, sy = p.y + uy * t0, ex = p.x + ux * t1, ey = p.y + uy * t1;
    if (b.w === 'up') { parts.push('<polygon points="' + [[sx, sy], [ex + px * 3.2, ey + py * 3.2], [ex - px * 3.2, ey - py * 3.2]].map(v => f(v[0]) + ',' + f(v[1])).join(' ') + '" fill="currentColor"/>'); return; }
    if (b.w === 'down') { for (let k = 0; k <= 5; k++) { const tt = k / 5, w = 0.4 + 2.8 * tt, cx = sx + (ex - sx) * tt, cy = sy + (ey - sy) * tt; line(cx + px * w, cy + py * w, cx - px * w, cy - py * w, null, 1.2); } return; }
    const offs = b.o === 2 ? [-2.4, 2.4] : b.o === 3 ? [-3.6, 0, 3.6] : [0];
    offs.forEach(o => line(sx + px * o, sy + py * o, ex + px * o, ey + py * o));
  });
  A.forEach((a, k) => {
    const c = colour(a.el);
    parts.push('<text x="' + f(a.x) + '" y="' + f(a.y + fs * 0.36) + '" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="' + fs + '" fill="' + c + '">' + a.el + '</text>');
    grow(a.x - a.hw, a.y - a.hh); grow(a.x + a.hw, a.y + a.hh);
    const lp = a.el === 'H' ? 0 : lonePairs({ el: a.el, q: a.q, h: 0 }, bo[k]);
    const slots = lp + (a.q ? 1 : 0); if (!slots) return;
    // spread the pairs (and the charge) over the gaps between the bonds, more into the wider gaps
    const ang = nbAng[k].slice().sort((u, v) => u - v), out = [];
    if (!ang.length) { for (let j = 0; j < slots; j++) out.push(-Math.PI / 2 + j * 2 * Math.PI / slots); }
    else {
      const gaps = ang.map((u, j) => ({ from: u, size: (j + 1 < ang.length ? ang[j + 1] : ang[0] + 2 * Math.PI) - u, n: 0 }));
      for (let j = 0; j < slots; j++) gaps.reduce((b, gg) => gg.size / (gg.n + 1) > b.size / (b.n + 1) ? gg : b).n++;
      gaps.forEach(gg => { for (let j = 1; j <= gg.n; j++) out.push(gg.from + gg.size * j / (gg.n + 1)); });
    }
    // the charge takes the slot nearest to top right
    let qi = -1; if (a.q) { let best = 9; out.forEach((t, j) => { const d = Math.abs(Math.atan2(Math.sin(t + Math.PI / 4), Math.cos(t + Math.PI / 4))); if (d < best) { best = d; qi = j; } }); }
    out.forEach((t, j) => {
      const ux = Math.cos(t), uy = Math.sin(t), r = exit(a, ux, uy) + (j === qi ? 4.5 : 1.2), cx = a.x + ux * r, cy = a.y + uy * r;
      if (j === qi) {
        parts.push('<circle cx="' + f(cx) + '" cy="' + f(cy) + '" r="4.6" fill="none" stroke="' + c + '" stroke-width="1.1"/>');
        line(cx - 2.6, cy, cx + 2.6, cy, c, 1.2); if (a.q > 0) line(cx, cy - 2.6, cx, cy + 2.6, c, 1.2);
        grow(cx - 5, cy - 5); grow(cx + 5, cy + 5);
      } else {
        line(cx - uy * 4.6, cy + ux * 4.6, cx + uy * 4.6, cy - ux * 4.6, c, 1.5);
        grow(cx - 5, cy - 5); grow(cx + 5, cy + 5);
      }
    });
  });
  const pad = 3, w = x1 - x0 + 2 * pad, hgt = y1 - y0 + 2 * pad;
  return { w, h: hgt, svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + f(x0 - pad) + ' ' + f(y0 - pad) + ' ' + f(w) + ' ' + f(hgt) + '">' + parts.join('') + '</svg>' };
}
// SMILES -> {html} of a Valenzstrichformel, or null when this way cannot draw it (then the plain SmilesDrawer picture is used)
function valenceMarkup(code) {
  const g = smilesGraph(code); if (!g) return null;
  const chain = g.comps === 1 && !g.dirs && g.atoms.every(a => !a.arom && !a.rc);
  if (!chain) kekulize(g);
  const m = (chain && gridLayout(g)) || ringLayout(g); if (!m) return null;
  return valenceSvg(m);
}
