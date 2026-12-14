// ------------------------------------------------------------ editor: structural formulas (list, drawing, SMILES)
// Own small touch editor instead of a ready-made one (Ketcher > 15 MB, JSME 0.56 MB, desktop-sized controls): it writes SMILES,
// the preview and the quiz show it with SmilesDrawer as before. A structure that is already there opens with SmilesDrawer's
// coordinates, so a wrong bond or atom can be fixed in place. Not drawn here: wedges (stereo), reactions, lone pairs.
const MOL_LIST = [
  ['Alkane', [['Methan', 'C'], ['Ethan', 'CC'], ['Propan', 'CCC'], ['Butan', 'CCCC'], ['2-Methylpropan (Isobutan)', 'CC(C)C'], ['Pentan', 'CCCCC'], ['Hexan', 'CCCCCC'],
    ['Heptan', 'CCCCCCC'], ['Octan', 'CCCCCCCC'], ['Nonan', 'CCCCCCCCC'], ['Decan', 'CCCCCCCCCC'], ['Cyclopentan', 'C1CCCC1'], ['Cyclohexan', 'C1CCCCC1']]],
  ['Alkene und Alkine', [['Ethen', 'C=C'], ['Propen', 'C=CC'], ['But-1-en', 'C=CCC'], ['But-2-en', 'CC=CC'], ['Buta-1,3-dien', 'C=CC=C'], ['Isopren', 'CC(=C)C=C'],
    ['Ethin', 'C#C'], ['Propin', 'CC#C']]],
  ['Halogenalkane', [['Chlormethan', 'CCl'], ['Dichlormethan', 'ClCCl'], ['Trichlormethan (Chloroform)', 'ClC(Cl)Cl'], ['Tetrachlormethan', 'ClC(Cl)(Cl)Cl'],
    ['Chlorethan', 'CCCl'], ['Bromethan', 'CCBr'], ['Chlorethen (Vinylchlorid)', 'C=CCl']]],
  ['Alkohole', [['Methanol', 'CO'], ['Ethanol', 'CCO'], ['Propan-1-ol', 'CCCO'], ['Propan-2-ol', 'CC(C)O'], ['Butan-1-ol', 'CCCCO'], ['2-Methylpropan-2-ol', 'CC(C)(C)O'],
    ['Ethandiol (Glykol)', 'OCCO'], ['Propantriol (Glycerin)', 'OCC(O)CO'], ['Cyclohexanol', 'OC1CCCCC1']]],
  ['Aldehyde und Ketone', [['Methanal (Formaldehyd)', 'C=O'], ['Ethanal', 'CC=O'], ['Propanal', 'CCC=O'], ['Propanon (Aceton)', 'CC(C)=O'], ['Butanon', 'CCC(C)=O'], ['Benzaldehyd', 'O=Cc1ccccc1']]],
  ['Carbonsäuren', [['Methansäure (Ameisensäure)', 'OC=O'], ['Ethansäure (Essigsäure)', 'CC(=O)O'], ['Propansäure', 'CCC(=O)O'], ['Butansäure', 'CCCC(=O)O'],
    ['Ethandisäure (Oxalsäure)', 'OC(=O)C(=O)O'], ['Milchsäure', 'CC(O)C(=O)O'], ['Citronensäure', 'OC(=O)CC(O)(CC(=O)O)C(=O)O'], ['Benzoesäure', 'OC(=O)c1ccccc1'],
    ['Salicylsäure', 'OC(=O)c1ccccc1O'], ['Acetylsalicylsäure (Aspirin)', 'CC(=O)Oc1ccccc1C(=O)O'], ['Palmitinsäure', 'CCCCCCCCCCCCCCCC(=O)O'],
    ['Stearinsäure', 'CCCCCCCCCCCCCCCCCC(=O)O'], ['Ölsäure', 'CCCCCCCC/C=C\\CCCCCCCC(=O)O']]],
  ['Ester und Ether', [['Ethansäureethylester (Ethylacetat)', 'CCOC(C)=O'], ['Methansäuremethylester', 'COC=O'], ['Dimethylether', 'COC'], ['Diethylether', 'CCOCC']]],
  ['Stickstoffverbindungen', [['Methylamin', 'CN'], ['Ethylamin', 'CCN'], ['Harnstoff', 'NC(N)=O'], ['Anilin', 'Nc1ccccc1'], ['Paracetamol', 'CC(=O)Nc1ccc(O)cc1']]],
  ['Aromaten', [['Benzol', 'c1ccccc1'], ['Toluol', 'Cc1ccccc1'], ['Phenol', 'Oc1ccccc1'], ['Styrol', 'C=Cc1ccccc1'], ['Naphthalin', 'c1ccc2ccccc2c1']]],
  ['Kohlenhydrate', [['Glucose (Kettenform)', 'OCC(O)C(O)C(O)C(O)C=O'], ['α-D-Glucose', 'OC[C@H]1O[C@H](O)[C@H](O)[C@@H](O)[C@@H]1O'],
    ['β-D-Glucose', 'OC[C@H]1O[C@@H](O)[C@H](O)[C@@H](O)[C@@H]1O'], ['Fructose (Kettenform)', 'OCC(O)C(O)C(O)C(=O)CO'],
    ['Ribose (Kettenform)', 'OCC(O)C(O)C(O)C=O'], ['Saccharose', 'OC[C@H]1O[C@@](CO)(O[C@H]2O[C@H](CO)[C@@H](O)[C@H](O)[C@H]2O)[C@@H](O)[C@@H]1O']]],
  ['Aminosäuren', [['Glycin', 'NCC(=O)O'], ['Alanin', 'CC(N)C(=O)O'], ['Valin', 'CC(C)C(N)C(=O)O'], ['Leucin', 'CC(C)CC(N)C(=O)O'], ['Serin', 'OCC(N)C(=O)O'],
    ['Cystein', 'SCC(N)C(=O)O'], ['Asparaginsäure', 'NC(CC(=O)O)C(=O)O'], ['Glutaminsäure', 'NC(CCC(=O)O)C(=O)O'], ['Lysin', 'NCCCCC(N)C(=O)O'],
    ['Phenylalanin', 'NC(Cc1ccccc1)C(=O)O'], ['Tyrosin', 'NC(Cc1ccc(O)cc1)C(=O)O'], ['Tryptophan', 'NC(Cc1c[nH]c2ccccc12)C(=O)O']]],
  ['Nukleinbasen', [['Adenin', 'Nc1ncnc2[nH]cnc12'], ['Guanin', 'Nc1nc2[nH]cnc2c(=O)[nH]1'], ['Cytosin', 'Nc1cc[nH]c(=O)n1'], ['Thymin', 'Cc1c[nH]c(=O)[nH]c1=O'], ['Uracil', 'O=c1cc[nH]c(=O)[nH]1']]],
  ['Biologie und Medizin', [['Coffein', 'Cn1cnc2c1c(=O)n(C)c(=O)n2C'], ['Nikotin', 'CN1CCCC1c1cccnc1'], ['Ascorbinsäure (Vitamin C)', 'OCC(O)C1OC(=O)C(O)=C1O'],
    ['Dopamin', 'NCCc1ccc(O)c(O)c1'], ['Adrenalin', 'CNCC(O)c1ccc(O)c(O)c1'], ['Serotonin', 'NCCc1c[nH]c2ccc(O)cc12'], ['Acetylcholin', 'CC(=O)OCC[N+](C)(C)C'], ['Ibuprofen', 'CC(C)Cc1ccc(cc1)C(C)C(=O)O']]],
  ['Anorganisch', [['Wasser', 'O'], ['Ammoniak', 'N'], ['Kohlenstoffdioxid', 'O=C=O'], ['Kohlensäure', 'OC(=O)O'], ['Schwefelsäure', 'OS(=O)(=O)O'], ['Salpetersäure', 'O[N+](=O)[O-]'],
    ['Phosphorsäure', 'OP(=O)(O)O'], ['Wasserstoffperoxid', 'OO'], ['Ozon', '[O-][O+]=O'], ['Chlorwasserstoff', 'Cl'], ['Schwefelwasserstoff', 'S'], ['Blausäure', 'C#N']]]
];
// Valences: the lowest one that fits the bonds (as in SMILES); charges as usual (N+ 4, O- 1, C+/- 3 …).
const MOL_VAL = { C: [4], N: [3, 5], O: [2], S: [2, 4, 6], P: [3, 5], B: [3], Si: [4], F: [1], Cl: [1, 3, 5, 7], Br: [1, 3, 5], I: [1, 3, 5, 7], H: [1], Se: [2, 4, 6] };
const MOL_ORGANIC = new Set(['B', 'C', 'N', 'O', 'P', 'S', 'F', 'Cl', 'Br', 'I']);
const MOL_ELEMENTS = ['C', 'H', 'O', 'N', 'S', 'P', 'F', 'Cl', 'Br', 'I'];
const MOL_MORE = ['Si', 'B', 'Na', 'K', 'Li', 'Mg', 'Ca', 'Al', 'Fe', 'Cu', 'Zn', 'Ag', 'Se'];
const MOL_COLOR = { O: '#d0302f', N: '#2456d6', F: '#15803d', Cl: '#15803d', Br: '#a5480f', I: '#7e22ce', P: '#c2410c', S: '#a16207', B: '#c2410c', Si: '#a5480f' };
function molValence(el, q, used) {
  const base = MOL_VAL[el]; if (!base) return used; // metals: no hydrogens
  const shift = (el === 'N' || el === 'P') ? q : (el === 'O' || el === 'S') ? q : (el === 'C' || el === 'B') ? -Math.abs(q) : -Math.abs(q);
  for (const v of base) { const w = v + shift; if (w >= used) return w; }
  return used;
}
function molBondSum(m, a) { let s = 0; for (const b of m.bonds) if (b.a === a || b.b === a) s += b.o; return s; }
function molHCount(m, a) { if (a.el === 'H' || !MOL_VAL[a.el]) return 0; const used = molBondSum(m, a); return Math.max(0, molValence(a.el, a.q, used) - used); }
function molMaxBonds(a) { const v = MOL_VAL[a.el]; if (!v) return 8; return v[v.length - 1] + Math.abs(a.q || 0); }
function molNeighbors(m, a) { const out = []; for (const b of m.bonds) { if (b.a === a) out.push(b.b); else if (b.b === a) out.push(b.a); } return out; }
function molBondOf(m, a, b) { return m.bonds.find(x => (x.a === a && x.b === b) || (x.a === b && x.b === a)); }

