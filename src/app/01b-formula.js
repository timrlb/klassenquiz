// ------------------------------------------------------------ formulas, structures and code
// Quiz texts may carry (AI quizzes write them this way, see the AI prompt):
//   \( … \) or $ … $ inline, \[ … \] or $$ … $$ on a line of its own: LaTeX formula (KaTeX)
//   \ce{…} chemistry, \pu{…} units (mhchem; also without the math brackets)
//   \smiles{…} structural formula from SMILES (SmilesDrawer)
//   `code` inline and ```python … ``` as a block: program code in the code font, blocks with syntax colours (highlight.js)
// Everything else stays plain text, so older quizzes look exactly as before. The libraries load on first use (VENDOR).
// Output is spans and inline SVG only, so it may sit inside <p> and survives the HTML round trip of the key file and PDF.
const FX_TEST = /\\[([]|\$|\\(ce|pu|smiles)\{|`/;
// Splits a text into parts: {k: 't', s} plain text, {k: 'm', tex, display} formula, {k: 'mol', code} structure,
// {k: 'code', code, lang, block} program code. a/b: position in the source; src: the source text of the part.
function fxParse(s) {
  s = String(s == null ? '' : s);
  const out = [];
  const text = (x, a) => { if (!x) return; const l = out[out.length - 1]; if (l && l.k === 't') { l.s += x; l.src += x; l.b = a + x.length; } else out.push({ k: 't', s: x, src: x, a, b: a + x.length }); };
  if (!FX_TEST.test(s)) { text(s, 0); return out; }
  const close = (from, end) => { const j = s.indexOf(end, from); return j < 0 ? -1 : j; };
  const brace = from => { // index after the } that matches the { at `from`
    for (let d = 0, j = from; j < s.length; j++) {
      if (s[j] === '\\') { j++; continue; }
      if (s[j] === '{') d++; else if (s[j] === '}' && --d === 0) return j + 1;
    }
    return -1;
  };
  const math = (tex, display) => { const m = tex.trim().match(/^\\smiles\{([^{}]*)\}$/); return m ? { k: 'mol', code: m[1].trim() } : { k: 'm', tex: tex.trim(), display }; };
  let i = 0, plain = 0;
  while (i < s.length) {
    const c = s[i]; let part = null, end = -1;
    if (c === '`') {
      if (s.startsWith('```', i)) {
        const j = close(i + 3, '```');
        if (j > 0) {
          let body = s.slice(i + 3, j), lang = '';
          const m = body.match(/^([\w+#.-]*)[ \t]*\r?\n/);
          if (m) { lang = m[1]; body = body.slice(m[0].length); }
          part = { k: 'code', code: body.replace(/^\s*\n/, '').replace(/\s+$/, ''), lang: lang.toLowerCase(), block: true }; end = j + 3;
        }
      } else {
        const tick = s.startsWith('``', i) ? '``' : '`', j = close(i + tick.length, tick);
        if (j > i + tick.length && s.slice(i, j).indexOf('\n') < 0) { part = { k: 'code', code: s.slice(i + tick.length, j).trim(), lang: '', block: false }; end = j + tick.length; }
      }
    } else if (c === '\\') {
      const n = s[i + 1];
      if (n === '(' || n === '[') {
        const j = close(i + 2, n === '(' ? '\\)' : '\\]');
        if (j > 0) { part = math(s.slice(i + 2, j), n === '['); end = j + 2; }
      } else if (n === '$') { text(s.slice(plain, i), plain); text('$', i); i += 2; plain = i; continue; }
      else {
        const m = s.slice(i, i + 8).match(/^\\(ce|pu|smiles)\{/);
        if (m) {
          const j = brace(i + m[0].length - 1);
          if (j > 0) { part = m[1] === 'smiles' ? { k: 'mol', code: s.slice(i + 8, j - 1).trim() } : { k: 'm', tex: s.slice(i, j), display: false }; end = j; }
        }
      }
    } else if (c === '$' && s[i - 1] !== '\\') {
      if (s[i + 1] === '$') {
        const j = close(i + 2, '$$');
        if (j > i + 2) { part = math(s.slice(i + 2, j), true); end = j + 2; }
      } else if (s[i + 1] && !/\s/.test(s[i + 1])) {
        // Like Pandoc: no space inside the dollars and no digit right after the closing one, so "5 $ and $10" stays text.
        for (let j = s.indexOf('$', i + 1); j > 0; j = s.indexOf('$', j + 1)) {
          if (!/\s/.test(s[j - 1]) && s[j - 1] !== '\\' && !/\d/.test(s[j + 1] || '')) { part = math(s.slice(i + 1, j), false); end = j + 1; break; }
        }
      }
    }
    if (part && ((part.k === 'm' && part.tex) || (part.k === 'mol' && part.code) || (part.k === 'code' && part.code))) {
      text(s.slice(plain, i), plain);
      part.src = s.slice(i, end); part.a = i; part.b = end; out.push(part);
      i = plain = end;
    } else i++;
  }
  text(s.slice(plain), plain);
  return out;
}
function hasFx(s) { return FX_TEST.test(s || '') && fxParse(s).some(p => p.k !== 't'); }
// Plain text for language guessing and text sizes: formulas without their commands, structures as a short placeholder.
function fxText(s) {
  return fxParse(s).map(p => p.k === 't' ? p.s : p.k === 'code' ? (p.block && p.lang === 'abc' ? '♪' : p.code) : p.k === 'mol' ? '⌬⌬⌬⌬⌬⌬⌬⌬⌬⌬⌬⌬⌬⌬⌬⌬⌬⌬⌬⌬' : texPlain(p.tex)).join('');
}
// A formula as plain text for the question list and the text size of the card: \frac{3}{4} -> 3/4, \ce{H2O} -> H₂O.
const TEX_SYM = { cdot: '·', times: '×', div: '÷', pm: '±', le: '≤', leq: '≤', ge: '≥', geq: '≥', neq: '≠', approx: '≈', infty: '∞', to: '→', rightarrow: '→',
  pi: 'π', alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', Delta: 'Δ', lambda: 'λ', mu: 'μ', sigma: 'σ', omega: 'ω', Omega: 'Ω', varphi: 'φ', phi: 'φ', degree: '°', circ: '°' };
const SUP = { 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹', '+': '⁺', '-': '⁻', n: 'ⁿ' };
const SUB = { 0: '₀', 1: '₁', 2: '₂', 3: '₃', 4: '₄', 5: '₅', 6: '₆', 7: '₇', 8: '₈', 9: '₉' };
function texPlain(tex) {
  const ce = tex.match(/^\\(ce|pu)\s*\{([\s\S]*)\}$/);
  if (ce) return ce[2].replace(/([A-Za-z)\]])(\d+)/g, (m, a, d) => a + [...d].map(x => SUB[x]).join('')).replace(/<=>|<->/g, '⇌').replace(/->/g, '→');
  let s = tex, prevS;
  const wrap = x => /^[\w.,·]+$/.test(x) ? x : '(' + x + ')';
  do { prevS = s; s = s.replace(/\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, (m, a, b) => wrap(a) + '/' + wrap(b)).replace(/\\sqrt\s*\{([^{}]*)\}/g, (m, a) => '√' + wrap(a)).replace(/\\(?:text|mathrm|mathbf|operatorname)\s*\{([^{}]*)\}/g, '$1'); } while (s !== prevS);
  s = s.replace(/\^\{?([0-9+\-n])\}?(?![0-9])/g, (m, d) => SUP[d] || m).replace(/_\{?([0-9])\}?/g, (m, d) => SUB[d]);
  s = s.replace(/\\([a-zA-Z]+)/g, (m, w) => TEX_SYM[w] != null ? TEX_SYM[w] : ' ').replace(/\\[,;!: ]/g, ' ').replace(/[{}\\]/g, '').replace(/\s+/g, ' ');
  return s.trim();
}
// Replaces characters inside formulas and code (e.g. the | of a Markdown table or the ; between answer options) by a stand-in.
// noDollar: leaves $ … $ alone (in a table row "5$ | 3$" would look like one).
function fxProtect(s, re, sub, noDollar) {
  let out = '';
  for (const p of fxParse(s)) out += p.k === 't' || (noDollar && /^\$[^$]/.test(p.src)) ? p.src : p.src.replace(re, sub);
  return out;
}

const fxCache = new Map();
function fxCached(key, make) {
  let r = fxCache.get(key);
  if (r === undefined) { if (fxCache.size > 600) fxCache.clear(); r = make(); fxCache.set(key, r); }
  return r;
}
function lib(name, global) { if (!self[global]) VENDOR[name](); return self[global]; }
// German, French and Spanish write a decimal comma: 3,5 in a formula would get a space after the comma.
// Not inside \ce{…}/\pu{…}: mhchem reads 9,81 as a decimal itself, and {,} there turned into "9 ,⁸¹".
function texFor(tex, lang) {
  if (lang === 'en') return tex;
  const fix = x => x.replace(/(\d),(?=\d)/g, '$1{,}');
  let out = '', i = 0;
  const re = /\\(?:ce|pu)\s*\{/g;
  for (let mm; (mm = re.exec(tex));) {
    let d = 1, j = mm.index + mm[0].length;
    for (; j < tex.length && d; j++) { if (tex[j] === '\\') j++; else if (tex[j] === '{') d++; else if (tex[j] === '}') d--; }
    out += fix(tex.slice(i, mm.index)) + tex.slice(mm.index, j); i = j; re.lastIndex = j;
  }
  return out + fix(tex.slice(i));
}
// Inline formulas in display style: fractions and sums as large as on their own line (easier to read on the projector).
function texInline(tex, display) { return display ? tex : '\\displaystyle ' + tex; }
function texHtml(tex, display, lang) {
  return fxCached('m' + (display ? 'D' : 'I') + (lang === 'en' ? 'e' : '') + tex, () => {
    try {
      return { html: lib('katex', 'katex').renderToString(texInline(texFor(tex, lang), display), { displayMode: !!display, throwOnError: true, output: 'html', strict: 'ignore', minRuleThickness: 0.06, maxSize: 25, maxExpand: 500 }) };
    } catch (e) { return { err: String(e && e.message || e).replace(/^KaTeX parse error:\s*/, '') }; }
  });
}
// Structural formulas: carbon, hydrogen and bonds in the text colour, other elements in the usual colours (dark enough for white).
const MOL_INK = '#010203';
const MOL_THEME = { FOREGROUND: MOL_INK, BACKGROUND: '#ffffff', C: MOL_INK, H: MOL_INK, O: '#d0302f', N: '#2456d6', F: '#15803d', CL: '#15803d', BR: '#a5480f',
  I: '#7e22ce', P: '#c2410c', S: '#a16207', B: '#c2410c', SI: '#a5480f' };
function molMarkup(code) {
  return fxCached('s' + code, () => {
    // Valenzstrichformel (01c-valence.js); the plain SmilesDrawer picture only when that cannot read or place the code
    try {
      const v = valenceMarkup(code);
      if (v) return { html: v.svg.replace('<svg ', '<svg class="fx-mol" role="img" aria-label="SMILES ' + code.replace(/[&<>"]/g, ch => '&#' + ch.charCodeAt(0) + ';') + '" style="width:calc(var(--mol) * ' + (v.w / 30).toFixed(3) + ')" '), uid: '' };
    } catch (e) { /* falls back to the picture below */ }
    try {
      const SD = lib('smiles', 'SmilesDrawer'), svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      // H atoms only where the SMILES writes them as atoms ([H], Valenzstrichformel); otherwise stereo centres stay uncluttered.
      const drawer = new SD.SvgDrawer({ scale: 1, bondThickness: 1.7, bondLength: 30, compactDrawing: false, explicitHydrogens: code.indexOf('[H]') >= 0, fontSizeLarge: 13, fontSizeSmall: 8, padding: 4, themes: { kq: MOL_THEME } });
      let err = null;
      SD.parse(code, tree => drawer.draw(tree, svg, 'kq'), e => { err = e || 'SMILES'; });
      const vb = (svg.getAttribute('viewBox') || '').split(/\s+/).map(Number);
      if (err || vb.length !== 4 || !(vb[2] > 0)) return { err: String(err && err.message || err || 'SMILES').slice(0, 160) };
      // Plain attributes instead of the drawer's <style> (it would style every ".element" on the page) and its pixel size.
      const ink = new RegExp(MOL_INK, 'gi');
      svg.querySelectorAll('style').forEach(st => st.remove());
      svg.querySelectorAll('text').forEach(tx => {
        const small = tx.getAttribute('class') === 'sub'; tx.removeAttribute('class');
        tx.setAttribute('font-family', 'Arial, Helvetica, sans-serif'); tx.setAttribute('font-size', small ? '10.7' : '17.3');
      });
      svg.removeAttribute('style'); svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      svg.setAttribute('class', 'fx-mol'); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', 'SMILES ' + code);
      svg.setAttribute('style', 'width:calc(var(--mol) * ' + (vb[2] / 30).toFixed(3) + ')');
      const uid = ((svg.innerHTML.match(/id="([^"-]+)-/) || [])[1]) || '';
      return { html: svg.outerHTML.replace(ink, 'currentColor'), uid };
    } catch (e) { return { err: String(e && e.message || e).slice(0, 160) }; }
  });
}
// Sheet music: a ```abc block (ABC notation, abcjs) drawn as notes. Picture only, no sound. abcjs measures its text, so it draws
// into a hidden box on the page; the SVG is cut to what it drew and sized with --abc like a structure with --mol.
function abcMarkup(code) {
  return fxCached('a' + code, () => {
    const host = h('div', { style: 'position:absolute;left:-10000px;top:0;width:1200px;visibility:hidden', 'aria-hidden': 'true' });
    try {
      document.body.append(host);
      const tunes = lib('abcjs', 'ABCJS').renderAbc(host, code, { paddingtop: 0, paddingbottom: 0, paddingleft: 0, paddingright: 0, foregroundColor: 'currentColor' });
      const svg = host.querySelector('svg'), warn = tunes && tunes[0] && tunes[0].warnings;
      if (warn && warn.length) return { err: String(warn[0]).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').slice(0, 160) };
      const notes = tunes && tunes[0] && tunes[0].lines && tunes[0].lines.some(l => l.staff && l.staff.some(st => st.voices && st.voices.some(v => v.some(e => e.el_type === 'note'))));
      if (!svg || !notes) return { err: 'ABC' };
      const bb = svg.getBBox(), pad = 2;
      svg.querySelectorAll('style').forEach(st => st.remove());
      svg.removeAttribute('width'); svg.removeAttribute('height');
      svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      svg.setAttribute('viewBox', [bb.x - pad, bb.y - pad, bb.width + 2 * pad, bb.height + 2 * pad].map(n => +n.toFixed(2)).join(' '));
      svg.setAttribute('class', 'fx-mol fx-notes'); svg.setAttribute('aria-label', 'Noten');
      svg.setAttribute('style', 'width:calc(var(--abc) * ' + ((bb.width + 2 * pad) / 40).toFixed(3) + ')');
      return { html: svg.outerHTML };
    } catch (e) { return { err: String(e && e.message || e).slice(0, 160) }; }
    finally { host.remove(); }
  });
}
let molSeq = 0;
// highlight.js names; without a name the language is guessed (only shown when the guess is clear).
const CODE_LANGS = { python: 'python', py: 'python', python3: 'python', java: 'java', javascript: 'javascript', js: 'javascript', html: 'xml', xml: 'xml', svg: 'xml',
  css: 'css', sql: 'sql', mysql: 'sql', sqlite: 'sql', c: 'c', h: 'c', cpp: 'cpp', 'c++': 'cpp', arduino: 'cpp', ino: 'cpp', csharp: 'csharp', cs: 'csharp', 'c#': 'csharp', php: 'php' };
function codeHtml(code, lang) {
  return fxCached('c' + lang + '\n' + code, () => {
    try {
      const hl = lib('hljs', 'hljs'), name = CODE_LANGS[lang];
      if (name) return hl.highlight(code, { language: name, ignoreIllegals: true }).value;
      if (!lang) { const r = hl.highlightAuto(code, [...new Set(Object.values(CODE_LANGS))]); if (r.relevance >= 6) return r.value; }
    } catch (e) {}
    return code.replace(/[&<>]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[ch]);
  });
}
// The text with formulas, structures and code laid out, as nodes for h() or replaceChildren(). `lang`: the quiz language.
function fx(s, lang) {
  const parts = fxParse(s);
  if (parts.length === 1 && parts[0].k === 't') return parts[0].s;
  lang = lang || (quiz && quiz.lang) || 'de';
  const frag = document.createDocumentFragment();
  for (const p of parts) {
    if (p.k === 't') { frag.append(p.s); continue; }
    let el;
    if (p.k === 'm') {
      const r = texHtml(p.tex, p.display, lang);
      if (r.err) el = h('span', { class: 'fx-err', title: r.err }, p.src);
      else { el = h('span', { class: 'fx-m' + (p.display ? ' fx-d' : ''), 'data-tex': p.tex }); el.innerHTML = r.html; }
    } else if (p.k === 'mol') {
      const r = molMarkup(p.code);
      if (r.err) el = h('span', { class: 'fx-err', title: r.err }, p.src);
      else { el = h('span', { class: 'fx-s' }); const id = r.uid + 'k' + (++molSeq); el.innerHTML = r.uid ? r.html.split(r.uid).join(id) : r.html; }
    } else if (p.block && p.lang === 'abc') {
      const r = abcMarkup(p.code);
      if (r.err) el = h('span', { class: 'fx-err', title: r.err }, p.src);
      else { el = h('span', { class: 'fx-s fx-abc' }); el.innerHTML = r.html; }
    } else if (p.block) {
      const lines = p.code.replace(/\t/g, '    ').split('\n');
      el = h('span', { class: 'fx-pre', style: '--cols:' + Math.max(16, ...lines.map(l => l.length)) });
      const code = h('code', { class: 'fx-code' }); code.innerHTML = codeHtml(p.code, p.lang); el.append(code);
    } else el = h('code', { class: 'fx-c' }, p.code);
    frag.append(el);
  }
  return frag;
}
function setFx(el, s, lang) { el.replaceChildren(fx(s, lang)); }
// Problems for the editor preview: formulas or structures that cannot be read.
function fxErrors(s, lang) {
  const out = [];
  for (const p of fxParse(s)) {
    const r = p.k === 'm' ? texHtml(p.tex, p.display, lang || (quiz && quiz.lang)) : p.k === 'mol' ? molMarkup(p.code) : p.k === 'code' && p.block && p.lang === 'abc' ? abcMarkup(p.code) : null;
    if (r && r.err) out.push({ src: p.src, err: r.err, mol: p.k === 'mol', notes: p.k === 'code' });
  }
  return out;
}
// A table copied from a chat page (ChatGPT, Claude, …) carries rendered formulas and code: back to the source text.
function fxFromHtml(root) {
  root.querySelectorAll('.katex-display, .katex, math').forEach(el => {
    if (!el.isConnected || (el.parentElement && el.parentElement.closest('.katex-display, .katex, math'))) return;
    const ann = el.querySelector('annotation[encoding="application/x-tex"]');
    if (!ann) return;
    const disp = el.classList.contains('katex-display') || el.getAttribute('display') === 'block';
    el.replaceWith((disp ? '\\[' : '\\(') + ann.textContent.trim() + (disp ? '\\]' : '\\)'));
  });
  root.querySelectorAll('pre').forEach(pre => {
    const code = pre.querySelector('code'), m = code && (code.className || '').match(/language-([\w+#-]+)/);
    pre.replaceWith('```' + (m ? m[1] : '') + '\n' + pre.textContent.replace(/\n$/, '') + '\n```');
  });
  root.querySelectorAll('code').forEach(c => {
    // A code block written into a table cell shows up as inline code with "<br>" in it.
    const x = c.textContent.replace(/<br\s*\/?>/gi, '\n');
    c.replaceWith(x.indexOf('\n') >= 0 ? '```' + x.replace(/\n*$/, '') + '\n```' : '`' + x + '`');
  });
}
// Static copy for the key file on the phone: formulas as MathML (the phone draws them itself, no fonts needed).
function fxStatic(root) {
  root.querySelectorAll('.fx-m[data-tex]').forEach(el => {
    const d = el.classList.contains('fx-d');
    try { el.innerHTML = lib('katex', 'katex').renderToString(texInline(texFor(el.getAttribute('data-tex'), quiz.lang), d), { displayMode: d, output: 'mathml', throwOnError: false, strict: 'ignore' }); } catch (e) {}
  });
}
// A formula wider than its line gets smaller (down to 30 %), so nothing is cut off at the edge of the card or page.
// Line breaks come first: KaTeX may break after = and +; only a part that cannot break is scaled.
function fitFx(root) {
  for (const el of root.querySelectorAll('.fx-m')) {
    el.style.fontSize = '';
    let box = el.parentElement;
    while (box && box !== root && /^inline/.test(getComputedStyle(box).display)) box = box.parentElement;
    if (!box) continue;
    // Measured without the card's zoom animation (rects are scaled, clientWidth is not).
    const cs = getComputedStyle(box), avail = box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const zoom = box.offsetWidth ? box.getBoundingClientRect().width / box.offsetWidth : 1;
    const k = el.querySelector('.katex'), wide = k && zoom > 0 ? Math.max(0, ...Array.from(k.getClientRects(), r => r.width)) / zoom : 0;
    if (avail > 0 && wide > avail + 0.5) el.style.fontSize = Math.max(0.3, Math.floor(avail / wide * 100) / 100) + 'em';
  }
}
