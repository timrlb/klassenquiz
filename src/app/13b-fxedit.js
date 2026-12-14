// ------------------------------------------------------------ editor: insert and correct formulas, structures, code, characters
// Concept (Tim, Dec 2026): teachers without LaTeX knowledge insert a formula, a unit, a chemical equation, a structural formula,
// program code or special characters through "＋ Einfügen" next to the text field, and fix a single one by tapping it in the
// preview. The quiz keeps storing plain text in the notation of 01b-formula.js, so nothing changes for saved quizzes, export or
// the AI import. Every editor shows a live preview the way the card shows it on the projector.
const FX_KINDS = ['formula', 'unit', 'chem', 'mol', 'code', 'chars'];
const FX_TILE = { formula: 'x²', unit: 'm/s', chem: 'H₂O', mol: '', code: '</>', chars: 'Ωé' };
const tk = (prefix, k) => t(prefix + k); // keys chosen in code, listed in tools/check_i18n.js
const FX_RECENT = 'klassenquiz-fx-recent'; // the two kinds used last on this device (quick buttons), not quiz data
const FX_HEX = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l7.8 4.5v9L12 21l-7.8-4.5v-9z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M7.4 9.2v5.6M12 18.4l4.6-2.7M16.6 8.3L12 5.6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
function fxTileGlyph(kind) { const g = h('span', { class: 'fxe-glyph' + (kind === 'code' ? ' mono' : '') }); if (kind === 'mol') g.innerHTML = FX_HEX; else g.textContent = FX_TILE[kind]; return g; }
function fxRecent() { try { return (JSON.parse(localStorage.getItem(FX_RECENT)) || []).filter(k => FX_KINDS.includes(k)).slice(0, 2); } catch (e) { return []; } }
function fxRemember(kind) { try { localStorage.setItem(FX_RECENT, JSON.stringify([kind, ...fxRecent().filter(k => k !== kind)].slice(0, 2))); } catch (e) {} }

