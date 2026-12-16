// ------------------------------------------------------------ text field with finished formulas, structures, code and notes (split from 13b-fxedit.js, Etappe 9)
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
