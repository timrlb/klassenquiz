// ------------------------------------------------------------ editor windows for formulas and chemistry (split from 13b-fxedit.js, Etappe 9)
// ---- Formel: MathLive (visual editing with an on-screen keyboard), source below for the experienced
const FX_KB_CTRL = ['[left]', '[right]', '[backspace]'];
const fxk = (latex, label, extra) => Object.assign({ latex, label: label || undefined }, extra || {});
const FX_LAYOUTS = [
  { label: '123', tooltip: 'Zahlen & Brüche', rows: [
    ['[7]', '[8]', '[9]', fxk('\\div', '÷'), '[separator-5]', '\\frac{#@}{#?}', fxk('#@^{2}'), fxk('#@^{#?}'), fxk('\\sqrt{#0}'), fxk('\\sqrt[#?]{#0}')],
    ['[4]', '[5]', '[6]', fxk('\\cdot', '·'), '[separator-5]', 'x', 'y', 'a', '\\pi', fxk('\\left|#0\\right|', '|x|')],
    ['[1]', '[2]', '[3]', '[-]', '[separator-5]', '[=]', '<', '>', '\\le', '\\ge'],
    ['[0]', { key: ',', label: ',' }, '\\%', '[+]', '[separator-5]', '[(]', '[)]', '\\pm', '\\ne', '\\approx'],
    [fxk('\\times', '×'), '#@_{#?}', '\\infty', '[separator-5]', ...FX_KB_CTRL]
  ] },
  { label: 'f(x)', tooltip: 'Funktionen', rows: [
    [fxk('\\sin(#0)', 'sin'), fxk('\\cos(#0)', 'cos'), fxk('\\tan(#0)', 'tan'), fxk('\\log_{#?}(#0)', 'log<sub>a</sub>'), fxk('\\lg(#0)', 'lg'), fxk('\\ln(#0)', 'ln'), fxk('e^{#0}', 'e<sup>x</sup>')],
    [fxk('f(x)'), fxk("f'(x)"), fxk('g(x)'), fxk('\\mapsto', '↦'), fxk('\\to', '→'), fxk('\\lim_{#?\\to#?}#0', 'lim'), '\\infty'],
    [fxk('\\int_{#?}^{#?}#0\\,dx', '∫'), fxk('\\sum_{#?}^{#?}#0', 'Σ'), fxk('\\Delta'), fxk('\\overline{#@}', 'x̄'), fxk('\\binom{#?}{#?}', '(n k)'), fxk('#@!', 'n!'), '\\degree'],
    ['\\frac{#@}{#?}', fxk('#@^{#?}'), fxk('\\sqrt{#0}'), '[(]', '[)]', '[separator-5]', ...FX_KB_CTRL]
  ] },
  { label: 'αβγ', tooltip: 'Griechisch', rows: [
    ['\\alpha', '\\beta', '\\gamma', '\\delta', '\\varepsilon', '\\zeta', '\\eta', '\\vartheta', '\\lambda', '\\mu'],
    ['\\nu', '\\xi', '\\pi', '\\rho', '\\sigma', '\\tau', '\\varphi', '\\chi', '\\psi', '\\omega'],
    ['\\Gamma', '\\Delta', '\\Theta', '\\Lambda', '\\Xi', '\\Pi', '\\Sigma', '\\Phi', '\\Psi', '\\Omega'],
    ['\\kappa', '\\iota', '[separator-5]', ...FX_KB_CTRL]
  ] },
  { label: 'Physik', tooltip: 'Physik', rows: [
    [fxk('\\vec{#@}', 'F⃗'), '#@_{#?}', fxk('#@^{#?}'), '\\frac{#@}{#?}', fxk('\\Delta'), fxk('\\cdot', '·'), fxk('\\times', '×'), fxk('\\sqrt{#0}')],
    [fxk('\\,\\mathrm{#?}', 'Einheit'), fxk('\\degree', '°'), '\\Omega', '\\mu', '\\lambda', '\\rho', '\\varphi', '\\omega'],
    [fxk('\\approx', '≈'), fxk('\\sim', '~'), fxk('\\propto', '∼'), fxk('\\dot{#@}', 'ẋ'), fxk('\\hbar', 'ℏ'), fxk('10^{#?}', '10<sup>n</sup>'), '[(]', '[)]'],
    ['[separator-5]', ...FX_KB_CTRL]
  ] },
  { label: 'Mengen', tooltip: 'Mengen & Logik', rows: [
    ['\\in', '\\notin', '\\subset', '\\subseteq', '\\cup', '\\cap', '\\setminus', '\\emptyset'],
    [fxk('\\mathbb{N}', 'ℕ'), fxk('\\mathbb{Z}', 'ℤ'), fxk('\\mathbb{Q}', 'ℚ'), fxk('\\mathbb{R}', 'ℝ'), fxk('\\{#0\\}', '{ }'), fxk('[#0]', '[ ]'), fxk('\\mid', '|'), fxk(';')],
    ['\\land', '\\lor', '\\neg', '\\Rightarrow', '\\Leftrightarrow', '\\forall', '\\exists', '\\parallel'],
    [fxk('\\perp'), fxk('\\angle'), fxk('\\triangle'), fxk('\\overline{#@}', 'AB̄'), '[separator-5]', ...FX_KB_CTRL]
  ] },
  'alphabetic'
];
let fxMathReady = false;
function fxMathLive() {
  const ML = lib('mathlive', 'MathLive'), MFE = self.MathfieldElement;
  if (!fxMathReady && MFE) {
    fxMathReady = true;
    MFE.fontsDirectory = null; // the KaTeX fonts are already embedded (katex.css)
    MFE.soundsDirectory = null; MFE.keypressSound = null; MFE.plonkSound = null;
    try { MFE.locale = 'de'; } catch (e) {}
    const kb = window.mathVirtualKeyboard;
    if (kb) { kb.layouts = FX_LAYOUTS; kb.editToolbar = 'none'; }
  }
  return ML;
}
// MathLive writes short forms like \frac12 or \sqrt2; braces make the text easier to read and to edit by hand.
const FX_ARGS = { frac: 2, dfrac: 2, tfrac: 2, binom: 2, sqrt: 1, vec: 1, overline: 1, dot: 1, hat: 1, bar: 1, mathbb: 1, mathrm: 1, text: 1 };
function fxBraces(s) {
  let out = '', i = 0;
  while (i < s.length) {
    const m = /^\\([a-zA-Z]+)/.exec(s.slice(i));
    if (!m) { out += s[i++]; continue; }
    out += m[0]; i += m[0].length;
    const n = FX_ARGS[m[1]]; if (!n) continue;
    if (m[1] === 'sqrt' && s[i] === '[') { const j = s.indexOf(']', i); if (j > 0) { out += s.slice(i, j + 1); i = j + 1; } }
    for (let k = 0; k < n; k++) {
      while (s[i] === ' ') i++;
      if (s[i] === '{') { const j = fxBraceEnd(s, i); if (j < 0) break; out += fxBraces(s.slice(i, j)); i = j; continue; }
      const tok = /^(\\[a-zA-Z]+|\\.|[^\s{}])/.exec(s.slice(i)); if (!tok) break;
      out += '{' + tok[0] + '}'; i += tok[0].length;
    }
  }
  return out;
}
// MathLive writes a few commands of its own; the quiz text needs LaTeX that KaTeX shows.
function fxMathOut(mf) {
  let s = '';
  try { s = mf.getValue('latex-expanded'); } catch (e) { s = mf.value; }
  return fxBraces(s.replace(/\\placeholder(\[[^\]]*\])?\{([^{}]*)\}/g, '{$2}').replace(/\\differentialD\b/g, '\\mathrm{d}').replace(/\\exponentialE\b/g, '\\mathrm{e}').replace(/\\imaginaryI\b/g, '\\mathrm{i}')
    .replace(/\\mathrm\{\}/g, '').replace(/\{\}(?=[\^_])/g, '{\\,}').trim());
}
const FX_HWKB = 'klassenquiz-hw-keyboard'; // only a display preference, never quiz data
function fxFormulaEditor(part, ctx) {
  const seed = !part && ctx.seed ? ctx.seed.replace(/^\\\(|\\\)$/g, '').replace(/^\$+|\$+$/g, '') : '';
  const tex0 = part ? part.tex : seed && seed.indexOf('\\') < 0 ? fxPlainToTex(seed) : seed;
  const display = !!(part && part.display);
  const srcInp = h('textarea', { class: 'inp fxe-src', rows: 2, spellcheck: 'false', autocapitalize: 'off', autocorrect: 'off', placeholder: '\\frac{1}{2}' });
  srcInp.value = tex0;
  let mf = null, fromSrc = false;
  const box = h('div', { class: 'fxe-mf' });
  const details = h('details', { class: 'fxe-details' }, h('summary', null, t('fxSource')), srcInp, h('small', { class: 'field-hint' }, t('fxSourceHint')));
  try {
    fxMathLive();
    mf = new self.MathfieldElement();
    mf.mathVirtualKeyboardPolicy = 'manual';
    mf.smartFence = true; mf.smartSuperscript = true;
    try { mf.menuItems = []; } catch (e) {}
    mf.value = tex0;
    try { mf.placeholder = '\\text{' + t('fxFormulaPh') + '}'; } catch (e) {}
    mf.addEventListener('input', () => { if (!fromSrc) srcInp.value = fxMathOut(mf); ctx.changed(); });
    mf.addEventListener('focus', () => { try { if (localStorage.getItem(FX_HWKB) !== '1') window.mathVirtualKeyboard.show(); } catch (e) {} });
    // pasted "1/3 + 3/8" becomes real fractions (MathLive would set 1/3 side by side); LaTeX goes in as it is
    mf.addEventListener('paste', e => {
      const txt = ((e.clipboardData && e.clipboardData.getData('text/plain')) || '').trim(); if (!txt) return;
      const plain = txt.indexOf('\\') < 0 && txt.split(/\s+/).every(w => FX_PM_TOKEN.test(w));
      e.preventDefault(); e.stopPropagation();
      try { mf.insert(plain ? fxPlainToTex(txt) : txt.replace(/^\\\(|\\\)$/g, '').replace(/^\$+|\$+$/g, ''), { format: 'latex', mode: 'math' }); } catch (err) {}
    }, true);
    box.append(mf);
  } catch (e) { details.open = true; }
  srcInp.addEventListener('input', () => { if (mf) { fromSrc = true; mf.value = srcInp.value; fromSrc = false; } ctx.changed(); });
  // A formula that KaTeX cannot read opens with its source (MathLive would guess at it).
  if (part && fxErrors(part.src).length) details.open = true;
  // room for the on-screen keys under the panel: the page around it gets padding, the panel scrolls into view
  const scroller = () => ctx.panel && (ctx.panel.closest('#drawerBody') || ctx.panel.closest('.modal') || document.scrollingElement);
  const pad = () => {
    const kb = window.mathVirtualKeyboard, sc = scroller(); if (!kb || !sc) return;
    const r = kb.boundingRect, hgt = kb.visible && r && r.height ? r.height : 0;
    sc.style.paddingBottom = hgt ? hgt + 16 + 'px' : '';
    if (ctx.panel && getComputedStyle(ctx.panel).position === 'fixed') { ctx.panel.style.bottom = hgt ? hgt + 'px' : ''; return; } // the sheet sits on the keys
    if (hgt && ctx.panel) { const pr = ctx.panel.getBoundingClientRect(), top = innerHeight - hgt; if (pr.bottom > top - 8) sc.scrollTop += pr.bottom - top + 16; }
  };
  // With a real keyboard (Tim: "am iPad habe ich meist eine Tastatur verbunden") the on-screen keys are in the way: the first
  // typed key hides them, and they stay hidden next time. The keyboard symbol in the field brings them back.
  if (mf) mf.addEventListener('keydown', e => {
    if (!e.isTrusted || e.ctrlKey || e.metaKey || !e.key || e.key.length !== 1) return;
    try { if (window.mathVirtualKeyboard.visible) window.mathVirtualKeyboard.hide(); localStorage.setItem(FX_HWKB, '1'); } catch (err) {}
  });
  const onGeo = () => pad();
  return {
    body: h('div', null, box, h('small', { class: 'field-hint fxe-hint' }, t('fxFormulaHint')), details),
    allowBad: false,
    getSrc() { const tex = (details.open || !mf ? srcInp.value : fxMathOut(mf)).trim(); return tex ? (display ? '\\[' + tex + '\\]' : '\\(' + tex + '\\)') : ''; },
    shown() {
      if (!mf) return;
      try { window.mathVirtualKeyboard.addEventListener('geometrychange', onGeo); } catch (e) {}
      let hw = false; try { hw = localStorage.getItem(FX_HWKB) === '1'; } catch (e) {}
      setTimeout(() => { try { mf.focus(); if (!hw) window.mathVirtualKeyboard.show(); } catch (e) {} setTimeout(pad, 350); }, 60);
    },
    closed() {
      try { window.mathVirtualKeyboard.removeEventListener('geometrychange', onGeo); window.mathVirtualKeyboard.hide(); } catch (e) {}
      const sc = scroller(); if (sc) sc.style.paddingBottom = '';
    }
  };
}

