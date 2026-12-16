// ------------------------------------------------------------ editor: structural formulas from a list (chemistry window, tab "Strukturformel")
// Groups in the order they come up in school (Tim, 14.12.2026: "nach Häufigkeit … früh/oft im Unterricht weiter vorne"):
// inorganic basics, then the homologous series of Sek I, then Oberstufe and biology.
const MOL_LIST = [
  ['Anorganisch', [['Wasser', 'O'], ['Kohlenstoffdioxid', 'O=C=O'], ['Ammoniak', 'N'], ['Chlorwasserstoff', 'Cl'], ['Schwefelsäure', 'OS(=O)(=O)O'], ['Salpetersäure', 'O[N+](=O)[O-]'], ['Phosphorsäure', 'OP(=O)(O)O'], ['Kohlensäure', 'OC(=O)O'], ['Wasserstoffperoxid', 'OO'], ['Schwefelwasserstoff', 'S'], ['Ozon', '[O-][O+]=O'], ['Blausäure', 'C#N']]],
  ['Alkane', [['Methan', 'C'], ['Ethan', 'CC'], ['Propan', 'CCC'], ['Butan', 'CCCC'], ['2-Methylpropan (Isobutan)', 'CC(C)C'], ['Pentan', 'CCCCC'], ['Hexan', 'CCCCCC'],
    ['Heptan', 'CCCCCCC'], ['Octan', 'CCCCCCCC'], ['Nonan', 'CCCCCCCCC'], ['Decan', 'CCCCCCCCCC'], ['Cyclopentan', 'C1CCCC1'], ['Cyclohexan', 'C1CCCCC1']]],
  ['Alkohole', [['Methanol', 'CO'], ['Ethanol', 'CCO'], ['Propan-1-ol', 'CCCO'], ['Propan-2-ol', 'CC(C)O'], ['Butan-1-ol', 'CCCCO'], ['2-Methylpropan-2-ol', 'CC(C)(C)O'],
    ['Ethandiol (Glykol)', 'OCCO'], ['Propantriol (Glycerin)', 'OCC(O)CO'], ['Cyclohexanol', 'OC1CCCCC1']]],
  ['Alkene und Alkine', [['Ethen', 'C=C'], ['Propen', 'C=CC'], ['But-1-en', 'C=CCC'], ['But-2-en', 'CC=CC'], ['Buta-1,3-dien', 'C=CC=C'], ['Isopren', 'CC(=C)C=C'],
    ['Ethin', 'C#C'], ['Propin', 'CC#C']]],
  ['Carbonsäuren', [['Methansäure (Ameisensäure)', 'OC=O'], ['Ethansäure (Essigsäure)', 'CC(=O)O'], ['Propansäure', 'CCC(=O)O'], ['Butansäure', 'CCCC(=O)O'],
    ['Ethandisäure (Oxalsäure)', 'OC(=O)C(=O)O'], ['Milchsäure', 'CC(O)C(=O)O'], ['Citronensäure', 'OC(=O)CC(O)(CC(=O)O)C(=O)O'], ['Benzoesäure', 'OC(=O)c1ccccc1'],
    ['Salicylsäure', 'OC(=O)c1ccccc1O'], ['Acetylsalicylsäure (Aspirin)', 'CC(=O)Oc1ccccc1C(=O)O'], ['Palmitinsäure', 'CCCCCCCCCCCCCCCC(=O)O'],
    ['Stearinsäure', 'CCCCCCCCCCCCCCCCCC(=O)O'], ['Ölsäure', 'CCCCCCCC/C=C\\CCCCCCCC(=O)O']]],
  ['Ester und Ether', [['Ethansäureethylester (Ethylacetat)', 'CCOC(C)=O'], ['Methansäuremethylester', 'COC=O'], ['Dimethylether', 'COC'], ['Diethylether', 'CCOCC']]],
  ['Aldehyde und Ketone', [['Methanal (Formaldehyd)', 'C=O'], ['Ethanal', 'CC=O'], ['Propanal', 'CCC=O'], ['Propanon (Aceton)', 'CC(C)=O'], ['Butanon', 'CCC(C)=O'], ['Benzaldehyd', 'O=Cc1ccccc1']]],
  ['Kohlenhydrate', [['Glucose (Kettenform)', 'OCC(O)C(O)C(O)C(O)C=O'], ['α-D-Glucose', 'OC[C@H]1O[C@H](O)[C@H](O)[C@@H](O)[C@@H]1O'],
    ['β-D-Glucose', 'OC[C@H]1O[C@@H](O)[C@H](O)[C@@H](O)[C@@H]1O'], ['Fructose (Kettenform)', 'OCC(O)C(O)C(O)C(=O)CO'],
    ['Ribose (Kettenform)', 'OCC(O)C(O)C(O)C=O'], ['Saccharose', 'OC[C@H]1O[C@@](CO)(O[C@H]2O[C@H](CO)[C@@H](O)[C@H](O)[C@H]2O)[C@@H](O)[C@@H]1O']]],
  ['Aminosäuren', [['Glycin', 'NCC(=O)O'], ['Alanin', 'CC(N)C(=O)O'], ['Valin', 'CC(C)C(N)C(=O)O'], ['Leucin', 'CC(C)CC(N)C(=O)O'], ['Serin', 'OCC(N)C(=O)O'],
    ['Cystein', 'SCC(N)C(=O)O'], ['Asparaginsäure', 'NC(CC(=O)O)C(=O)O'], ['Glutaminsäure', 'NC(CCC(=O)O)C(=O)O'], ['Lysin', 'NCCCCC(N)C(=O)O'],
    ['Phenylalanin', 'NC(Cc1ccccc1)C(=O)O'], ['Tyrosin', 'NC(Cc1ccc(O)cc1)C(=O)O'], ['Tryptophan', 'NC(Cc1c[nH]c2ccccc12)C(=O)O']]],
  ['Aromaten', [['Benzol', 'c1ccccc1'], ['Toluol', 'Cc1ccccc1'], ['Phenol', 'Oc1ccccc1'], ['Styrol', 'C=Cc1ccccc1'], ['Naphthalin', 'c1ccc2ccccc2c1']]],
  ['Halogenalkane', [['Chlormethan', 'CCl'], ['Dichlormethan', 'ClCCl'], ['Trichlormethan (Chloroform)', 'ClC(Cl)Cl'], ['Tetrachlormethan', 'ClC(Cl)(Cl)Cl'],
    ['Chlorethan', 'CCCl'], ['Bromethan', 'CCBr'], ['Chlorethen (Vinylchlorid)', 'C=CCl']]],
  ['Stickstoffverbindungen', [['Methylamin', 'CN'], ['Ethylamin', 'CCN'], ['Harnstoff', 'NC(N)=O'], ['Anilin', 'Nc1ccccc1'], ['Paracetamol', 'CC(=O)Nc1ccc(O)cc1']]],
  ['Nukleinbasen', [['Adenin', 'Nc1ncnc2[nH]cnc12'], ['Guanin', 'Nc1nc2[nH]cnc2c(=O)[nH]1'], ['Cytosin', 'Nc1cc[nH]c(=O)n1'], ['Thymin', 'Cc1c[nH]c(=O)[nH]c1=O'], ['Uracil', 'O=c1cc[nH]c(=O)[nH]1']]],
  ['Biologie und Medizin', [['Koffein', 'Cn1cnc2c1c(=O)n(C)c(=O)n2C'], ['Nikotin', 'CN1CCCC1c1cccnc1'], ['Ascorbinsäure (Vitamin C)', 'OCC(O)C1OC(=O)C(O)=C1O'],
    ['Dopamin', 'NCCc1ccc(O)c(O)c1'], ['Adrenalin', 'CNCC(O)c1ccc(O)c(O)c1'], ['Serotonin', 'NCCc1c[nH]c2ccc(O)cc12'], ['Acetylcholin', 'CC(=O)OCC[N+](C)(C)C'], ['Ibuprofen', 'CC(C)Cc1ccc(cc1)C(C)C(=O)O']]]
];
// A sum formula as typed ("C6H12O6", "CH3COOH", "Ca(OH)2"): element counts, or null when it is not one plain formula.
function sumFormula(s) {
  s = String(s || '').replace(/\\ce\{|\}/g, '').replace(/\s+/g, '');
  if (!/^[A-Z][A-Za-z0-9()]*$/.test(s)) return null;
  const st = [{}]; let i = 0;
  while (i < s.length) {
    const m = s.slice(i).match(/^([A-Z][a-z]?)(\d*)|^\(|^\)(\d*)/); if (!m) return null;
    if (m[1]) { const c = st[st.length - 1]; c[m[1]] = (c[m[1]] || 0) + (Number(m[2]) || 1); }
    else if (m[0][0] === '(') st.push({});
    else { if (st.length < 2) return null; const g = st.pop(), k = Number(m[3]) || 1, c = st[st.length - 1]; for (const e in g) c[e] = (c[e] || 0) + g[e] * k; }
    i += m[0].length;
  }
  return st.length === 1 ? st[0] : null;
}
function sameFormula(a, b) { const ka = Object.keys(a), kb = Object.keys(b); return ka.length === kb.length && ka.every(k => a[k] === b[k]); }
// "C₆H₁₂O₆" for the hint line, as typed
function formulaText(s) { return String(s).replace(/\\ce\{|\}|\s+/g, '').replace(/\d/g, d => '₀₁₂₃₄₅₆₇₈₉'[+d]); }
// Structure tab of the chemistry window: pick a substance from the list (Tim, 14.12.2026: drawing and SMILES input removed,
// "das Zeichnen und die SMILES-Variante können doch wieder weg"). A structure that is not in the list stays as it is
// until another substance is chosen; experts can still write \smiles{…} into the text.
// Typed a sum formula on the first tab (e.g. C6H12O6)? Then the list shows the substances with it first (Tim, 15.12.2026), with
// "Alle zeigen" to get the whole list back.
function fxMolPane(code, onPick) {
  const search = h('input', { class: 'inp', type: 'search', placeholder: t('molSearch'), oninput: () => draw() });
  let want = null, label = '', all = false;
  const filt = h('div', { class: 'mol-filter hidden' });
  const list = h('div', { class: 'mol-list' });
  const norm = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss');
  const known = !code || MOL_LIST.some(([, items]) => items.some(([, s]) => s === code));
  function draw() {
    const q = norm(search.value.trim());
    const fits = want && !all && !q ? MOL_LIST.flatMap(([, items]) => items).filter(([, s]) => { const f = smilesFormula(s); return f && sameFormula(f, want); }) : null;
    filt.classList.toggle('hidden', !want || !!q);
    if (want) filt.replaceChildren(h('span', null, fits ? (fits.length ? t('molFits', { f: formulaText(label) }) : t('molFitsNone', { f: formulaText(label) })) : t('molAllFor', { f: formulaText(label) })),
      fits && !fits.length ? null : h('button', { type: 'button', class: 'mol-filter-btn', onclick: () => { all = !all; draw(); } }, all ? t('molOnlyFits') : t('molShowAll')));
    const pass = fits && fits.length ? new Set(fits.map(x => x[1])) : null;
    list.replaceChildren(...MOL_LIST.map(([grp, items]) => {
      const hit = items.filter(([n, s]) => (!pass || pass.has(s)) && (!q || norm(n).includes(q) || norm(grp).includes(q)));
      return hit.length ? h('div', { class: 'mol-grp' }, h('div', { class: 'mol-grp-name' }, grp), h('div', { class: 'mol-chips' }, hit.map(([n, s]) =>
        h('button', { type: 'button', class: 'mol-chip' + (s === code ? ' on' : ''), onclick: () => { code = s; draw(); onPick(s); } }, n)))) : null;
    }).filter(Boolean));
    if (!list.childNodes.length) list.append(h('p', { class: 'hint' }, t('molNone')));
  }
  draw();
  const box = h('div', { class: 'mol-pane' }, known ? null : h('small', { class: 'field-hint mol-note' }, t('molNotInList')), search, filt, list);
  return Object.assign(box, { setFormula(s) { const f = sumFormula(s); if (!f || !want || !sameFormula(f, want)) all = false; want = f && Object.keys(f).length > 1 ? f : null; label = s; draw(); } });
}