// ---- the text field: remember the cursor, insert at it, replace one part
function fxTrack(field) {
  const keep = () => { try { field._fxSel = [field.selectionStart, field.selectionEnd]; } catch (e) {} };
  ['select', 'keyup', 'click', 'input', 'blur', 'focus'].forEach(ev => field.addEventListener(ev, keep));
  return field;
}
function fxSetValue(field, v, caret) {
  field.value = v;
  try { field.setSelectionRange(caret, caret); } catch (e) {}
  field._fxSel = [caret, caret];
  field.dispatchEvent(new Event('input', { bubbles: true }));
}
function fxInsert(field, src, block) {
  const v = field.value, sel = field._fxSel || [v.length, v.length];
  const a = Math.max(0, Math.min(sel[0], v.length)), b = Math.max(a, Math.min(sel[1], v.length));
  let ins = src;
  if (block && field.tagName === 'TEXTAREA') {
    if (a > 0 && v[a - 1] !== '\n') ins = '\n' + ins;
    if (b < v.length && v[b] !== '\n') ins += '\n';
  } else if (/```$/.test(v.slice(0, a)) && field.tagName === 'TEXTAREA') ins = '\n' + ins; // after a code block: a new line
  else if (block !== null) { // characters go in as they are; everything else gets a space where a word touches it
    if (a > 0 && /[^\s(\[{„“"'‚]/.test(v[a - 1])) ins = ' ' + ins;
    if (b < v.length && /[\wÀ-ɏ]/.test(v[b])) ins += ' ';
  }
  fxSetValue(field, v.slice(0, a) + ins + v.slice(b), a + ins.length);
}
function fxReplace(field, part, src) {
  const v = field.value;
  let a = part.a, b = part.b;
  if (v.slice(a, b) !== part.src) { const i = v.indexOf(part.src); if (i < 0) return false; a = i; b = i + part.src.length; }
  let before = v.slice(0, a), after = v.slice(b);
  if (!src) { if (/ $/.test(before) && /^[ .,;:!?)]/.test(after)) before = before.slice(0, -1); }
  fxSetValue(field, before + src + after, before.length + src.length);
  return true;
}

// ---- which editor belongs to a part of the text (fxParse)
function fxBraceEnd(s, from) { for (let d = 0, j = from; j < s.length; j++) { if (s[j] === '\\') { j++; continue; } if (s[j] === '{') d++; else if (s[j] === '}' && --d === 0) return j + 1; } return -1; }
function fxKindOf(p) {
  if (p.k === 'mol') return 'mol';
  if (p.k === 'code') return 'code';
  const m = p.tex.match(/^\\(ce|pu)\s*\{/);
  if (m && fxBraceEnd(p.tex, m[0].length - 1) === p.tex.length) return m[1] === 'ce' ? 'chem' : 'unit';
  return 'formula';
}
function fxInner(tex) { const i = tex.indexOf('{'); return tex.slice(i + 1, -1); }

// ---- the preview under the fields: every formula, structure and code part can be tapped to correct it
function fxTappable(text, field, lang) {
  const out = fx(text, lang);
  if (typeof out === 'string') return out;
  const parts = fxParse(text).filter(p => p.k !== 't');
  [...out.childNodes].filter(n => n.nodeType === 1).forEach((el, i) => {
    const p = parts[i]; if (!p) return;
    const bad = el.classList.contains('fx-err');
    el.classList.add('fx-tap'); el.setAttribute('role', 'button'); el.tabIndex = 0;
    el.setAttribute('aria-label', bad ? t('fxRepair') : t('fxEditThis'));
    el.append(h('span', { class: 'fx-pen', 'aria-hidden': 'true' }, icon(bad ? 'alert' : 'edit')));
    const go = e => { e.preventDefault(); e.stopPropagation(); fxEditPart(field, p); };
    el.addEventListener('click', go);
    el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') go(e); });
  });
  return out;
}
function fxEditPart(field, p) {
  const kind = fxKindOf(p);
  fxDialog(kind, { part: p, single: field.tagName !== 'TEXTAREA' }).then(src => { if (src != null) fxReplace(field, p, src); });
}

// ---- "＋ Einfügen": quick buttons for the kinds used last, then the tile picker
function fxBar(getField) {
  const bar = h('span', { class: 'fx-bar' });
  const open = kind => { const f = getField(); if (!f) return; fxDialog(kind, { single: f.tagName !== 'TEXTAREA' }).then(src => { if (src) fxInsert(f, src, kind === 'chars' ? null : fxIsBlock(src)); }); };
  const draw = () => {
    bar.replaceChildren(...fxRecent().map(k => h('button', { type: 'button', class: 'fx-quick', title: tk('fxKind_', k), 'aria-label': tk('fxKind_', k), onclick: () => open(k) }, fxTileGlyph(k))),
      h('button', { type: 'button', class: 'fx-add', onclick: () => fxPicker().then(k => { if (k) open(k); }) }, icon('plus'), t('fxInsert')));
  };
  draw(); bar._redraw = draw;
  return bar;
}
function fxIsBlock(src) { return /^```|^\\\[|^\$\$/.test(src); }
function fxPicker() {
  return modal({ cls: 'fxe-box fxe-pick', title: t('fxPickTitle'), dismiss: null,
    body: h('div', { class: 'fxe-tiles' }, FX_KINDS.map(k => h('button', { type: 'button', class: 'fxe-tile', onclick: () => { if (modalClose) modalClose(k); } },
      fxTileGlyph(k), h('b', null, tk('fxKind_', k)), h('small', null, tk('fxSubj_', k))))),
    actions: [{ label: t('cancel'), value: null }] });
}
// One frame for every kind: live preview at the top (like the card), the editor, "Abbrechen" and "Einfügen"/"Übernehmen".
// Resolves with the new source text, '' to remove the part, or null when cancelled.
function fxDialog(kind, o) {
  const make = { formula: fxFormulaEditor, unit: fxUnitEditor, chem: fxChemEditor, mol: fxMolEditor, code: fxCodeEditor, chars: fxCharsEditor }[kind];
  const prev = h('div', { class: 'fxe-prev', 'aria-live': 'polite' }), note = h('div', { class: 'fxe-note' });
  let ed = null, result = null;
  const refresh = () => {
    const src = ed.getSrc();
    if (!src) { prev.replaceChildren(h('span', { class: 'fxe-empty' }, t('fxPrevEmpty'))); note.textContent = ''; return; }
    prev.replaceChildren(fx(src)); fitFx(prev);
    const errs = fxErrors(src); note.textContent = errs.length ? (errs[0].mol ? t('fxBadMol') : t('fxBadFormula', { err: errs[0].err })) : '';
  };
  const ctx = { changed: () => refresh(), single: !!o.single, part: o.part || null };
  ed = make(o.part, ctx);
  const actions = [{ label: t('cancel'), value: null }];
  if (o.part) actions.push({ label: t('fxRemove'), kind: 'bad', value: '__rm' });
  actions.push({ label: o.part ? t('fxApply') : t('fxInsert'), kind: 'primary', value: '__ok', onClick: () => {
    const src = ed.getSrc();
    if (!src || fxErrors(src).length && !ed.allowBad) { refresh(); note.classList.remove('shake'); void note.offsetWidth; note.classList.add('shake'); if (!src) note.textContent = t('fxNothing'); return false; }
    result = src; return true;
  } });
  const p = modal({ cls: 'fxe-box fxe-k-' + kind, title: tk('fxKind_', kind), focus: false, dismiss: null,
    body: [prev, note, ed.body], actions });
  fxRemember(kind);
  setTimeout(() => { refresh(); if (ed.shown) ed.shown(); }, 0);
  return p.then(v => {
    if (ed.closed) ed.closed();
    document.querySelectorAll('.fx-bar').forEach(b => b._redraw && b._redraw());
    return v === '__ok' ? result : v === '__rm' ? '' : null;
  });
}
// Small helpers for the editors
function fxKeys(list, onKey, cls) {
  return h('div', { class: 'fxe-keys' + (cls ? ' ' + cls : '') }, list.map(k => {
    const [label, val, title] = Array.isArray(k) ? k : [k, k];
    return h('button', { type: 'button', class: 'fxe-key', title: title || null, onclick: () => onKey(val) }, label);
  }));
}
function fxTypeAt(inp, text, back) { // types text at the cursor of an input (back: move the cursor back by n characters)
  const a = inp.selectionStart == null ? inp.value.length : inp.selectionStart, b = inp.selectionEnd == null ? a : inp.selectionEnd;
  inp.value = inp.value.slice(0, a) + text + inp.value.slice(b);
  const c = a + text.length - (back || 0);
  try { inp.focus({ preventScroll: true }); inp.setSelectionRange(c, c); } catch (e) {}
  inp.dispatchEvent(new Event('input', { bubbles: true }));
}
function fxSeg(items, value, onPick) {
  const seg = h('div', { class: 'seg seg-sm fxe-seg', role: 'group' });
  const draw = v => seg.replaceChildren(...items.map(([k, label]) => h('button', { type: 'button', class: 'segbtn' + (k === v ? ' active' : ''), 'aria-pressed': k === v ? 'true' : 'false', onclick: () => { draw(k); onPick(k); } }, label)));
  draw(value); seg.set = draw; return seg;
}
const fxCoarse = () => !!(window.matchMedia && matchMedia('(pointer: coarse)').matches);
function fxFocus(el) { if (!fxCoarse()) setTimeout(() => { try { el.focus({ preventScroll: true }); } catch (e) {} }, 80); }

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
function fxFormulaEditor(part, ctx) {
  const tex0 = part ? part.tex : '';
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
    mf.addEventListener('focus', () => { try { window.mathVirtualKeyboard.show(); } catch (e) {} });
    box.append(mf);
  } catch (e) { details.open = true; }
  srcInp.addEventListener('input', () => { if (mf) { fromSrc = true; mf.value = srcInp.value; fromSrc = false; } ctx.changed(); });
  // A formula that KaTeX cannot read opens with its source (MathLive would guess at it).
  if (part && fxErrors(part.src).length) details.open = true;
  const pad = () => { const kb = window.mathVirtualKeyboard, m = $('modal'); if (!kb || !m) return; const r = kb.boundingRect; m.style.paddingBottom = (kb.visible && r && r.height ? r.height + 12 : 16) + 'px'; m.classList.toggle('kb-up', !!(kb.visible && r && r.height)); };
  const onGeo = () => pad();
  return {
    body: h('div', null, box, h('small', { class: 'field-hint fxe-hint' }, t('fxFormulaHint')), details),
    allowBad: false,
    getSrc() { const tex = (details.open || !mf ? srcInp.value : fxMathOut(mf)).trim(); return tex ? (display ? '\\[' + tex + '\\]' : '\\(' + tex + '\\)') : ''; },
    shown() {
      if (!mf) return;
      try { window.mathVirtualKeyboard.addEventListener('geometrychange', onGeo); } catch (e) {}
      setTimeout(() => { try { mf.focus(); window.mathVirtualKeyboard.show(); } catch (e) {} setTimeout(pad, 350); }, 60);
    },
    closed() {
      try { window.mathVirtualKeyboard.removeEventListener('geometrychange', onGeo); window.mathVirtualKeyboard.hide(); } catch (e) {}
      const m = $('modal'); m.style.paddingBottom = ''; m.classList.remove('kb-up');
    }
  };
}

// ---- Einheit: number and unit from buttons (mhchem \pu)
const FX_PREFIX = ['G', 'M', 'k', 'h', 'd', 'c', 'm', 'µ', 'n'];
const FX_UNITS = ['m', 's', 'g', 'kg', 'N', 'J', 'W', 'Wh', 'V', 'A', 'Ω', 'Pa', 'bar', 'Hz', 'mol', 'K', '°C', 'L', 'h', 'min', 'eV', 'C', 'T', '%'];
function fxUnitToPu(u) { return u.replace(/°C/g, '\\degree C').replace(/°/g, '\\degree ').replace(/Ω/g, '\\Omega ').replace(/[µμ]/g, '\\mu ').replace(/·/g, '*').replace(/⁻¹/g, '^-1').replace(/⁻²/g, '^-2').replace(/²/g, '^2').replace(/³/g, '^3').replace(/\s+/g, ' ').trim(); }
function fxPuToUnit(u) { return u.replace(/\\degree\s*/g, '°').replace(/\\Omega\s*/g, 'Ω').replace(/\\mu\s*/g, 'µ').replace(/\*/g, '·').replace(/\^\{?-1\}?/g, '⁻¹').replace(/\^\{?-2\}?/g, '⁻²').replace(/\^\{?2\}?/g, '²').replace(/\^\{?3\}?/g, '³'); }
function fxUnitEditor(part, ctx) {
  let num = '', unit = '';
  if (part) { const m = fxInner(part.tex).trim().match(/^([-+−]?[\d.,]+(?:\s*[eE][-+]?\d+)?)?\s*(.*)$/); num = (m && m[1]) || ''; unit = fxPuToUnit((m && m[2]) || ''); }
  const n = h('input', { class: 'inp fxe-num', inputmode: 'decimal', value: num, placeholder: t('fxNumPh'), oninput: () => ctx.changed() });
  const u = h('input', { class: 'inp fxe-unit', value: unit, placeholder: t('fxUnitPh'), autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', oninput: () => ctx.changed() });
  u.addEventListener('focus', () => { u._lastFocus = true; });
  const put = s => fxTypeAt(u, s);
  return {
    body: h('div', null,
      h('div', { class: 'fxe-row2' }, h('label', { class: 'field' }, h('span', null, t('fxNum')), n), h('label', { class: 'field fxe-grow' }, h('span', null, t('fxUnit')), u)),
      h('div', { class: 'sublabel' }, h('div', { class: 'msec-title' }, t('fxPrefixes'))), fxKeys(FX_PREFIX.map(p => [p, p]), put, 'small'),
      h('div', { class: 'sublabel' }, h('div', { class: 'msec-title' }, t('fxUnits'))), fxKeys(FX_UNITS.map(x => [x, x]), put),
      h('div', { class: 'sublabel' }, h('div', { class: 'msec-title' }, t('fxOps'))), fxKeys([['·', '·', t('fxTimes')], ['/', '/', t('fxPer')], ['²', '²'], ['³', '³'], ['⁻¹', '⁻¹'], ['( )', '()']], v => v === '()' ? fxTypeAt(u, '()', 1) : put(v), 'small')),
    getSrc() { const a = n.value.trim().replace(/−/g, '-'), b = fxUnitToPu(u.value); return a || b ? '\\pu{' + [a, b].filter(Boolean).join(' ') + '}' : ''; },
    shown() { fxFocus(part ? u : n); }
  };
}

// ---- Chemie: type the equation as you would write it, the preview sets indices, charges and arrows (mhchem \ce)
function fxChemEditor(part, ctx) {
  const inp = h('input', { class: 'inp fxe-chem', value: part ? fxInner(part.tex) : '', placeholder: '2H2 + O2 -> 2H2O', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', oninput: () => ctx.changed() });
  const put = v => { const [s, back] = Array.isArray(v) ? v : [v, 0]; fxTypeAt(inp, s, back); };
  return {
    body: h('div', null, h('label', { class: 'field' }, h('span', null, t('fxChemLabel')), inp, h('small', { class: 'field-hint' }, t('fxChemHint'))),
      h('div', { class: 'sublabel' }, h('div', { class: 'msec-title' }, t('fxArrows'))),
      fxKeys([['→', ' -> ', t('fxReacts')], ['⇌', ' <=> ', t('fxEquil')], ['→ mit Δ', ' ->[\\Delta] ', t('fxHeat')], ['+', ' + '], ['↑', ' ^', t('fxGas')], ['↓', ' v', t('fxPrecip')]], put),
      h('div', { class: 'sublabel' }, h('div', { class: 'msec-title' }, t('fxCharges'))),
      fxKeys([['⁺', '^+'], ['⁻', '^-'], ['²⁺', '^2+'], ['²⁻', '^2-'], ['³⁺', '^3+'], ['³⁻', '^3-'], ['e⁻', 'e^-', t('fxElectron')], ['δ⁺', '^{\\delta+}'], ['δ⁻', '^{\\delta-}']], put, 'small'),
      h('div', { class: 'sublabel' }, h('div', { class: 'msec-title' }, t('fxStates'))),
      fxKeys([['(s)', '(s)'], ['(l)', '(l)'], ['(g)', '(g)'], ['(aq)', '(aq)'], ['·', '*', t('fxAdduct')], ['[ ]', ['[]', 1]]], put, 'small')),
    getSrc() { const v = inp.value.trim(); return v ? '\\ce{' + v + '}' : ''; },
    shown() { fxFocus(inp); }
  };
}

// ---- Code
const FX_CODE_LANGS = [['', 'Automatisch'], ['python', 'Python'], ['java', 'Java'], ['javascript', 'JavaScript'], ['html', 'HTML'], ['css', 'CSS'], ['sql', 'SQL'], ['c', 'C'], ['cpp', 'C++'], ['csharp', 'C#'], ['php', 'PHP']];
function fxCodeEditor(part, ctx) {
  let lang = part ? part.lang || '' : '', block = part ? !!part.block : !ctx.single;
  if (ctx.single) block = false;
  const ta = h('textarea', { class: 'inp fxe-code', rows: 6, spellcheck: 'false', autocapitalize: 'off', autocorrect: 'off', placeholder: 'print("Hallo")', oninput: () => ctx.changed() });
  ta.value = part ? part.code : '';
  ta.addEventListener('keydown', e => { if (e.key === 'Tab' && !e.shiftKey) { e.preventDefault(); fxTypeAt(ta, '    '); } });
  const langSel = h('select', { class: 'inp fxe-lang', onchange: () => { lang = langSel.value; ctx.changed(); } }, FX_CODE_LANGS.map(([k, l]) => h('option', { value: k, selected: k === lang ? 'selected' : null }, l)));
  langSel.value = CODE_LANGS[lang] || !lang ? lang : '';
  const how = fxSeg([['inline', t('fxCodeInline')], ['block', t('fxCodeBlock')]], block ? 'block' : 'inline', k => { block = k === 'block'; ta.rows = block ? 6 : 2; ctx.changed(); });
  return {
    body: h('div', null,
      h('div', { class: 'fxe-row2' }, h('label', { class: 'field' }, h('span', null, t('fxCodeLang')), langSel), ctx.single ? null : h('div', { class: 'field fxe-grow' }, h('span', null, t('fxCodeHow')), how)),
      h('label', { class: 'field' }, h('span', null, t('fxCodeLabel')), ta, h('small', { class: 'field-hint' }, t('fxCodeHint')))),
    getSrc() {
      const code = ta.value.replace(/\s+$/, '').replace(/^\n+/, '');
      if (!code.trim()) return '';
      if (block || code.indexOf('\n') >= 0 && !ctx.single) return '```' + (lang || '') + '\n' + code.replace(/```/g, "'''") + '\n```';
      const one = code.replace(/\s*\n\s*/g, ' ');
      return one.indexOf('`') >= 0 ? '`` ' + one + ' ``' : '`' + one + '`';
    },
    shown() { fxFocus(ta); }
  };
}

// ---- Zeichen: special characters for languages, phonetics, maths and sciences (inserted as the characters themselves)
const FX_CHARS = [
  ['common', '± · × ÷ ≈ ≠ ≤ ≥ ° € ∞ → ← ↔ ⇒ ⇔ ½ ¼ ¾ ‰ § … „ “ ‚ ‘ « » – —'],
  ['math', '² ³ ⁴ ⁿ ¹ ⁰ ₀ ₁ ₂ ₃ ₄ ₙ √ ∑ ∫ ∆ ∂ ∞ π ∈ ∉ ⊂ ∪ ∩ ∅ ∧ ∨ ¬ ∀ ∃ ∠ ⊥ ∥ ′ ″'],
  ['greek', 'α β γ δ ε ζ η θ ι κ λ μ ν ξ ο π ρ σ τ υ φ χ ψ ω Α Β Γ Δ Ε Ζ Η Θ Ι Κ Λ Μ Ν Ξ Ο Π Ρ Σ Τ Υ Φ Χ Ψ Ω'],
  ['fr', 'é è ê ë à â æ ç î ï ô œ ù û ü ÿ É È Ê À Â Ç Î Ô Œ Ù Û « » ’'],
  ['es', 'á é í ó ú ñ ü ¿ ¡ Á É Í Ó Ú Ñ Ü º ª'],
  ['la', 'ā ē ī ō ū ȳ ă ĕ ĭ ŏ ŭ Ā Ē Ī Ō Ū æ œ'],
  ['ipa', 'ə ɪ ʊ ʌ æ ɑ ɒ ɔ ɜ ɛ e i u ː θ ð ʃ ʒ ŋ ɡ ɹ ʔ ç x ʁ ɐ ø œ y ˈ ˌ / [ ]'],
  ['de', 'ä ö ü ß Ä Ö Ü ẞ „ “ ‚ ‘ » «'],
  ['sci', '♂ ♀ ⚥ ☿ ♃ ♄ ⇌ ⇄ ↑ ↓ ° ′ ″ Ω µ Å ℃ ⌀ ∼ ♯ ♭ ♮ 𝄞 ♩ ♪ ♫']
];
function fxCharsEditor(part, ctx) {
  const inp = h('input', { class: 'inp fxe-chars', placeholder: t('fxCharsPh'), autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', oninput: () => ctx.changed() });
  const grid = h('div');
  const tabs = fxSeg(FX_CHARS.map(([k]) => [k, tk('fxChars_', k)]), 'common', k => draw(k));
  function draw(k) {
    const set = FX_CHARS.find(x => x[0] === k)[1].split(' ');
    grid.replaceChildren(fxKeys(set.map(c => [c, c]), c => fxTypeAt(inp, c), 'chars'));
  }
  draw('common');
  return {
    body: h('div', null, h('div', { class: 'fxe-tabs' }, tabs), grid,
      h('label', { class: 'field fxe-collect' }, h('span', null, t('fxCharsLabel')), h('div', { class: 'fxe-row2' }, inp,
        h('button', { type: 'button', class: 'sbtn', 'aria-label': t('delete'), title: t('delete'), onclick: () => { const v = [...inp.value]; v.pop(); inp.value = v.join(''); inp.dispatchEvent(new Event('input')); } }, icon('backspace'))))),
    getSrc() { return inp.value; },
    allowBad: true
  };
}