// ---- Chemie: two tabs. "Formel & Reaktion": type the equation as you would write it, the preview sets indices, charges and
// arrows (mhchem \ce; an older \pu part keeps its command). "Strukturformel": a substance from the list (13c-moledit.js).
function fxChemEditor(part, ctx) {
  const isMol = !!part && part.k === 'mol', cmd = part && !isMol && /^\\pu/.test(part.tex) ? 'pu' : 'ce';
  let tab = isMol ? 'mol' : 'eq', mol = isMol ? part.code : '';
  const inp = h('input', { class: 'inp fxe-input fxe-chem', 'aria-label': t('fxChemLabel'), value: part && !isMol ? fxInner(part.tex) : ctx.seed || '', placeholder: '2H2 + O2 -> 2H2O', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', oninput: () => ctx.changed() });
  const put = v => { const [s, back] = Array.isArray(v) ? v : [v, 0]; fxTypeAt(inp, s, back); };
  const pEq = h('div', null, inp, h('small', { class: 'field-hint fxe-hint' }, t('fxChemHint')),
    h('div', { class: 'sublabel' }, h('div', { class: 'msec-title' }, t('fxArrows'))),
    fxKeys([['→', ' -> ', t('fxReacts')], ['⇌', ' <=> ', t('fxEquil')], ['→ mit Δ', ' ->[\\Delta] ', t('fxHeat')], ['+', ' + '], ['↑', ' ^', t('fxGas')], ['↓', ' v', t('fxPrecip')]], put),
    h('div', { class: 'sublabel' }, h('div', { class: 'msec-title' }, t('fxCharges'))),
    fxKeys([['⁺', '^+'], ['⁻', '^-'], ['²⁺', '^2+'], ['²⁻', '^2-'], ['³⁺', '^3+'], ['³⁻', '^3-'], ['e⁻', 'e^-', t('fxElectron')], ['δ⁺', '^{\\delta+}'], ['δ⁻', '^{\\delta-}']], put, 'small'),
    h('div', { class: 'sublabel' }, h('div', { class: 'msec-title' }, t('fxStates'))),
    fxKeys([['(s)', '(s)'], ['(l)', '(l)'], ['(g)', '(g)'], ['(aq)', '(aq)'], ['·', '*', t('fxAdduct')], ['[ ]', ['[]', 1]]], put, 'small'));
  const pMol = fxMolPane(mol, s => { mol = s; ctx.changed(); });
  const seg = fxSeg([['eq', t('fxChemEq')], ['mol', t('fxChemMol')]], tab, k => { tab = k; if (k === 'mol') pMol.setFormula(inp.value); show(); ctx.changed(); if (k === 'eq') fxFocus(inp); });
  function show() { pEq.classList.toggle('hidden', tab !== 'eq'); pMol.classList.toggle('hidden', tab !== 'mol'); }
  show();
  return {
    body: h('div', null, h('div', { class: 'fxe-seg' }, seg), pEq, pMol),
    getSrc() { if (tab === 'mol') return mol ? '\\smiles{' + mol + '}' : ''; const v = inp.value.trim(); return v ? '\\' + cmd + '{' + v + '}' : ''; },
    shown() { if (tab === 'eq') fxFocus(inp); }
  };
}