// ---- SMILES writer (Kekulé form, no stereo): DFS with ring closures, branches in parentheses, components joined by "."
function molToSmiles(m) {
  const seen = new Set(), parts = [];
  for (const start0 of m.atoms) {
    if (seen.has(start0)) continue;
    // start at an atom with one neighbour if this component has one (reads like a chain: CCO instead of C(C)O)
    const comp = [], stack = [start0]; const inComp = new Set([start0]);
    while (stack.length) { const a = stack.pop(); comp.push(a); for (const n of molNeighbors(m, a)) if (!inComp.has(n)) { inComp.add(n); stack.push(n); } }
    const start = comp.find(a => molNeighbors(m, a).length === 1 && a.el !== 'H') || comp.find(a => a.el !== 'H') || start0;
    // pass 1: DFS tree, preorder, back edges (ring closures)
    const order = new Map(), children = new Map(), closures = [];
    const visit = (a, from) => {
      order.set(a, order.size); seen.add(a); children.set(a, []);
      for (const n of molNeighbors(m, a)) {
        if (n === from) continue;
        if (!order.has(n)) { children.get(a).push(n); visit(n, a); }
        else if (order.get(n) < order.get(a) && !closures.some(c => (c[0] === n && c[1] === a))) closures.push([n, a]);
      }
    };
    visit(start, null);
    // pass 2: write
    const open = new Map(), free = [];
    let next = 1;
    const num = d => d < 10 ? String(d) : '%' + d;
    const bsym = b => b.o === 2 ? '=' : b.o === 3 ? '#' : '';
    const write = a => {
      let s = molAtomSmiles(m, a);
      for (const c of closures) {
        if (c[0] === a) { const d = free.length ? free.sort((x, y) => x - y).shift() : next++; open.set(c, d); s += bsym(molBondOf(m, c[0], c[1])) + num(d); }
        else if (c[1] === a) { const d = open.get(c); s += num(d); free.push(d); }
      }
      const kids = children.get(a);
      kids.forEach((k, i) => { const sub = bsym(molBondOf(m, a, k)) + write(k); s += i < kids.length - 1 ? '(' + sub + ')' : sub; });
      return s;
    };
    parts.push(write(start));
  }
  return parts.join('.');
}
function molAtomSmiles(m, a) {
  const q = a.q || 0, qs = q ? (q > 0 ? '+' : '-') + (Math.abs(q) > 1 ? Math.abs(q) : '') : '';
  if (a.el === 'H') return '[H' + qs + ']';
  if (!q && MOL_ORGANIC.has(a.el)) return a.el;
  const hc = molHCount(m, a);
  return '[' + a.el + (hc ? 'H' + (hc > 1 ? hc : '') : '') + qs + ']';
}

