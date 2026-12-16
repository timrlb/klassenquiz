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
