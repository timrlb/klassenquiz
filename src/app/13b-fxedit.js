// ------------------------------------------------------------ editor: insert and correct formulas, structures, code, notes, pictures
// Concept (Tim, Dec 2026): teachers without LaTeX knowledge insert a formula, a chemical equation or structural formula, program
// code or a short melody through the quiet tool bar on the text field; everything appears finished in the field (fxRich, variant C)
// and is tapped there to correct exactly that part. The quiz keeps storing plain text in the notation of 01b-formula.js, so nothing
// changes for saved quizzes, export or the AI import. Every window shows a live preview the way the card shows it on the projector.
// Tim, 14.12.2026 after his tests: no subject names, no unit tool, structures as a tab of "Chemie" (list only), code language and
// inline/block chosen automatically, no special-character tool, pictures go into the field, a small undo arrow, pasted code or
// formulas are offered for conversion.
const FX_KINDS = ['formula', 'chem', 'code', 'music'];
const FX_ICON = { formula: 'sqrt', chem: 'flask', code: 'code', music: 'music' }; // the same line icons as the rest of the app
const tk = (prefix, k) => t(prefix + k); // keys chosen in code, listed in tools/check_i18n.js
function fxTileGlyph(kind) { return h('span', { class: 'fxe-glyph' }, icon(FX_ICON[kind] || kind)); }

// ---- the text field: remember the cursor
const fxMulti = f => f.tagName === 'TEXTAREA' || !!f._multi;
function fxTrack(field) {
  const keep = () => { try { field._fxSel = [field.selectionStart, field.selectionEnd]; } catch (e) {} };
  ['select', 'keyup', 'click', 'input', 'blur', 'focus'].forEach(ev => field.addEventListener(ev, keep));
  return field;
}