// ---- SMILES reader: SmilesDrawer parses and lays out; aromatic rings are turned into alternating double bonds (Kekulé)
function molFromSmiles(code) {
  const SD = lib('smiles', 'SmilesDrawer');
  let m = null, err = null;
  SD.parse(code, tree => {
    const d = new SD.SvgDrawer({ bondLength: 30, explicitHydrogens: true, compactDrawing: false });
    d.draw(tree, document.createElementNS('http://www.w3.org/2000/svg', 'svg'), 'light');
    const g = d.preprocessor.graph;
    const atoms = g.vertices.map(v => ({ el: v.value.element.length > 1 ? v.value.element[0].toUpperCase() + v.value.element.slice(1).toLowerCase() : v.value.element.toUpperCase(),
      x: v.position.x / 30, y: v.position.y / 30, q: (v.value.bracket && v.value.bracket.charge) || 0, hc: v.value.bracket ? v.value.bracket.hcount : null, ar: !!v.value.isPartOfAromaticRing }));
    const bonds = g.edges.map(e => ({ a: atoms[e.sourceId], b: atoms[e.targetId], o: e.bondType === '=' ? 2 : e.bondType === '#' ? 3 : 1, ar: !!e.isPartOfAromaticRing }));
    m = { atoms, bonds };
    molKekulize(m);
    atoms.forEach(a => { delete a.hc; delete a.ar; }); bonds.forEach(b => delete b.ar);
  }, e => { err = e || 'SMILES'; });
  if (err || !m) throw new Error(String(err && err.message || err || 'SMILES'));
  return m;
}
function molKekulize(m) {
  const arBonds = m.bonds.filter(b => b.ar && b.o === 1);
  if (!arBonds.length) return;
  const need = new Set(m.atoms.filter(a => a.ar && (a.el === 'C' || ((a.el === 'N' || a.el === 'P') && !a.hc && molNeighbors(m, a).length < 3))
    && !m.bonds.some(b => (b.a === a || b.b === a) && b.o === 2)));
  const used = new Set();
  const solve = () => {
    const a = [...need].find(x => !used.has(x)); if (!a) return true;
    for (const b of arBonds) {
      const o = b.a === a ? b.b : b.b === a ? b.a : null;
      if (!o || used.has(o) || !need.has(o)) continue;
      used.add(a); used.add(o); b.o = 2;
      if (solve()) return true;
      used.delete(a); used.delete(o); b.o = 1;
    }
    return false;
  };
  if (!solve()) arBonds.forEach(b => { b.o = 1; });
}