// ---- which editor belongs to a part of the text (fxParse)
function fxBraceEnd(s, from) { for (let d = 0, j = from; j < s.length; j++) { if (s[j] === '\\') { j++; continue; } if (s[j] === '{') d++; else if (s[j] === '}' && --d === 0) return j + 1; } return -1; }
function fxKindOf(p) {
  if (p.k === 'mol') return 'chem';
  if (p.k === 'code') return p.block && p.lang === 'abc' ? 'music' : 'code';
  const m = p.tex.match(/^\\(ce|pu)\s*\{/);
  if (m && fxBraceEnd(p.tex, m[0].length - 1) === p.tex.length) return 'chem'; // \pu (units) is mhchem too
  return 'formula';
}
function fxInner(tex) { const i = tex.indexOf('{'); return tex.slice(i + 1, -1); }

// ---- tapping a formula, structure or code part in the field opens its window, filled in
function fxEditPart(field, p) {
  const kind = fxKindOf(p);
  fxPanel(field, kind, { part: p });
}

// ---- the tool bar (layout C, Tim 14.12.2026: one bar on top of the question card, for the field with the cursor): Formel,
// Chemie, Code, Noten, Bild and a small undo arrow. o.imageFor(field) gives the picture slot of a field (question, answer) or null;
// tools that do not fit the field (notes in an MC option, no picture slot) are dimmed.
function fxBar(getField, o) {
  o = o || {};
  // Marked text goes straight into the window (Tim, 14.12.2026) and is replaced by the result; a marking with formulas in it,
  // or Noten (no text input), only moves the insert point to its end.
  const open = kind => {
    const f = getField(); if (!f) return;
    if (fxOpen) fxOpen.done();
    const a = f.selectionStart, b = f.selectionEnd, sel = b > a ? f.value.slice(a, b) : '';
    const seed = sel.trim() && kind !== 'music' && fxParse(sel).every(p => p.k === 't') ? sel.trim() : '';
    f._fxSel = seed ? [a, b] : [b, b];
    fxPanel(f, kind, { seed });
  };
  const tool = (k, label, onclick) => h('button', { type: 'button', class: 'fx-tool fx-tool-' + k, onmousedown: e => e.preventDefault(), onclick }, fxTileGlyph(k), h('span', null, label));
  const tools = FX_KINDS.map(k => tool(k, tk('fxKind_', k), () => open(k)));
  const img = o.imageFor ? tool('image', t('fxImage'), () => { const p = o.imageFor(getField()); if (p) p.pick(); }) : null;
  const undo = h('button', { type: 'button', class: 'fx-undo', disabled: true, 'aria-label': t('fxUndo'), title: t('fxUndo'), onmousedown: e => e.preventDefault(),
    onclick: () => { const f = getField(); if (f && f.fxUndo) f.fxUndo(); sync(); } }, icon('undo'));
  const bar = h('div', { class: 'fx-bar', role: 'toolbar', 'aria-label': t('fxInsertTitle') }, tools, img, undo);
  function sync() {
    const f = getField();
    undo.disabled = !(f && f.fxCanUndo && f.fxCanUndo());
    tools[FX_KINDS.indexOf('music')].disabled = !!f && !fxMulti(f);
    if (img) img.disabled = !o.imageFor(f);
  }
  bar.sync = sync;
  // changes and focus inside the box that holds bar and fields update the bar
  setTimeout(() => { const box = bar.parentNode; if (box) ['fxhist', 'focusin'].forEach(ev => box.addEventListener(ev, () => setTimeout(sync, 0))); sync(); }, 0);
  return bar;
}
function fxIsBlock(src) { return /^```|^\\\[|^\$\$/.test(src); }
// ---- The editor opens right under its field (Tim, 14.12.2026: "direkt unter dem Textfeld … live im Text"; before: a window
// with its own preview). Every change shows at once in the field, the part being edited is outlined. "Fertig" closes,
// × (or Escape) takes the change back, "Entfernen" deletes the part. On narrow screens the panel is a sheet from below (CSS).
let fxOpen = null;
function fxPanel(field, kind, o) {
  if (fxOpen) fxOpen.done();
  const make = { formula: fxFormulaEditor, chem: fxChemEditor, code: fxCodeEditor, music: fxMusicEditor }[kind];
  const v0 = field.value, multi = fxMulti(field);
  let a, len;
  if (o.part) {
    a = o.part.a; len = o.part.b - o.part.a;
    if (v0.slice(a, a + len) !== o.part.src) { a = v0.indexOf(o.part.src); len = o.part.src.length; if (a < 0) return; }
  } else {
    const sel = field._fxSel || [v0.length, v0.length];
    a = Math.max(0, Math.min(sel[0], v0.length)); len = Math.max(a, Math.min(sel[1], v0.length)) - a;
  }
  field.fxRecord(); // one undo step for the whole edit
  const before = v0.slice(0, a), after = v0.slice(a + len);
  let lead = 0; // characters put in front of the part (a space or a line break)
  const wrap = src => { // a new part gets a space where a word touches it, a block its own line
    if (o.part || !src) return ['', src, ''];
    if (fxIsBlock(src) && multi) return [before && !/\n$/.test(before) ? '\n' : '', src, after && after[0] !== '\n' ? '\n' : ''];
    if (/```$/.test(before) && multi) return ['\n', src, ''];
    return [before && /[^\s(\[{„“"'‚]$/.test(before) ? ' ' : '', src, after && /^[\wÀ-ɏ]/.test(after) ? ' ' : ''];
  };
  const note = h('div', { class: 'fxe-note', 'aria-live': 'polite' });
  let ed = null, last = o.part ? o.part.src : null, closed = false;
  function put(src) {
    if (src === last) return; last = src;
    const [l, m, r] = wrap(src);
    let b = before, e = after;
    if (!src && o.part && / $/.test(b) && /^[ .,;:!?)]/.test(e)) b = b.slice(0, -1); // no double space where a part was removed
    const ins = l + m + r;
    field.fxQuiet(b + ins + e);
    lead = l.length; len = ins.length; a = b.length;
    field.fxMark(src ? a + lead : -1);
  }
  const refresh = () => {
    const src = ed.getSrc();
    const errs = src ? fxErrors(src) : [];
    note.textContent = errs.length ? (errs[0].mol ? t('fxBadMol') : t('fxBadFormula', { err: errs[0].err })) : '';
    put(src);
  };
  const ctx = { changed: () => refresh(), single: !multi, part: o.part || null, seed: o.seed || '' };
  ed = make(o.part, ctx);
  function close(restore) {
    if (closed) return; closed = true; fxOpen = null;
    if (ed.closed) ed.closed();
    panel.remove(); document.removeEventListener('keydown', onKey, true);
    if (restore) field.fxQuiet(v0);
    if (field.value === v0) field.fxDrop(); // nothing changed: no empty undo step
    field.fxMark(-1);
    const end = restore ? (o.part ? a + o.part.src.length : a) : a + len;
    field._fxSel = [end, end];
    if (!fxCoarse()) setTimeout(() => { try { field.focus({ preventScroll: true }); } catch (e) {} }, 0);
  }
  const onKey = e => { if (e.key === 'Escape' && !closed) { e.preventDefault(); e.stopPropagation(); close(true); } };
  const head = h('div', { class: 'fxp-head' }, fxTileGlyph(kind), h('span', { class: 'fxp-title' }, tk('fxKind_', kind)),
    h('button', { type: 'button', class: 'fxp-x', 'aria-label': t('cancel'), title: t('cancel'), onclick: () => close(true) }, icon('x')));
  const foot = h('div', { class: 'fxp-foot' }, note,
    o.part ? h('button', { type: 'button', class: 'btn bad fxp-rm', onclick: () => { last = null; put(''); close(false); } }, t('fxRemove')) : null,
    h('button', { type: 'button', class: 'btn primary fxp-done', onclick: () => close(false) }, t('done')));
  const panel = h('div', { class: 'fxp fxe-k-' + kind, role: 'group', 'aria-label': tk('fxKind_', kind) }, head, ed.body, foot);
  (field.closest('.mcopt') || field).after(panel);
  ctx.panel = panel;
  document.addEventListener('keydown', onKey, true);
  fxOpen = { done: () => close(false), field };
  if (o.part) field.fxMark(a); else if (o.seed) refresh();
  setTimeout(() => { try { panel.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (e) {} if (ed.shown) ed.shown(); }, 0);
  return fxOpen;
}
// Small helpers for the editors
function fxKeys(list, onKey, cls) {
  return h('div', { class: 'fxe-keys' + (cls ? ' ' + cls : '') }, list.map(k => {
    const [label, val, title] = Array.isArray(k) ? k : [k, k];
    return h('button', { type: 'button', class: 'fxe-key', title: title || null, onclick: () => onKey(val) }, label);
  }));
}
function fxPutAt(inp, text) { // like fxTypeAt, without focusing the field (no keyboard popping up on the iPad)
  const a = inp.selectionStart == null ? inp.value.length : inp.selectionStart, b = inp.selectionEnd == null ? a : inp.selectionEnd;
  inp.value = inp.value.slice(0, a) + text + inp.value.slice(b);
  try { inp.setSelectionRange(a + text.length, a + text.length); } catch (e) {}
  inp.dispatchEvent(new Event('input', { bubbles: true }));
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

// ---- Code: language and inline/block are worked out (Tim: "Sprache einfach automatisch erkennen, oft Java oder Python";
// a short one-liner goes into the sentence, several lines or a long line become a block). The window says what it found.
const FX_CODE_INLINE_MAX = 40;
const FX_LANG_NAMES = { python: 'Python', java: 'Java', javascript: 'JavaScript', html: 'HTML', css: 'CSS', sql: 'SQL', c: 'C', cpp: 'C++', csharp: 'C#', php: 'PHP' };
function fxCodeGuess(code) {
  // Clear signs first: short school snippets give highlight.js too little to go on (Java came out as C#, SQL as Java).
  const c = code, has = re => re.test(c);
  if (has(/^\s*(SELECT|INSERT\s+INTO|UPDATE|DELETE\s+FROM|CREATE\s+TABLE|ALTER\s+TABLE|DROP\s+TABLE)\b/i)) return 'sql';
  if (has(/<\?php/) || has(/^\s*\$\w+\s*=.*;\s*$/m)) return 'php';
  if (has(/^\s*<(!DOCTYPE|html|head|body|div|p|h[1-6]|ul|ol|li|a|img|table|form|span)\b/i)) return 'html';
  if (has(/#include\s*</)) return has(/\b(std::|cout|cin|using namespace)\b/) ? 'cpp' : 'c';
  if (has(/\bConsole\.(Write|Read)/)) return 'csharp';
  if (has(/\bconsole\.log\(|\bdocument\.|\bfunction\s+\w+\s*\(|\b(let|const)\s+\w+\s*=|=>/)) return 'javascript';
  if (has(/^\s*[.#]?[\w-]+(\s*[,>+~]\s*[.#]?[\w-]+)*\s*\{\s*$/m) && has(/^\s*[\w-]+\s*:\s*[^;]+;\s*$/m) && !has(/[()]/)) return 'css';
  let py = 0, jv = 0;
  if (has(/^\s*(def|class)\s+\w+.*:\s*$/m)) py += 3;
  if (has(/^\s*(for|while|if|elif|else|try|except|with)\b.*:\s*$/m)) py += 2;
  if (has(/\b(elif|None|True|False|self|range\(|len\(|input\(|import \w+\s*$)/m)) py += 2;
  if (has(/^\s*print\(.*\)\s*$/m)) py += 1;
  if (has(/^\s*#/m)) py += 1;
  if (has(/System\.out\.print|\bpublic\s+(static\s+)?(class|void|int|String)|\bnew\s+[A-Z]\w*\s*\(|\bString\[\]/)) jv += 4;
  if (has(/\b(int|double|float|boolean|char|long|String|void)\s+\w+\s*(=|;|\(|\[)/)) jv += 2;
  if (has(/;\s*$/m)) jv += 1;
  if (has(/[{}]/)) jv += 1;
  if (has(/\b(true|false|null)\b|\/\/|\+\+/)) jv += 1;
  if (py >= 2 && py > jv) return 'python';
  if (jv >= 2 && jv > py) return 'java';
  try {
    const all = lib('hljs', 'hljs').highlightAuto(c, [...new Set(Object.values(CODE_LANGS))]);
    if (all.language && all.relevance >= 5) return Object.keys(FX_LANG_NAMES).find(k => CODE_LANGS[k] === all.language) || '';
  } catch (e) {}
  return py > jv ? 'python' : jv > py ? 'java' : '';
}
// the source for a piece of code: a block with its language (several lines or a long one), otherwise in the sentence
function fxCodeSrc(c, single, lang) {
  if (!single && (c.indexOf('\n') >= 0 || c.length > FX_CODE_INLINE_MAX)) return '```' + (lang == null ? fxCodeGuess(c) : lang) + '\n' + c.replace(/```/g, "'''") + '\n```';
  const one = c.replace(/\s*\n\s*/g, ' ');
  return one.indexOf('`') >= 0 ? '`` ' + one + ' ``' : '`' + one + '`';
}
// ---- Pasted text that looks like code, a LaTeX formula or a reaction equation (Tim, 14.12.2026, idea 2): it goes in as text and
// the field asks once, quietly, whether to show it as such. Only clear cases, so normal sentences are never asked about.
const FX_CODE_LINE = /[;{}]\s*$|^\s*(def|class|public|private|static|import|from|return|print|System\.|console\.|for|while|elif|else|try|except|#include|SELECT|FROM|WHERE|INSERT|UPDATE)\b|^\s*<\/?[a-z][\w-]*[\s>\/]|^(\s{2,}|\t)\S|^\s*(if|for|while)\s*\(|^\s*(if|for|while|def|else|elif)\b.*:\s*$|^\s*\w+(\.\w+)*\s*\(.*\)\s*;?\s*$|^\s*\w+\s*(=|\+=|-=)\s*\S.*;?\s*$|^\s*\}/;
const FX_CODE_ONE = /^\s*(print\(.*\)|System\.out\.print\w*\(.*\);?|console\.log\(.*\);?|def \w+\(.*\):|public \w+.*[({]|import [\w.]+;?|#include\s*<\w+(\.h)?>|SELECT\s.+\sFROM\s.+|<(\w+)[^>]*>.*<\/\w+>)\s*$/i;
const FX_TEX_HINT = /\\(frac|dfrac|sqrt|sum|int|prod|lim|cdot|times|div|pm|alpha|beta|gamma|delta|lambda|mu|pi|sigma|omega|Delta|le|leq|ge|geq|neq|approx|infty|vec|overline|mathbb|left|right|sin|cos|tan|log|ln)(?![a-zA-Z])|[\^_]\{/;
const FX_CHEM_EQ = /^\s*(\d*\s*[A-Z][\w()\[\]^+-]*(\s*\([slgaq]+\))?\s*\+\s*)*\d*\s*[A-Z][\w()\[\]^+-]*(\s*\([slgaq]+\))?\s*(->|→|<=>|⇌|<->)\s*(\d*\s*[A-Z][\w()\[\]^+-]*(\s*\([slgaq]+\))?\s*(\+\s*)?)+\s*$/;
// ---- Plain arithmetic as people type it ("1/3 + 3/8", "x^2 - 4 = 0", "√16 = 4"): recognised, and turned into LaTeX with real
// fractions (Tim, 14.12.2026: typed "1/3 + 3/8" got no suggestion; "1/3" pasted into the formula window stayed side by side).
const FX_PM_TOKEN = /^[\d.,a-zA-Z+\-*/·×÷:=^()√²³<>≤≥≈≠±]+$/;
const fxPmWordless = s => !/[a-zA-Z]{2,}/.test(s.replace(/\b(sin|cos|tan|log|ln)\b/g, ''));
function fxIsPlainMath(s) { // a clear case: a fraction, power or root, and something to calculate
  s = s.trim();
  if (!s || !/\d/.test(s) || !fxPmWordless(s) || !s.split(/\s+/).every(w => FX_PM_TOKEN.test(w))) return false;
  const frac = /[\w)]\s*\/\s*[\w(]/.test(s), pow = /[\w)]\s*\^\s*[\w(-]|[²³]/.test(s), root = /√/.test(s);
  const op = /[\w)²³]\s*[-+*·×÷:=<>≤≥≈≠±]\s*[-\w(√]/.test(s);
  return (frac || pow || root) && (op || pow || root);
}
function fxPlainToTex(s) {
  const unp = x => /^\(.*\)$/.test(x) ? x.slice(1, -1) : x;
  const OPD = '(\\([^()]*\\)|[\\w.,]+)';
  let t = s.trim().replace(/\s+/g, ' ');
  t = t.replace(new RegExp(OPD + '\\s*/\\s*' + OPD, 'g'), (m, a, b) => '\\frac{' + unp(a) + '}{' + unp(b) + '}');
  t = t.replace(/√\s*(\([^()]*\)|[\w.,]+)/g, (m, a) => '\\sqrt{' + unp(a) + '}');
  t = t.replace(/\^\s*(\([^()]*\)|-?[\w.,]+)/g, (m, a) => '^{' + unp(a) + '}').replace(/²/g, '^{2}').replace(/³/g, '^{3}');
  t = t.replace(/\s*[*·×]\s*/g, ' \\cdot ').replace(/\s*÷\s*/g, ' : ').replace(/≤|<=/g, '\\le ').replace(/≥|>=/g, '\\ge ')
    .replace(/≈/g, '\\approx ').replace(/≠/g, '\\ne ').replace(/±/g, '\\pm ').replace(/(\d),(?=\d)/g, '$1{,}');
  return t.replace(/ {2,}/g, ' ').trim();
}
// the arithmetic just typed in front of the caret, in the text of a field: { a, text, tex } or null
function fxTypedMath(val, caret) {
  const part = fxParse(val).find(p => p.k === 't' && p.a <= caret && caret <= p.b); if (!part) return null;
  const line = val.slice(0, caret).lastIndexOf('\n') + 1, from = Math.max(part.a, line), str = val.slice(from, caret);
  const words = [...str.matchAll(/\S+/g)];
  let i = words.length - 1; if (i < 0) return null;
  let last = words[i][0].replace(/[.,;!?]+$/, ''); if (!last || !FX_PM_TOKEN.test(last)) return null;
  let j = i;
  while (j > 0 && FX_PM_TOKEN.test(words[j - 1][0]) && fxPmWordless(words[j - 1][0])) j--;
  for (; j <= i; j++) { // the longest clear run, from the left
    const a = from + words[j].index, text = val.slice(a, from + words[i].index + last.length);
    if (fxIsPlainMath(text)) return { a, text, tex: fxPlainToTex(text) };
  }
  return null;
}
function fxPasteKind(text, single) {
  const s = text.trim();
  if (s.length < 3 || fxParse(text).some(p => p.k !== 't')) return null;
  if (s.indexOf('\n') < 0 && fxIsPlainMath(s)) return { kind: 'formula', src: '\\(' + fxPlainToTex(s) + '\\)' };
  if (FX_CHEM_EQ.test(s) && /[A-Z][a-z]?\d/.test(s)) return { kind: 'chem', src: '\\ce{' + s.replace(/→/g, '->').replace(/⇌/g, '<=>') + '}' };
  // LaTeX commands, or a short equation with powers (a^2 + b^2 = c^2) and no real words
  if ((FX_TEX_HINT.test(s) || /^[\w\s+\-*/=^().,]+$/.test(s) && /\w\^\w/.test(s) && /=/.test(s) && !/[a-zA-Z]{4,}/.test(s)) && s.indexOf('\n') < 0) return { kind: 'formula', src: '\\(' + s.replace(/^\$+|\$+$/g, '') + '\\)' };
  const lines = s.split('\n').filter(l => l.trim());
  const code = lines.length >= 2 ? lines.filter(l => FX_CODE_LINE.test(l)).length / lines.length >= 0.6 : FX_CODE_ONE.test(s);
  if (!code) return null;
  const c = s.replace(/^\n+|\s+$/g, ''), lang = fxCodeGuess(c);
  return { kind: 'code', lang, src: fxCodeSrc(c, single, lang) };
}
function fxCodeEditor(part, ctx) {
  const found = h('small', { class: 'field-hint fxe-hint' });
  const ta = h('textarea', { class: 'inp fxe-input fxe-code', 'aria-label': t('fxCodeLabel'), rows: 1, spellcheck: 'false', autocapitalize: 'off', autocorrect: 'off', placeholder: 'print("Hallo")', oninput: () => { ctx.changed(); info(); grow(); } });
  // as high as its code, from the one-line height of the other windows up to about half the screen
  const grow = () => { ta.style.height = ''; ta.style.height = Math.min(ta.scrollHeight, Math.max(160, innerHeight * 0.45)) + 'px'; };
  ta.value = part ? part.code : ctx.seed || '';
  ta.addEventListener('keydown', e => { if (e.key === 'Tab' && !e.shiftKey) { e.preventDefault(); fxTypeAt(ta, '    '); } });
  const code = () => ta.value.replace(/\s+$/, '').replace(/^\n+/, '');
  const isBlock = c => !ctx.single && (c.indexOf('\n') >= 0 || c.length > FX_CODE_INLINE_MAX);
  const lang = c => part && part.lang && c === part.code ? part.lang : fxCodeGuess(c);
  function info() {
    const c = code();
    found.classList.toggle('fxe-found', !!c.trim());
    if (!c.trim()) { found.textContent = t('fxCodeHint'); return; }
    const l = isBlock(c) ? lang(c) : null;
    found.textContent = l == null ? t('fxCodeFoundInline') : l ? t('fxCodeFoundBlock', { lang: FX_LANG_NAMES[l] || l }) : t('fxCodeBlockAuto');
  }
  info();
  return {
    body: h('div', null, ta, found),
    getSrc() { const c = code(); return c.trim() ? fxCodeSrc(c, ctx.single, isBlock(c) ? lang(c) : '') : ''; },
    shown() { grow(); fxFocus(ta); }
  };
}

// ---- Noten (Tim, 14.12.2026: "Musik als Option"): a short melody as sheet music, drawn by abcjs from a ```abc block. Picture only,
// no sound. Clef, key and time from lists; notes from a keyboard with German names (h, c', c''), length and accidental chosen
// before the key. The notes go in ABC notation into a source field that experts can open; other header lines (title, tempo)
// of an existing tune stay as they are.
const FX_ABC_KEYS = [['C', 'C-Dur'], ['G', 'G-Dur'], ['D', 'D-Dur'], ['A', 'A-Dur'], ['E', 'E-Dur'], ['F', 'F-Dur'], ['Bb', 'B-Dur'], ['Eb', 'Es-Dur'], ['Ab', 'As-Dur'],
  ['Am', 'a-Moll'], ['Em', 'e-Moll'], ['Bm', 'h-Moll'], ['Dm', 'd-Moll'], ['Gm', 'g-Moll'], ['Cm', 'c-Moll']];
const FX_ABC_METERS = ['4/4', '3/4', '2/4', '6/8', '3/8', '2/2'];
const FX_ABC_LENS = [['1', [1, 1]], ['½', [1, 2]], ['¼', [1, 4]], ['⅛', [1, 8]], ['¹⁄₁₆', [1, 16]]];
const FX_ABC_NAMES = 'CDEFGAB', FX_ABC_DE = 'cdefgah';
const fxGcd = (a, b) => b ? fxGcd(b, a % b) : a;
function fxAbcSplit(code) {
  const lines = (code || '').split('\n'), head = {}, other = [];
  let i = 0;
  for (; i < lines.length && /^[A-Za-z]:/.test(lines[i]); i++) {
    const k = lines[i][0], v = lines[i].slice(2).trim();
    if (k === 'M' || k === 'L' || k === 'K') head[k] = v; else other.push(lines[i]);
    if (k === 'K') { i++; break; }
  }
  return { head, other, body: lines.slice(i).join('\n') };
}
function fxMusicEditor(part, ctx) {
  const s = fxAbcSplit(part ? part.code : '');
  const km = (s.head.K || 'C').match(/^\s*([A-G][b#]?m?)?\s*(.*)$/);
  let key = km[1] || 'C', bass = /bass/.test(km[2] || ''), meter = s.head.M || '4/4', unit = s.head.L || '1/4';
  const keyRest = (km[2] || '').replace(/\s*clef\s*=\s*\w+/g, '').trim();
  let len = [1, 4], dotted = false, acc = '';
  const src = h('textarea', { class: 'inp fxe-src', rows: 3, spellcheck: 'false', autocapitalize: 'off', autocorrect: 'off', placeholder: 'C D E F | G2 G2 |]', oninput: () => ctx.changed() });
  src.value = s.body.trim();
  const details = h('details', { class: 'fxe-details' }, h('summary', null, t('fxMusicSource')), src, h('small', { class: 'field-hint' }, t('fxMusicSourceHint')));
  if (part && fxErrors(part.src).length) details.open = true;
  const sel = (items, v, on, label) => {
    const el = h('select', { class: 'inp fxe-sel', 'aria-label': label, onchange: e => { on(e.target.value); ctx.changed(); } }, items.map(([k, l]) => h('option', { value: k }, l)));
    if (!items.some(x => x[0] === v)) el.prepend(h('option', { value: v }, v));
    el.value = v; return el;
  };
  // length of a note relative to L:, written the ABC way (2, /2, 3/2)
  const unitFr = () => { const m = unit.match(/^(\d+)\/(\d+)$/); return m ? [+m[1], +m[2]] : [1, 8]; };
  function lenText(fr) {
    const u = unitFr(); let n = fr[0] * u[1], d = fr[1] * u[0]; const g = fxGcd(n, d); n /= g; d /= g;
    return d === 1 ? (n === 1 ? '' : String(n)) : n === 1 ? (d === 2 ? '/' : '/' + d) : n + '/' + d;
  }
  const cur = () => dotted ? [len[0] * 3, len[1] * 2] : len;
  // a space between notes unless short notes follow each other within one beat (they are then beamed)
  function lenOf(tok) { const m = tok.match(/(\d*)(\/(\d*))?$/), u = unitFr(); const n = +(m[1] || 1), d = m[2] ? +(m[3] || 2) : 1; return n * u[0] / (d * u[1]); }
  function put(tok, isNote) {
    const a = src.selectionStart == null ? src.value.length : src.selectionStart, before = src.value.slice(0, a);
    let gap = before && !/\s$/.test(before) ? ' ' : '';
    if (gap && isNote) {
      const run = (before.match(/(?:[_^=]*[A-Ga-gz][,']*[\d/]*)+$/) || [''])[0], toks = run.match(/[_^=]*[A-Ga-gz][,']*[\d/]*/g) || [];
      const beat = /^(6|9|12)\/8$/.test(meter) ? 3 / 8 : /^\d+\/8$/.test(meter) ? 1 / 8 : 1 / 4, me = cur()[0] / cur()[1];
      const sum = toks.reduce((x, tk2) => x + lenOf(tk2), 0);
      if (toks.length && me < 1 / 4 && toks.every(tk2 => lenOf(tk2) < 1 / 4) && sum + me <= beat + 1e-9) gap = '';
    }
    fxPutAt(src, gap + tok);
  }
  const notesRow = h('div', { class: 'fxe-piano' });
  function drawKeys() {
    const octs = bass ? [[',,', ''], [',', '']] : [['', "'"], ['', "''"]];
    const keys = [];
    octs.forEach(([abc, de], o) => FX_ABC_NAMES.split('').forEach((n, i) => {
      const letter = !bass && o === 1 ? n.toLowerCase() : n;
      keys.push([letter + (bass ? abc : ''), (bass && o === 0 ? FX_ABC_DE[i].toUpperCase() : FX_ABC_DE[i]) + de]);
    }));
    keys.push(bass ? ['C', "c'"] : ["c'", "c'''"]);
    notesRow.replaceChildren(...keys.map(([abc, label]) => h('button', { type: 'button', class: 'fxe-pkey', onclick: () => { put(acc + abc + lenText(cur()), true); setAcc(''); } }, label)));
  }
  const lenSeg = fxSeg(FX_ABC_LENS.map(([l], i) => [String(i), l]), '2', k => { len = FX_ABC_LENS[+k][1]; });
  const dotBtn = h('button', { type: 'button', class: 'fxe-key fxe-tog', 'aria-pressed': 'false', title: t('fxMusicDotted'), onclick: () => { dotted = !dotted; dotBtn.setAttribute('aria-pressed', String(dotted)); } }, '♩.');
  const accBtns = [['♯', '^', t('fxMusicSharp')], ['♭', '_', t('fxMusicFlat')], ['♮', '=', t('fxMusicNatural')]].map(([l, v, title]) =>
    h('button', { type: 'button', class: 'fxe-key fxe-tog', 'aria-pressed': 'false', title, 'data-acc': v, onclick: () => setAcc(acc === v ? '' : v) }, l));
  function setAcc(v) { acc = v; accBtns.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.acc === v && !!v))); }
  const back = () => { const a = src.selectionStart == null ? src.value.length : src.selectionStart; const before = src.value.slice(0, a).replace(/\s*(\|\]|\|\||\||[_^=]*[A-Ga-gz][,']*[\d/]*|\S)\s*$/, ''); src.value = before + src.value.slice(a); try { src.setSelectionRange(before.length, before.length); } catch (e) {} ctx.changed(); };
  const tools = fxKeys([[t('fxMusicRest'), 'rest'], ['|', '|', t('fxMusicBar')], ['‖', '|]', t('fxMusicEnd')], ['↵', '\n', t('fxMusicLine')], ['⌫', 'back', t('delete')]], v => {
    if (v === 'rest') put('z' + lenText(cur()), true); else if (v === 'back') back(); else if (v === '\n') fxPutAt(src, '\n'); else put(v);
  }, 'small');
  drawKeys();
  return {
    body: h('div', null,
      h('div', { class: 'fxe-row3' },
        sel([['treble', t('fxMusicTreble')], ['bass', t('fxMusicBass')]], bass ? 'bass' : 'treble', v => { bass = v === 'bass'; drawKeys(); }, t('fxMusicClef')),
        sel(FX_ABC_KEYS, key, v => { key = v; }, t('fxMusicKey')),
        sel(FX_ABC_METERS.map(m => [m, m]), meter, v => { meter = v; }, t('fxMusicMeter'))),
      h('div', { class: 'fxe-row3 fxe-lens' }, h('span', { class: 'fxe-lbl' }, t('fxMusicLen')), lenSeg, dotBtn, ...accBtns),
      notesRow, tools, details),
    getSrc() {
      const body = src.value.replace(/\s+$/, '').replace(/^\n+/, '');
      if (!body.trim()) return '';
      const k = [key, keyRest, bass ? 'clef=bass' : ''].filter(Boolean).join(' ');
      return '```abc\n' + [...s.other, 'M:' + meter, 'L:' + unit, 'K:' + k, body.replace(/```/g, '')].join('\n') + '\n```';
    },
    shown() { try { src.setSelectionRange(src.value.length, src.value.length); } catch (e) {} }
  };
}

// ---- Variant C (Tim, 14.12.2026): formulas, chemistry, structures, code and notes appear finished right in the text field and
// are tapped there to change them, like in Word, OneNote or Notion. The field stays plain text underneath (`value` is the source,
// e.g. "Wasser \ce{H2O}"), so the quiz data, the AI import and the counters do not change. Typing goes into text nodes; every
// formula part is a chip (contenteditable=false) that carries its source in data-src. Line breaks and pasted text are applied to
// the source and the field is drawn again, so no browser markup (div, font, b) ever ends up in a quiz.
const FX_ZW = '​'; // lets the caret stand after a chip at the end of a line (Safari), never part of the value
function fxRich(o) {
  const el = h('div', { class: 'inp fx-rich' + (o.single ? ' single' : ''), contenteditable: 'true', role: 'textbox', 'aria-multiline': o.single ? 'false' : 'true',
    'data-ph': o.placeholder || '', spellcheck: 'true', autocapitalize: 'sentences' });
  el._multi = !o.single;
  let val = '';
  const isChip = n => n.nodeType === 1 && n.classList.contains('fx-chip');
  // source text of the field, or of the part before a DOM point
  function srcUpTo(stopNode, stopOff) {
    let out = '', done = false;
    const walk = (node, first) => {
      for (let i = 0; i < node.childNodes.length && !done; i++) {
        if (node === stopNode && i === stopOff) { done = true; return; }
        const n = node.childNodes[i];
        if (n.nodeType === 3) {
          if (n === stopNode) { out += n.data.slice(0, stopOff).split(FX_ZW).join(''); done = true; return; }
          out += n.data.split(FX_ZW).join('');
        } else if (isChip(n)) out += n.dataset.src;
        else if (n.nodeName === 'BR') out += '\n';
        else if (n.nodeType === 1) { if (/^(DIV|P)$/.test(n.nodeName) && out && !out.endsWith('\n')) out += '\n'; walk(n); }
      }
    };
    walk(el);
    return out;
  }
  const serialize = () => { let s = srcUpTo(null, -1); if (o.single) s = s.replace(/\n/g, ' '); return s; };
  // DOM point for a position in the source
  function pointAt(pos) {
    let acc = 0;
    for (let i = 0; i < el.childNodes.length; i++) {
      const n = el.childNodes[i];
      if (n.nodeType === 3) {
        const d = n.data;
        let k = 0, j = 0; // k: index in data, j: counted source characters
        for (; k < d.length; k++) { if (d[k] === FX_ZW) continue; if (acc + j === pos) return [n, k]; j++; }
        if (acc + j === pos && i === el.childNodes.length - 1) return [n, d.length];
        acc += j;
      } else {
        const len = isChip(n) ? n.dataset.src.length : 1;
        if (pos <= acc) return [el, i];
        acc += len;
        if (pos < acc) return [el, i + 1];
      }
    }
    return [el, el.childNodes.length];
  }
  function chip(p) {
    const block = p.display || (p.k === 'code' && p.block);
    const c = h('span', { class: 'fx-chip fx-tap' + (block ? ' block' : ''), contenteditable: 'false', 'data-src': p.src, role: 'button', tabindex: '-1' });
    c.append(fx(p.src));
    const bad = !!c.querySelector('.fx-err');
    c.classList.toggle('bad', bad);
    c.setAttribute('aria-label', bad ? t('fxRepair') : t('fxEditThis'));
    c.append(h('span', { class: 'fx-pen', 'aria-hidden': 'true' }, icon(bad ? 'alert' : 'edit')));
    return c;
  }
  function render() {
    const nodes = [];
    const parts = fxParse(val);
    parts.forEach((p, i) => {
      if (p.k === 't') { nodes.push(document.createTextNode(p.src)); return; }
      const next = parts[i + 1];
      nodes.push(chip(p));
      if (!next || next.k !== 't' || next.src[0] === '\n') nodes.push(document.createTextNode(FX_ZW)); // caret room after the chip
    });
    if (/\n$/.test(val)) nodes.push(document.createTextNode(FX_ZW)); // a last empty line needs something in it, or the caret stays above
    el.replaceChildren(...nodes);
    el.classList.toggle('is-empty', !val);
    fitFx(el);
  }
  function caretOffsets() {
    const s = window.getSelection();
    if (!s || !s.rangeCount || !el.contains(s.anchorNode)) return null;
    const r = s.getRangeAt(0);
    return [srcUpTo(r.startContainer, r.startOffset).length, srcUpTo(r.endContainer, r.endOffset).length];
  }
  function setCaret(a, b) {
    const s = window.getSelection(); if (!s) return;
    const [n1, o1] = pointAt(a), [n2, o2] = pointAt(b == null ? a : b);
    try { const r = document.createRange(); r.setStart(n1, o1); r.setEnd(n2, o2); s.removeAllRanges(); s.addRange(r); } catch (e) {}
  }
  const changed = () => { el.classList.toggle('is-empty', !val); el._fxSel = caretOffsets() || el._fxSel; if (o.oninput) o.oninput(val); };
  // Undo (Tim: "unauffällig und dezent"): the browser's own undo does not know the chips and the redrawn field, so the field keeps
  // its own history of the source text (and of its picture, o.getExtra/o.setExtra). Typing within a second counts as one step.
  // Ctrl/Cmd+Z, Shake/the undo key of the iPad keyboard and the small arrow in the bar use it.
  const hist = [], fut = []; let ready = false, lastTyped = 0;
  const snap = () => ({ v: val, sel: caretOffsets() || el._fxSel || [val.length, val.length], x: o.getExtra ? o.getExtra() : null });
  const histEvent = () => el.dispatchEvent(new Event('fxhist', { bubbles: true }));
  function record(typing) {
    if (!ready) return;
    const now = Date.now();
    if (typing && now - lastTyped < 1000) { lastTyped = now; return; }
    lastTyped = typing ? now : 0;
    const sn = snap(), top = hist[hist.length - 1];
    if (top && top.v === sn.v && top.x === sn.x) return;
    hist.push(sn); if (hist.length > 100) hist.shift(); fut.length = 0; histEvent();
  }
  function restore(sn) {
    const x = o.getExtra ? o.getExtra() : null;
    val = sn.v; render(); lastTyped = 0;
    if (o.setExtra && sn.x !== x) o.setExtra(sn.x);
    el._fxSel = sn.sel; if (document.activeElement === el) setCaret(sn.sel[0], sn.sel[1]);
    changed(); histEvent();
  }
  el.fxUndo = () => { if (!hist.length) return; fut.push(snap()); restore(hist.pop()); };
  el.fxRedo = () => { if (!fut.length) return; hist.push(snap()); restore(fut.pop()); };
  el.fxCanUndo = () => hist.length > 0;
  el.fxRecord = () => record(false);
  // set by the panel under the field: one undo step for the whole edit (recorded when it opens), the change shown at once
  el.fxQuiet = v => { if (v === val) return; val = v; render(); el.dispatchEvent(new Event('input', { bubbles: true })); };
  el.fxDrop = () => { const top = hist[hist.length - 1]; if (top && top.v === val) { hist.pop(); histEvent(); } }; // an edit that changed nothing
  el.fxMark = pos => { const ps = fxParse(val).filter(p => p.k !== 't'), i = ps.findIndex(p => p.a === pos); el.querySelectorAll('.fx-chip').forEach((c, j) => c.classList.toggle('fx-editing', j === i)); };
  function splice(text) { // replace the selection with text in the source, draw again, caret after it
    const [a, b] = caretOffsets() || el._fxSel || [val.length, val.length];
    record(false);
    val = val.slice(0, a) + text + val.slice(b);
    render(); setCaret(a + text.length);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }
  el.addEventListener('beforeinput', e => {
    if (e.inputType === 'historyUndo' || e.inputType === 'historyRedo') { e.preventDefault(); if (e.inputType === 'historyUndo') el.fxUndo(); else el.fxRedo(); return; }
    if (/^(insert(Text|ReplacementText|CompositionText|FromComposition)|delete)/.test(e.inputType)) record(true);
    if (e.inputType === 'insertParagraph' || e.inputType === 'insertLineBreak') { e.preventDefault(); if (!o.single) splice('\n'); }
    else if (e.inputType === 'insertFromDrop' || e.inputType === 'formatBold' || e.inputType === 'formatItalic' || e.inputType === 'formatUnderline') e.preventDefault();
  });
  el.addEventListener('paste', e => {
    e.preventDefault();
    const pic = o.onimage && e.clipboardData && [...(e.clipboardData.files || [])].find(f => /^image\//.test(f.type));
    if (pic) { o.onimage(pic); return; }
    let text = (e.clipboardData && e.clipboardData.getData('text/plain')) || '';
    text = text.replace(/\r\n?/g, '\n'); if (o.single) text = text.replace(/\s*\n\s*/g, ' ');
    if (!text) return;
    const at = (caretOffsets() || el._fxSel || [val.length])[0];
    splice(text);
    const guess = fxPasteKind(text, o.single);
    if (guess) ask(guess, at, text);
  });
  // the quiet question under the field after pasting: "Als Code darstellen?" Typing on, or ×, leaves the text as it is.
  let asking = null;
  function ask(g, at, text) {
    hideAsk();
    const box = el.closest('.qsec, .fx-box') || el.parentNode; if (!box) return;
    const msg = g.kind === 'code' ? (g.lang && FX_LANG_NAMES[g.lang] ? t('fxAskCodeLang', { lang: FX_LANG_NAMES[g.lang] }) : t('fxAskCode')) : tk('fxAsk_', g.kind);
    const yes = () => {
      hideAsk();
      let a = val.slice(at, at + text.length) === text ? at : val.indexOf(text); if (a < 0) return;
      const lead = text.match(/^\s*/)[0], trail = text.match(/\s*$/)[0];
      let src = g.src;
      if (fxIsBlock(src) && !o.single) { if (a > 0 && val[a - 1] !== '\n') src = '\n' + src; if (a + text.length < val.length && val[a + text.length] !== '\n') src += '\n'; }
      else { src = lead + src + trail; if (/```$/.test(val.slice(0, a)) && !o.single) src = '\n' + src.replace(/^[ \t]+/, ''); }
      record(false);
      val = val.slice(0, a) + src + val.slice(a + text.length);
      render(); el._fxSel = [a + src.length, a + src.length]; if (document.activeElement === el) setCaret(a + src.length);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    };
    asking = h('div', { class: 'fx-ask', role: 'status' }, fxTileGlyph(g.kind), h('span', { class: 'fx-ask-t' }, msg),
      h('button', { type: 'button', class: 'fx-ask-yes', onmousedown: e => e.preventDefault(), onclick: yes }, t('fxAskYes')),
      h('button', { type: 'button', class: 'fx-ask-no', 'aria-label': t('fxAskNo'), title: t('fxAskNo'), onmousedown: e => e.preventDefault(), onclick: hideAsk }, icon('x')));
    box.append(asking);
    asking._timer = setTimeout(hideAsk, 15000);
  }
  function hideAsk() { if (asking) { clearTimeout(asking._timer); asking.remove(); asking = null; } }
  el.addEventListener('input', hideAsk); // the paste's own input event came before the question
  // Typed arithmetic ("1/3 + 3/8", Tim 14.12.2026): after a short pause the same quiet question offers a formula; asked once per expression.
  let typedT = 0, typing = false;
  const typedAsked = new Set();
  el.addEventListener('beforeinput', e => { typing = /^insert(Text|ReplacementText|FromComposition|CompositionText)$/.test(e.inputType); });
  el.addEventListener('input', () => {
    clearTimeout(typedT); if (!typing) return; typing = false;
    typedT = setTimeout(() => {
      if (document.activeElement !== el || asking || !el.isConnected) return;
      const off = caretOffsets(); if (!off || off[0] !== off[1]) return;
      const m = fxTypedMath(val, off[0]); if (!m || typedAsked.has(m.text)) return;
      typedAsked.add(m.text);
      ask({ kind: 'formula', src: '\\(' + m.tex + '\\)' }, m.a, m.text);
    }, 1200);
  });
  const copySrc = (e, cut) => {
    const off = caretOffsets(); if (!off || off[0] === off[1]) return;
    e.preventDefault(); e.clipboardData.setData('text/plain', val.slice(off[0], off[1]));
    if (cut) splice('');
  };
  el.addEventListener('copy', e => copySrc(e, false));
  el.addEventListener('cut', e => copySrc(e, true));
  el.addEventListener('input', () => {
    const v = serialize();
    // the browser added markup of its own (a div, a span from autocorrect): draw clean again, caret kept
    const odd = [...el.childNodes].some(n => n.nodeType === 1 && !isChip(n) && n.nodeName !== 'BR');
    if (odd) { const off = caretOffsets(); val = v; render(); if (off) setCaret(off[0]); }
    else val = v;
    changed();
  });
  // Typed by hand (\ce{…}, `code`): becomes a chip when the field is left
  el.addEventListener('blur', () => { const chips = el.querySelectorAll('.fx-chip').length, parts = fxParse(val).filter(p => p.k !== 't').length; if (chips !== parts) render(); });
  el.addEventListener('click', e => {
    const c = e.target.closest && e.target.closest('.fx-chip'); if (!c || !el.contains(c)) return;
    e.preventDefault();
    const at = srcUpTo(c.parentNode, [...c.parentNode.childNodes].indexOf(c)).length;
    const p = fxParse(val).find(x => x.k !== 't' && x.a === at);
    if (p) fxEditPart(el, p);
  });
  // Focus without a tap (opening the editor, keyboard, a tool window closing): the caret goes back where it was, at first to the end,
  // so an inserted formula never lands in front of the question by surprise.
  let tapped = 0; // a tap that focuses sets the caret itself; a stale tap (on a formula, which opens its editor) does not count
  el.addEventListener('pointerdown', () => { tapped = Date.now(); });
  el.addEventListener('focus', () => {
    if (Date.now() - tapped < 600) { tapped = 0; return; }
    const sel = (el._fxSel || [val.length, val.length]).map(n => Math.min(n, val.length));
    setCaret(sel[0], sel[1]); el._fxSel = sel;
  });
  el.addEventListener('keydown', e => {
    if (e.key === 'Enter' && o.single) e.preventDefault();
    const k = (e.key || '').toLowerCase();
    if ((e.ctrlKey || e.metaKey) && !e.altKey && (k === 'z' || k === 'y')) { e.preventDefault(); if (k === 'z' && !e.shiftKey) el.fxUndo(); else el.fxRedo(); }
  });
  Object.defineProperty(el, 'value', { get: () => val, set: v => { v = String(v == null ? '' : v); if (v !== val) record(false); val = v; render(); } });
  Object.defineProperty(el, 'selectionStart', { get: () => (caretOffsets() || el._fxSel || [val.length])[0] });
  Object.defineProperty(el, 'selectionEnd', { get: () => (caretOffsets() || el._fxSel || [0, val.length])[1] });
  el.setSelectionRange = (a, b) => { if (document.activeElement === el) setCaret(a, b); el._fxSel = [a, b == null ? a : b]; };
  const onSel = () => { if (!el.isConnected) { if (el._seen) document.removeEventListener('selectionchange', onSel); return; } el._seen = true; const off = caretOffsets(); if (off) el._fxSel = off; };
  document.addEventListener('selectionchange', onSel);
  el.value = o.value || '';
  ready = true;
  return el;
}