// ---- the drawing area
function molDrawer(m0, onChange) {
  let m = m0 || { atoms: [], bonds: [] };
  let tool = { t: 'atom', el: 'C' };
  const undo = [];
  const SNAP = () => JSON.stringify({ a: m.atoms.map(a => [a.x, a.y, a.el, a.q || 0]), b: m.bonds.map(b => [m.atoms.indexOf(b.a), m.atoms.indexOf(b.b), b.o]) });
  const LOAD = s => { const d = JSON.parse(s); const atoms = d.a.map(([x, y, el, q]) => ({ x, y, el, q })); m = { atoms, bonds: d.b.map(([a, b, o]) => ({ a: atoms[a], b: atoms[b], o })) }; };
  const push = () => { undo.push(SNAP()); if (undo.length > 80) undo.shift(); };
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'mol-canvas'); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', t('molCanvas'));
  const wrap = h('div', { class: 'mol-area' }, svg, h('div', { class: 'mol-empty' }, t('molEmpty')));
  let S = 46, ox = 0, oy = 0; // pixels per bond length and the offset of the origin
  const W = () => wrap.clientWidth || 600, H = () => wrap.clientHeight || 360;
  const toPx = (x, y) => [x * S + ox, y * S + oy], toW = (px, py) => [(px - ox) / S, (py - oy) / S];
  function fit() {
    if (!m.atoms.length) { S = 52; ox = W() / 2; oy = H() / 2; return; }
    const xs = m.atoms.map(a => a.x), ys = m.atoms.map(a => a.y);
    const w = Math.max(...xs) - Math.min(...xs), hh = Math.max(...ys) - Math.min(...ys);
    S = Math.max(18, Math.min(64, (W() - 80) / Math.max(w, 0.01), (H() - 70) / Math.max(hh, 0.01)));
    ox = W() / 2 - (Math.max(...xs) + Math.min(...xs)) / 2 * S; oy = H() / 2 - (Math.max(...ys) + Math.min(...ys)) / 2 * S;
  }
  const NS = 'http://www.w3.org/2000/svg';
  const el = (tag, attrs, txt) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (txt != null) e.textContent = txt; return e; };
  const labelled = a => a.el !== 'C' || a.q || !molNeighbors(m, a).length;
  function draw() {
    svg.setAttribute('viewBox', '0 0 ' + W() + ' ' + H());
    svg.replaceChildren();
    wrap.classList.toggle('has-atoms', m.atoms.length > 0);
    const g = el('g', { class: 'mol-bonds' });
    for (const b of m.bonds) {
      let [x1, y1] = toPx(b.a.x, b.a.y), [x2, y2] = toPx(b.b.x, b.b.y);
      const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len;
      const cut = 0.36 * S;
      if (labelled(b.a)) { x1 += ux * cut; y1 += uy * cut; }
      if (labelled(b.b)) { x2 -= ux * cut; y2 -= uy * cut; }
      const nx = -uy, ny = ux, off = Math.max(3.5, S * 0.1);
      const offs = b.o === 2 ? [-off / 1.4, off / 1.4] : b.o === 3 ? [-off, 0, off] : [0];
      g.append(el('line', { x1, y1, x2, y2, class: 'mol-hit' }));
      for (const o of offs) g.append(el('line', { x1: x1 + nx * o, y1: y1 + ny * o, x2: x2 + nx * o, y2: y2 + ny * o, class: 'mol-bond' }));
    }
    svg.append(g);
    for (const a of m.atoms) {
      const [x, y] = toPx(a.x, a.y), ga = el('g', { class: 'mol-atom' });
      ga.append(el('circle', { cx: x, cy: y, r: Math.max(16, S * 0.36), class: 'mol-hit' }));
      if (labelled(a)) {
        const hc = molHCount(m, a), q = a.q || 0, fs = Math.round(Math.max(14, S * 0.42)), fill = MOL_COLOR[a.el] || '#1c1b3f';
        // element symbol centred on the atom, H group on the side away from the bonds (like the preview)
        const nb = molNeighbors(m, a), left = nb.length && nb.reduce((s2, o) => s2 + (o.x - a.x), 0) > 0.05;
        const txt = el('text', { x, y, class: 'mol-label', fill, 'font-size': fs }, a.el);
        const half = fs * (a.el.length > 1 ? 0.62 : 0.36);
        let side = null;
        if (hc || q) {
          side = el('text', { x: left ? x - half : x + half, y, class: 'mol-label', fill, 'font-size': fs, style: 'text-anchor:' + (left ? 'end' : 'start') });
          if (hc) { side.append(document.createTextNode('H')); if (hc > 1) side.append(el('tspan', { dy: fs * 0.28, 'font-size': '70%' }, String(hc))); }
          if (q) side.append(el('tspan', { dy: hc > 1 ? -fs * 0.62 : -fs * 0.34, 'font-size': '70%' }, (Math.abs(q) > 1 ? Math.abs(q) : '') + (q > 0 ? '+' : '−')));
        }
        ga.append(el('circle', { cx: x, cy: y, r: Math.max(11, S * 0.3), class: 'mol-bg' }), txt);
        if (side) ga.append(side);
      } else ga.append(el('circle', { cx: x, cy: y, r: 3.2, class: 'mol-dot' }));
      svg.append(ga);
    }
    if (ghost) svg.append(el('line', { x1: ghost[0], y1: ghost[1], x2: ghost[2], y2: ghost[3], class: 'mol-ghost' }));
  }
  function changed() { draw(); onChange(); }
  // hit tests in pixels
  function atomAt(px, py, skip) { let best = null, bd = Math.max(20, S * 0.42); for (const a of m.atoms) { if (a === skip) continue; const [x, y] = toPx(a.x, a.y), d = Math.hypot(x - px, y - py); if (d < bd) { bd = d; best = a; } } return best; }
  function bondAt(px, py) {
    let best = null, bd = 14;
    for (const b of m.bonds) {
      const [x1, y1] = toPx(b.a.x, b.a.y), [x2, y2] = toPx(b.b.x, b.b.y), dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy || 1;
      const t0 = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / l2)), d = Math.hypot(x1 + t0 * dx - px, y1 + t0 * dy - py);
      if (d < bd && t0 > 0.15 && t0 < 0.85) { bd = d; best = b; }
    }
    return best;
  }
  // a free direction for a new bond at atom a (zigzag for chains, the largest gap otherwise)
  function freeDir(a) {
    const ns = molNeighbors(m, a);
    const angs = ns.map(n => Math.atan2(n.y - a.y, n.x - a.x)).sort((x, y) => x - y);
    let cands;
    if (!angs.length) cands = [-Math.PI / 6];
    else if (angs.length === 1) {
      const n = ns[0], nn = molNeighbors(m, n).filter(x => x !== a);
      const base = angs[0];
      cands = [base + 2 * Math.PI / 3, base - 2 * Math.PI / 3];
      if (nn.length) { // continue the zigzag: the new bond points away from the side of the previous one
        const prev = Math.atan2(nn[0].y - n.y, nn[0].x - n.x), side = Math.sin(prev - base);
        cands.sort((p, q) => Math.sign(Math.sin(q - base)) * side - Math.sign(Math.sin(p - base)) * side);
      }
    } else {
      cands = [];
      for (let i = 0; i < angs.length; i++) { const a1 = angs[i], a2 = i + 1 < angs.length ? angs[i + 1] : angs[0] + 2 * Math.PI; cands.push([a2 - a1, (a1 + a2) / 2]); }
      cands = cands.sort((p, q) => q[0] - p[0]).map(c => c[1]);
    }
    const crowd = ang => { const x = a.x + Math.cos(ang), y = a.y + Math.sin(ang); return Math.min(9, ...m.atoms.filter(o => o !== a).map(o => Math.hypot(o.x - x, o.y - y))); };
    return cands.find(c => crowd(c) > 0.55) ?? cands.sort((p, q) => crowd(q) - crowd(p))[0];
  }
  function canBond(a, add) { return molBondSum(m, a) + add <= molMaxBonds(a); }
  function addAtom(x, y, elx) { const a = { x, y, el: elx, q: 0 }; m.atoms.push(a); return a; }
  function addBond(a, b, o) { if (a === b || molBondOf(m, a, b)) return null; const bd = { a, b, o: o || 1 }; m.bonds.push(bd); return bd; }
  function grow(a, elx) {
    if (!canBond(a, 1)) return false;
    const ang = freeDir(a), x = a.x + Math.cos(ang), y = a.y + Math.sin(ang);
    const near = m.atoms.find(o => o !== a && Math.hypot(o.x - x, o.y - y) < 0.3);
    if (near) { if (!canBond(near, 1)) return false; addBond(a, near, 1); } else addBond(a, addAtom(x, y, elx), 1);
    return true;
  }
  function ring(n, arom, at) { // at: null (free point {x,y}), an atom or a bond
    const R = 1 / (2 * Math.sin(Math.PI / n));
    let verts = [], cx, cy, startAng, dir = 1;
    if (at && at.bond) {
      const { a, b } = at.bond, mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1;
      let nx = -dy / l, ny = dx / l;
      const side = s => m.atoms.filter(o => (o.x - mx) * nx * s + (o.y - my) * ny * s > 0.1 && Math.hypot(o.x - mx, o.y - my) < 2.2).length;
      if (side(1) > side(-1)) { nx = -nx; ny = -ny; }
      const ap = 1 / (2 * Math.tan(Math.PI / n)); cx = mx + nx * ap; cy = my + ny * ap;
      startAng = Math.atan2(a.y - cy, a.x - cx);
      const angB = Math.atan2(b.y - cy, b.x - cx); dir = Math.sin(angB - startAng) > 0 ? 1 : -1;
      verts = [a, b];
    } else if (at && at.atom) {
      const a = at.atom, ang = freeDir(a); cx = a.x + Math.cos(ang) * R; cy = a.y + Math.sin(ang) * R;
      startAng = Math.atan2(a.y - cy, a.x - cx); verts = [a];
    } else { cx = at.x; cy = at.y; startAng = -Math.PI / 2; }
    for (let k = verts.length; k < n; k++) {
      const ang = startAng + dir * k * 2 * Math.PI / n, x = cx + Math.cos(ang) * R, y = cy + Math.sin(ang) * R;
      verts.push(m.atoms.find(o => Math.hypot(o.x - x, o.y - y) < 0.3) || addAtom(x, y, 'C'));
    }
    const ringBonds = [];
    for (let k = 0; k < n; k++) { const a = verts[k], b = verts[(k + 1) % n]; ringBonds.push(molBondOf(m, a, b) || addBond(a, b, 1)); }
    if (arom) { // alternating double bonds, starting where they fit
      for (const par of [0, 1]) {
        const ok = ringBonds.every((b, k) => k % 2 !== par || b.o === 2 || (canBond(b.a, 1) && canBond(b.b, 1) && !m.bonds.some(o => o !== b && o.o === 2 && (o.a === b.a || o.b === b.a || o.a === b.b || o.b === b.b))));
        if (ok) { ringBonds.forEach((b, k) => { if (k % 2 === par) b.o = 2; }); break; }
      }
    }
  }
  function erase(a, b) {
    if (a) { m.atoms = m.atoms.filter(x => x !== a); m.bonds = m.bonds.filter(x => x.a !== a && x.b !== a); }
    if (b) m.bonds = m.bonds.filter(x => x !== b);
    m.atoms = m.atoms.filter(x => x.el !== 'H' || molNeighbors(m, x).length || x === a); // stray explicit H go with their atom
  }
  // pointer handling: tap = place/change, drag from an atom = new bond
  let down = null, ghost = null;
  const pt = e => { const r = svg.getBoundingClientRect(); return [(e.clientX - r.left) * W() / r.width, (e.clientY - r.top) * H() / r.height]; };
  svg.addEventListener('pointerdown', e => {
    e.preventDefault(); try { svg.setPointerCapture(e.pointerId); } catch (x) {}
    const [px, py] = pt(e); down = { px, py, atom: atomAt(px, py), bond: null, moved: false };
    if (!down.atom) down.bond = bondAt(px, py);
  });
  svg.addEventListener('pointermove', e => {
    if (!down || !down.atom || tool.t === 'erase') return;
    const [px, py] = pt(e);
    if (!down.moved && Math.hypot(px - down.px, py - down.py) < 10) return;
    down.moved = true;
    const tgt = atomAt(px, py, down.atom), [ax, ay] = toPx(down.atom.x, down.atom.y);
    if (tgt) { const [tx, ty] = toPx(tgt.x, tgt.y); ghost = [ax, ay, tx, ty]; }
    else { const ang = Math.round(Math.atan2(py - ay, px - ax) / (Math.PI / 6)) * Math.PI / 6; ghost = [ax, ay, ax + Math.cos(ang) * S, ay + Math.sin(ang) * S]; down.ang = ang; }
    down.tgt = tgt; draw();
  });
  const finish = e => {
    if (!down) return;
    const d = down; down = null; ghost = null;
    const [px, py] = pt(e);
    push(); let did = true;
    const elx = tool.t === 'atom' ? tool.el : 'C';
    if (d.moved && d.atom) {
      if (d.tgt) { const b = molBondOf(m, d.atom, d.tgt); if (b) did = false; else if (canBond(d.atom, 1) && canBond(d.tgt, 1)) addBond(d.atom, d.tgt, 1); else did = false; }
      else if (canBond(d.atom, 1)) addBond(d.atom, addAtom(d.atom.x + Math.cos(d.ang), d.atom.y + Math.sin(d.ang), elx), 1); else did = false;
    } else if (tool.t === 'erase') { if (d.atom || d.bond) erase(d.atom, d.bond); else did = false; }
    else if (tool.t === 'ring') ring(tool.n, tool.arom, d.atom ? { atom: d.atom } : d.bond ? { bond: d.bond } : (() => { const [x, y] = toW(px, py); return { x, y }; })());
    else if (tool.t === 'charge') { if (d.atom) d.atom.q = Math.max(-3, Math.min(3, (d.atom.q || 0) + tool.d)); else did = false; }
    else if (d.atom) {
      if (d.atom.el !== tool.el) { d.atom.el = tool.el; if (molBondSum(m, d.atom) > molMaxBonds(d.atom)) { undo.pop(); LOAD(undo.length ? undo[undo.length - 1] : SNAP()); did = false; } }
      else did = grow(d.atom, tool.el);
    } else if (d.bond) {
      const nb = d.bond.o % 3 + 1, add = nb - d.bond.o;
      d.bond.o = add > 0 && !(canBond(d.bond.a, add) && canBond(d.bond.b, add)) ? 1 : nb;
    } else { const [x, y] = toW(px, py); addAtom(x, y, tool.el); }
    if (!did) undo.pop();
    changed();
  };
  svg.addEventListener('pointerup', finish);
  svg.addEventListener('pointercancel', () => { down = null; ghost = null; draw(); });
  // toolbar
  const bar1 = h('div', { class: 'mol-tools' }), bar2 = h('div', { class: 'mol-tools' }), more = h('div', { class: 'mol-tools mol-more hidden' });
  const btns = [];
  const tbtn = (label, tl, title, extra) => { const b = h('button', { type: 'button', class: 'mol-btn' + (extra || ''), title, 'aria-label': title, onclick: () => { tool = tl; sync(); } }, label); b._tool = tl; btns.push(b); return b; };
  const sync = () => btns.forEach(b => { const on = b._tool.t === tool.t && b._tool.el === tool.el && b._tool.n === tool.n && b._tool.arom === tool.arom && b._tool.d === tool.d; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
  const ringIcon = (n, arom) => { const sv = document.createElementNS(NS, 'svg'); sv.setAttribute('viewBox', '0 0 24 24'); const pts = []; for (let k = 0; k < n; k++) { const a = -Math.PI / 2 + k * 2 * Math.PI / n; pts.push((12 + 9 * Math.cos(a)).toFixed(1) + ',' + (12 + 9 * Math.sin(a)).toFixed(1)); } sv.innerHTML = '<polygon points="' + pts.join(' ') + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>' + (arom ? '<circle cx="12" cy="12" r="4.4" fill="none" stroke="currentColor" stroke-width="1.8"/>' : ''); return sv; };
  MOL_ELEMENTS.forEach(e => bar1.append(tbtn(h('span', { style: 'color:' + (MOL_COLOR[e] || 'inherit') }, e), { t: 'atom', el: e }, t('molElement', { el: e }), ' el')));
  bar1.append(h('button', { type: 'button', class: 'mol-btn el', title: t('molMore'), 'aria-label': t('molMore'), onclick: () => more.classList.toggle('hidden') }, '…'));
  MOL_MORE.forEach(e => more.append(tbtn(e, { t: 'atom', el: e }, t('molElement', { el: e }), ' el')));
  [[3], [4], [5], [6], [6, true]].forEach(([n, ar]) => bar2.append(tbtn(ringIcon(n, ar), { t: 'ring', n, arom: !!ar }, ar ? t('molBenzene') : t('molRing', { n }))));
  bar2.append(tbtn('+', { t: 'charge', d: 1 }, t('molPlus'), ' el'), tbtn('−', { t: 'charge', d: -1 }, t('molMinus'), ' el'), tbtn(icon('trash'), { t: 'erase' }, t('molErase')),
    h('button', { type: 'button', class: 'mol-btn', title: t('undo'), 'aria-label': t('undo'), onclick: () => { if (!undo.length) return; LOAD(undo.pop()); changed(); } }, icon('undo')),
    h('button', { type: 'button', class: 'mol-btn', title: t('molClear'), 'aria-label': t('molClear'), onclick: () => { if (!m.atoms.length) return; push(); m = { atoms: [], bonds: [] }; fit(); changed(); } }, icon('x')));
  sync();
  const ro = window.ResizeObserver ? new ResizeObserver(() => { if (!down) { fit(); draw(); } }) : null;
  if (ro) ro.observe(wrap);
  return {
    el: h('div', { class: 'mol-drawer' }, bar1, more, bar2, wrap, h('small', { class: 'field-hint' }, t('molHint'))),
    smiles: () => m.atoms.length ? molToSmiles(m) : '',
    set(mm) { m = mm; undo.length = 0; fit(); draw(); },
    show() { fit(); draw(); },
    stop() { if (ro) ro.disconnect(); }
  };
}

function fxMolEditor(part, ctx) {
  let code = part ? part.code : '', mode = part ? 'draw' : 'list', drawer = null, drawnFrom = null;
  const stereo = s => /[@\\/]/.test(s);
  const smi = h('input', { class: 'inp fxe-smiles', value: code, placeholder: 'CCO', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', oninput: () => { code = smi.value.trim(); drawnFrom = null; ctx.changed(); } });
  const note = h('div', { class: 'field-hint mol-note' });
  const search = h('input', { class: 'inp', type: 'search', placeholder: t('molSearch'), oninput: () => drawList() });
  const list = h('div', { class: 'mol-list' });
  const norm = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss');
  function drawList() {
    const q = norm(search.value.trim());
    list.replaceChildren(...MOL_LIST.map(([grp, items]) => {
      const hit = items.filter(([n]) => !q || norm(n).includes(q) || norm(grp).includes(q));
      return hit.length ? h('div', { class: 'mol-grp' }, h('div', { class: 'mol-grp-name' }, grp), h('div', { class: 'mol-chips' }, hit.map(([n, s]) =>
        h('button', { type: 'button', class: 'mol-chip' + (s === code ? ' on' : ''), onclick: () => { code = s; smi.value = s; drawnFrom = null; drawList(); ctx.changed(); } }, n)))) : null;
    }).filter(Boolean));
    if (!list.childNodes.length) list.append(h('p', { class: 'hint' }, t('molNone')));
  }
  const pList = h('div', { class: 'mol-pane' }, search, list), pDraw = h('div', { class: 'mol-pane' }), pSmi = h('div', { class: 'mol-pane' }, h('label', { class: 'field' }, h('span', null, t('molSmiles')), smi, h('small', { class: 'field-hint' }, t('molSmilesHint'))));
  function toDraw() {
    if (!drawer) { drawer = molDrawer(null, () => { code = drawer.smiles(); smi.value = code; drawnFrom = code; ctx.changed(); }); pDraw.append(note, drawer.el); }
    if (code && code !== drawnFrom) {
      try { const mm = molFromSmiles(code); drawer.set(mm); note.textContent = stereo(code) ? t('molStereoLost') : ''; drawnFrom = code; }
      catch (e) { note.textContent = t('molCannotDraw'); }
    } else setTimeout(() => drawer.show(), 0);
  }
  const panes = { list: pList, draw: pDraw, smiles: pSmi };
  const seg = fxSeg([['list', t('molFromList')], ['draw', t('molDraw')], ['smiles', 'SMILES']], mode, k => { mode = k; show(); });
  function show() { Object.entries(panes).forEach(([k, p]) => p.classList.toggle('hidden', k !== mode)); if (mode === 'draw') toDraw(); if (mode === 'list') drawList(); }
  return {
    body: h('div', null, seg, pList, pDraw, pSmi),
    getSrc() { return code ? '\\smiles{' + code + '}' : ''; },
    shown() { show(); },
    closed() { if (drawer) drawer.stop(); }
  };
}
