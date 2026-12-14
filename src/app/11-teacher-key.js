// ------------------------------------------------------------ teacher key
// Teacher key: the same entries on screen and on paper. Print uses lines and text colour only (little ink).
// B2 (Dec 2026): while a game runs, the key on screen covers the solutions of open questions (the class may see the screen);
// tapping one shows it, "Alle Lösungen zeigen" shows all. Paper, PDF and the phone file always show everything.
function keyVeiled() { return game.started && !game.ended && !isComplete(); }
function keyEntry(it, r, veil) {
  const tags = [];
  if (it.type === 'mc') tags.push(t('typeMC')); else if (it.type === 'tf') tags.push(t('typeTF'));
  if (isJoker(it.id)) tags.push('★ ' + t('jokerTag', { factor: JOKER_FACTOR }));
  if (game.played[it.id]) tags.push('✓ ' + t('played'));
  const sol = h('div', { class: 'k-sol' }, h('div', { class: 'k-sol-label' }, icon('check'), t('answerLabel')));
  if (it.type === 'mc') {
    const opts = mcOptions(it);
    sol.append(h('ol', { class: 'k-opts' }, opts.map((o, i) => h('li', { class: o.ok ? 'ok' : '' }, h('span', { class: 'k-letter' }, 'ABCD'[i]), h('span', null, fx(o.t))))));
    if (!opts.some(o => o.ok)) sol.append(h('div', { class: 'k-ans' }, '—'));
    if (it.a.trim()) sol.append(h('div', { class: 'k-note' }, fx(it.a)));
  } else if (it.type === 'tf') {
    sol.append(h('div', { class: 'k-ans' }, it.tf === null ? '—' : t(it.tf ? 'trueWord' : 'falseWord')));
    if (it.a.trim()) sol.append(h('div', { class: 'k-note' }, fx(it.a)));
  } else sol.append(h('div', { class: 'k-ans' }, it.a.trim() ? fx(it.a) : '—'));
  if (it.aimg) sol.append(h('img', { src: it.aimg, alt: '' }));
  return h('article', { class: 'k-q' + (game.played[it.id] ? ' played' : '') },
    h('div', { class: 'k-pts' }, String(quiz.points[r])),
    h('div', { class: 'k-body' },
      tags.length ? h('div', { class: 'k-tags' }, tags.join(' · ')) : null,
      h('p', { class: 'k-question' + (it.q.trim() ? '' : ' empty') }, it.q.trim() ? fx(it.q) : '—'),
      it.img ? h('img', { src: it.img, alt: '' }) : null,
      veil && !game.played[it.id] ? veiled(sol) : sol));
}
function veiled(sol) {
  sol.setAttribute('inert', ''); sol.setAttribute('aria-hidden', 'true');
  const box = h('div', { class: 'k-veil' }, sol);
  box.append(h('button', { class: 'k-reveal', onclick: () => unveil(box) }, icon('eye'), t('keyReveal')));
  return box;
}
function unveil(box) { const sol = box.querySelector('.k-sol'); sol.removeAttribute('inert'); sol.removeAttribute('aria-hidden'); box.classList.remove('k-veil'); const b = box.querySelector('.k-reveal'); if (b) b.remove(); }
function buildKeys() {
  const kl = $('keylist'), pr = $('printable'), veil = keyVeiled(); kl.replaceChildren(); pr.replaceChildren();
  const jokerTxt = settings.jokers && game.jokers.length ? tn('jokerKeyInfo', game.jokers.length, { factor: JOKER_FACTOR }) : t('noJokers');
  const date = new Date().toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
  pr.append(h('header', { class: 'k-head' },
    h('div', { class: 'k-brand' }, APP_NAME + ' · ' + t('teacherTitle')),
    h('h1', null, quiz.topic.trim() || t('untitledTopic')),
    h('div', { class: 'k-meta' }, [tn('catsN', quiz.categories.length), tn('questionsN', itemIndex.size), jokerTxt, LANG_NAMES_DE[gameLang()], date].join('  ·  '))));
  quiz.categories.forEach((c, ci) => {
    const head = () => h('h2', { class: 'k-cat' }, h('span', { class: 'k-catno' }, String(ci + 1)), h('span', null, c.name.trim() || '—'));
    const screen = h('section', { class: 'k-section' }, head()), paper = h('section', { class: 'k-section' }, head());
    c.items.forEach((it, r) => { screen.append(keyEntry(it, r, veil)); paper.append(keyEntry(it, r)); });
    kl.append(screen); pr.append(paper);
  });
  const all = $('revealAllBtn'); all.classList.toggle('hidden', !kl.querySelector('.k-veil'));
  $('teacherHintText').textContent = all.classList.contains('hidden') ? t('teacherHint') : t('teacherHintVeiled');
}
function unveilAll() { $('keylist').querySelectorAll('.k-veil').forEach(unveil); $('revealAllBtn').classList.add('hidden'); $('teacherHintText').textContent = t('teacherHint'); }
// The key as a file for the teacher's phone (AirDrop, mail, messages): answers in hand while the projector shows the game.
// Plain HTML without scripts and with the paper layout, so it also opens in the Files preview on an iPhone.
const KEY_FILE_CSS = ':root{color-scheme:only light}body{margin:0;background:#fff;color:#000;-webkit-text-size-adjust:100%}' +
  '#printable{display:block;max-width:760px;margin:0 auto;padding:18px max(16px,env(safe-area-inset-left)) 40px;font-family:-apple-system,system-ui,"Segoe UI",Roboto,Arial,sans-serif}' +
  'math{font-family:"STIX Two Math","Cambria Math",math;font-size:1.12em}' +
  '@media(max-width:480px){#printable .k-opts{grid-template-columns:1fr}#printable .k-q{grid-template-columns:1.25cm minmax(0,1fr)}}';
function keyCss(file) {
  // Screen styles of the key entries, icons, formulas and code, plus the print layout of #printable (without its @media print wrapper).
  // The file for the phone shows formulas as MathML and needs no KaTeX styles.
  const own = file ? /(^|[\s,])\.(k-|ico\b|fx-)/ : /(^|[\s,])\.(k-|ico\b|fx-|katex)/, out = [];
  const walk = (rules, print) => {
    for (const r of rules) {
      if (r.cssRules && r.media) { walk(r.cssRules, /\bprint\b/.test(r.media.mediaText)); continue; }
      const sel = r.selectorText || '';
      if (print ? sel.indexOf('#printable') >= 0 : sel === ':root' || own.test(sel)) out.push(r.cssText);
    }
  };
  for (const sheet of document.styleSheets) { try { walk(sheet.cssRules, false); } catch (e) {} }
  return out.join('\n');
}
function keyFileCss() { return keyCss(true) + '\n' + KEY_FILE_CSS; }
function shareKey() {
  buildKeys();
  const title = (quiz.topic.trim() || t('untitledTopic')) + ' – ' + t('answerLabel');
  const copy = $('printable').cloneNode(true); fxStatic(copy);
  const html = '<!doctype html>\n<html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<meta name="color-scheme" content="only light"><meta name="darkreader-lock">' +
    h('title', null, title).outerHTML + '<style>' + keyFileCss() + '</style></head><body><div id="printable">' + copy.innerHTML + '</div></body></html>\n';
  const name = safeFileName('Klassenquiz - ' + t('answerLabel') + ' - ' + quizName(quiz)) + '.html';
  shareFile(html, name, 'text/html', t('keySaved', { name }));
}


// Printing from the Home Screen app: iOS ignores window.print() there (also inside frames). Instead "Drucken" makes an A4 PDF
// of the paper layout and opens the share sheet, which offers "Drucken" and "In Dateien sichern". Safari and computers print as before.
function printBlocked() {
  if (!isIOS()) return false;
  try { return navigator.standalone === true || matchMedia('(display-mode: standalone)').matches; } catch (e) { return false; }
}
// A4 and the @page margins (1.4 cm / 1.5 cm) in CSS px.
const PAPER = { w: 793.7, h: 1122.52, mx: 56.69, my: 52.91 };
// Lays out #printable with the print styles in a hidden shadow root, collects what to draw (text, lines, images, icons)
// and paints page by page into one canvas. Breaks fall between entries, never inside one that fits on a page.
async function keyPages(scale, each) {
  const W = PAPER.w - 2 * PAPER.mx, H = PAPER.h - 2 * PAPER.my;
  const host = h('div', { style: 'position:absolute;left:-20000px;top:0;visibility:hidden;pointer-events:none', 'aria-hidden': 'true' });
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = '<style>' + keyCss().replace(/:root\b/g, ':host') + '\n*{box-sizing:border-box}#printable{width:' + W + 'px;margin:0;padding:0}</style><div id="printable">' + $('printable').innerHTML + '</div>';
  document.body.append(host);
  try {
    const pr = root.getElementById('printable');
    void pr.offsetHeight;
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
    fitFx(pr);
    await Promise.all(Array.from(pr.querySelectorAll('img'), im => (im.decode ? im.decode() : Promise.resolve()).catch(() => {})));
    const { ops, units, height } = keyDrawOps(pr);
    await Promise.all(ops.filter(o => o.k === 'mol').map(molImage));
    if (document.fonts && document.fonts.load) await Promise.all([...new Set(ops.filter(o => o.k === 't').map(o => o.font))].map(f => document.fonts.load(f).catch(() => {})));
    const starts = pageStarts(ops, units, H);
    const cv = document.createElement('canvas'); cv.width = Math.round(PAPER.w * scale); cv.height = Math.round(PAPER.h * scale);
    const ctx = cv.getContext('2d'), out = [];
    for (let i = 0; i < starts.length; i++) {
      const top = starts[i], end = i + 1 < starts.length ? starts[i + 1] : height;
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.setTransform(scale, 0, 0, scale, scale * PAPER.mx, scale * (PAPER.my - top));
      ctx.save(); ctx.beginPath(); ctx.rect(-PAPER.mx, top, PAPER.w, end - top); ctx.clip();
      ops.forEach(o => { if (o.y < end && o.y + o.h > top) drawOp(ctx, o); });
      ctx.restore();
      out.push(await each(cv, i));
      await new Promise(r => setTimeout(r, 0));
    }
    cv.width = cv.height = 0;
    return out;
  } finally { host.remove(); }
}
function keyDrawOps(pr) {
  const base = pr.getBoundingClientRect(), ops = [], units = [];
  const box = el => { const r = el.getBoundingClientRect(); return { x: r.left - base.left, y: r.top - base.top, w: r.width, h: r.height }; };
  const visible = c => c && !/^(transparent|rgba\(.*,\s*0\))$/.test(c);
  for (const el of [pr, ...pr.querySelectorAll('*')]) {
    const tag = el.tagName.toLowerCase();
    if (tag !== 'svg' && el.closest('svg')) continue;
    const cs = getComputedStyle(el), b = box(el);
    if (!b.w || !b.h || cs.display === 'none') continue;
    const r = parseFloat(cs.borderTopLeftRadius) || 0;
    if (tag === 'svg') {
      // Structural formulas become a picture; formula parts (root signs, arrows) are filled shapes, clipped like on screen.
      if (el.classList.contains('fx-mol')) ops.push(Object.assign({ k: 'mol', el, color: cs.color }, b));
      else if (el.closest('.katex')) {
        const clip = { x: b.x, y: b.y, w: b.w, h: b.h };
        for (let p = el.parentElement; p && p !== pr; p = p.parentElement) {
          if (getComputedStyle(p).overflowX === 'visible') { if (p.classList.contains('katex')) break; continue; }
          const q = box(p), x0 = Math.max(clip.x, q.x), y0 = Math.max(clip.y, q.y);
          clip.w = Math.max(0, Math.min(clip.x + clip.w, q.x + q.w) - x0); clip.h = Math.max(0, Math.min(clip.y + clip.h, q.y + q.h) - y0); clip.x = x0; clip.y = y0;
        }
        ops.push(Object.assign({ k: 'kx', el, color: cs.color, clip }, b));
      } else ops.push(Object.assign({ k: 'icon', el, color: cs.color, lw: parseFloat(cs.strokeWidth) || 2 }, b));
      continue;
    }
    if (tag === 'img') { ops.push(Object.assign({ k: 'img', el, r }, b)); continue; }
    if (visible(cs.backgroundColor)) ops.push(Object.assign({ k: 'fill', color: cs.backgroundColor, r }, b));
    const sides = ['Top', 'Right', 'Bottom', 'Left'].map(s => ({ s, w: cs['border' + s + 'Style'] === 'none' ? 0 : parseFloat(cs['border' + s + 'Width']) || 0, c: cs['border' + s + 'Color'] }));
    if (sides.every(d => d.w > 0 && d.w === sides[0].w && d.c === sides[0].c)) ops.push(Object.assign({ k: 'stroke', color: sides[0].c, lw: sides[0].w, r }, b));
    else sides.forEach(d => {
      if (!d.w || !visible(d.c)) return;
      const x = d.s === 'Right' ? b.x + b.w - d.w : b.x, y = d.s === 'Bottom' ? b.y + b.h - d.w : b.y;
      ops.push({ k: 'fill', color: d.c, r: 0, x, y, w: d.s === 'Top' || d.s === 'Bottom' ? b.w : d.w, h: d.s === 'Left' || d.s === 'Right' ? b.h : d.w });
    });
    // Page break units: the header, each category title (kept with the entry after it) and each entry.
    if (el.matches('.k-head,.k-cat,.k-q')) units.push({ y: b.y, bottom: b.y + b.h, keep: el.classList.contains('k-cat') });
  }
  // Text, one grapheme at a time at the position the browser laid it out (keeps wrapping, letter spacing and fallback fonts).
  const seg = typeof Intl === 'object' && Intl.Segmenter ? new Intl.Segmenter() : null;
  const walker = document.createTreeWalker(pr, NodeFilter.SHOW_TEXT), range = document.createRange();
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const el = n.parentElement; if (!el || el.closest('svg')) continue;
    // Canvas fonts take full hundreds; 750/850 use the next bolder face, as on screen (Inter has 400/700/800/900).
    const cs = getComputedStyle(el), wt = parseFloat(cs.fontWeight) || 400, up = cs.textTransform === 'uppercase';
    const font = [cs.fontStyle, wt > 500 ? Math.ceil(wt / 100) * 100 : Math.round(wt / 100) * 100, cs.fontSize, cs.fontFamily].join(' ');
    const parts = seg ? Array.from(seg.segment(n.data), s => [s.index, s.segment]) : (() => { let i = 0; return Array.from(n.data, c => { const p = [i, c]; i += c.length; return p; }); })();
    for (const [i, g] of parts) {
      if (!g.trim()) continue;
      range.setStart(n, i); range.setEnd(n, i + g.length);
      const r = range.getClientRects()[0]; if (!r || !r.height) continue;
      ops.push({ k: 't', t: up ? g.toUpperCase() : g, font, color: cs.color, x: r.left - base.left, y: r.top - base.top, w: r.width, h: r.height });
    }
  }
  units.sort((a, b) => a.y - b.y);
  return { ops, units, height: pr.getBoundingClientRect().height };
}
function pageStarts(ops, units, H) {
  // A category title stays with the entry after it.
  const blocks = [];
  for (const u of units) {
    const prev = blocks[blocks.length - 1];
    if (prev && (prev.keep || u.y < prev.bottom - 0.5)) { prev.bottom = Math.max(prev.bottom, u.bottom); prev.keep = u.keep; }
    else blocks.push(Object.assign({}, u));
  }
  const lines = ops.filter(o => o.k === 't' || o.k === 'img');
  const starts = [0]; let top = 0;
  for (const b of blocks) {
    while (b.bottom - top > H + 0.5) {
      if (b.y > top + 1 && b.bottom - b.y <= H) { top = b.y; starts.push(top); break; }
      // Taller than a page: cut above the lowest line that still fits, so that no line is split.
      const band = lines.filter(o => o.y < top + H && o.y + o.h > top);
      const cands = [...new Set(band.map(o => o.y))].filter(y => y > top + 1 && y <= top + H && !band.some(o => o.y < y - 0.5 && o.y + o.h > y + 0.5));
      top = cands.length ? Math.max(...cands) : top + H; starts.push(top);
    }
  }
  return starts;
}
function roundPath(ctx, x, y, w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
const fontAscent = {};
// A structural formula as an image for the PDF: the SVG with its colour filled in, at three times the size for sharp lines.
function molImage(o) {
  const c = o.el.cloneNode(true);
  c.removeAttribute('style'); c.setAttribute('width', Math.round(o.w * 3)); c.setAttribute('height', Math.round(o.h * 3));
  const src = new XMLSerializer().serializeToString(c).replace(/currentColor/g, o.color);
  const img = new Image();
  return new Promise(res => { img.onload = img.onerror = () => res(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(src); }).then(() => { o.img = img; });
}
function drawOp(ctx, o) {
  if (o.k === 'fill') { ctx.fillStyle = o.color; roundPath(ctx, o.x, o.y, o.w, o.h, o.r); ctx.fill(); }
  else if (o.k === 'stroke') { ctx.strokeStyle = o.color; ctx.lineWidth = o.lw; roundPath(ctx, o.x + o.lw / 2, o.y + o.lw / 2, o.w - o.lw, o.h - o.lw, o.r - o.lw / 2); ctx.stroke(); }
  else if (o.k === 't') {
    ctx.font = o.font; ctx.fillStyle = o.color;
    let a = fontAscent[o.font];
    if (!a) { const m = ctx.measureText('Hg'); a = fontAscent[o.font] = m.fontBoundingBoxAscent ? [m.fontBoundingBoxAscent, m.fontBoundingBoxDescent] : null; }
    ctx.fillText(o.t, o.x, a ? o.y + (o.h - a[0] - a[1]) / 2 + a[0] : o.y + o.h * 0.8);
  } else if (o.k === 'img') {
    ctx.save(); roundPath(ctx, o.x, o.y, o.w, o.h, o.r); ctx.clip();
    try { ctx.drawImage(o.el, o.x, o.y, o.w, o.h); } catch (e) {}
    ctx.restore();
  } else if (o.k === 'mol') {
    try { if (o.img && o.img.naturalWidth) ctx.drawImage(o.img, o.x, o.y, o.w, o.h); } catch (e) {}
  } else if (o.k === 'kx') {
    const vb = (o.el.getAttribute('viewBox') || '0 0 ' + o.w + ' ' + o.h).split(/[\s,]+/).map(Number);
    const par = (o.el.getAttribute('preserveAspectRatio') || 'xMidYMid meet').split(/\s+/);
    let sx = o.w / vb[2], sy = o.h / vb[3];
    if (par[0] !== 'none') sx = sy = par[1] === 'slice' ? Math.max(sx, sy) : Math.min(sx, sy);
    const off = (a, free) => /Max/.test(a) ? free : /Mid/.test(a) ? free / 2 : 0;
    ctx.save(); ctx.beginPath(); ctx.rect(o.clip.x, o.clip.y, o.clip.w, o.clip.h); ctx.clip();
    ctx.translate(o.x + off((par[0] || '').slice(0, 4), o.w - vb[2] * sx), o.y + off((par[0] || '').slice(4), o.h - vb[3] * sy));
    ctx.scale(sx, sy); ctx.translate(-vb[0], -vb[1]);
    ctx.fillStyle = ctx.strokeStyle = o.color;
    o.el.querySelectorAll('path').forEach(p => ctx.fill(new Path2D(p.getAttribute('d') || '')));
    o.el.querySelectorAll('line').forEach(l => {
      const g = n => parseFloat(l.getAttribute(n)) || 0;
      ctx.lineWidth = g('stroke-width') || 1; ctx.beginPath(); ctx.moveTo(g('x1'), g('y1')); ctx.lineTo(g('x2'), g('y2')); ctx.stroke();
    });
    ctx.restore();
  } else if (o.k === 'icon') {
    const vb = (o.el.getAttribute('viewBox') || '0 0 24 24').split(/[\s,]+/).map(Number);
    ctx.save(); ctx.translate(o.x, o.y); ctx.scale(o.w / vb[2], o.h / vb[3]); ctx.translate(-vb[0], -vb[1]);
    ctx.strokeStyle = o.color; ctx.lineWidth = o.lw; ctx.lineCap = ctx.lineJoin = 'round';
    o.el.querySelectorAll('path,polyline,polygon,line,circle').forEach(s => {
      const g = n => parseFloat(s.getAttribute(n)) || 0, tag = s.tagName.toLowerCase();
      let p;
      if (tag === 'path') p = new Path2D(s.getAttribute('d') || '');
      else if (tag === 'line') p = new Path2D('M' + g('x1') + ' ' + g('y1') + 'L' + g('x2') + ' ' + g('y2'));
      else if (tag === 'circle') { p = new Path2D(); p.arc(g('cx'), g('cy'), g('r'), 0, Math.PI * 2); }
      else p = new Path2D('M' + (s.getAttribute('points') || '').trim() + (tag === 'polygon' ? 'Z' : ''));
      ctx.stroke(p);
    });
    ctx.restore();
  }
}
// One page image per PDF page: lossless (Flate) where the browser can compress, otherwise JPEG.
async function encodePage(cv) {
  const w = cv.width, h = cv.height;
  if (typeof CompressionStream === 'function') {
    const d = cv.getContext('2d').getImageData(0, 0, w, h).data, rgb = new Uint8Array(w * h * 3);
    for (let i = 0, j = 0; i < d.length; i += 4, j += 3) { rgb[j] = d[i]; rgb[j + 1] = d[i + 1]; rgb[j + 2] = d[i + 2]; }
    const data = new Uint8Array(await new Response(new Blob([rgb]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
    return { w, h, filter: 'FlateDecode', data };
  }
  const bin = atob(cv.toDataURL('image/jpeg', 0.92).split(',')[1]), data = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) data[i] = bin.charCodeAt(i);
  return { w, h, filter: 'DCTDecode', data };
}
function buildPdf(pages, title) {
  const enc = new TextEncoder(), parts = [], offs = []; let len = 0;
  const put = x => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); len += b.length; };
  const obj = (n, body, stream) => { offs[n] = len; put(n + ' 0 obj\n' + body); if (stream) { put('\nstream\n'); put(stream); put('\nendstream'); } put('\nendobj\n'); };
  const PW = 595.28, PH = 841.89, n = pages.length, size = 4 + 3 * n;
  const text = s => '<FEFF' + Array.from({ length: s.length }, (_, i) => s.charCodeAt(i).toString(16).padStart(4, '0')).join('') + '>';
  put('%PDF-1.4\n%âãÏÓ\n');
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, '<< /Type /Pages /Count ' + n + ' /Kids [' + pages.map((_, i) => (4 + 3 * i) + ' 0 R').join(' ') + '] >>');
  obj(3, '<< /Title ' + text(title) + ' /Producer ' + text(APP_NAME) + ' >>');
  pages.forEach((p, i) => {
    const o = 4 + 3 * i, c = enc.encode('q ' + PW + ' 0 0 ' + PH + ' 0 0 cm /P Do Q');
    obj(o, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + PW + ' ' + PH + '] /Resources << /XObject << /P ' + (o + 2) + ' 0 R >> >> /Contents ' + (o + 1) + ' 0 R >>');
    obj(o + 1, '<< /Length ' + c.length + ' >>', c);
    obj(o + 2, '<< /Type /XObject /Subtype /Image /Width ' + p.w + ' /Height ' + p.h + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /' + p.filter + ' /Length ' + p.data.length + ' >>', p.data);
  });
  const xref = len;
  put('xref\n0 ' + size + '\n0000000000 65535 f \n' + offs.slice(1).map(x => String(x).padStart(10, '0') + ' 00000 n \n').join('') +
    'trailer\n<< /Size ' + size + ' /Root 1 0 R /Info 3 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
  return new Blob(parts, { type: 'application/pdf' });
}
// The PDF is made when the key opens, so that a tap on "Drucken" can open the share sheet right away (iOS only allows that directly after a tap).
let keyPdf = null;
function prepareKeyPdf() {
  const src = $('printable').innerHTML;
  if (keyPdf && keyPdf.src === src && !keyPdf.error) return keyPdf;
  const job = keyPdf = { src, file: null, error: null };
  const title = (quiz.topic.trim() || t('untitledTopic')) + ' – ' + t('answerLabel');
  const name = safeFileName('Klassenquiz - ' + t('answerLabel') + ' - ' + quizName(quiz)) + '.pdf';
  job.promise = keyPages(2.5, encodePage)
    .then(pages => { job.file = new File([buildPdf(pages, title)], name, { type: 'application/pdf' }); })
    .catch(e => { job.error = e || new Error('pdf'); });
  return job;
}
function openTeacherKey() {
  buildKeys(); show($('teacherOverlay')); fitFx($('keylist'));
  if (printBlocked()) setTimeout(() => { if ($('teacherOverlay').classList.contains('active')) prepareKeyPdf(); }, 450);
}
function sharePdf(file, late) {
  if (!(navigator.canShare && navigator.share && navigator.canShare({ files: [file] }))) { shareFile(file, file.name, 'application/pdf', t('keySaved', { name: file.name })); return; }
  toast(t('printShareHint'), 6000);
  navigator.share({ files: [file] }).catch(e => { if (late && e && e.name === 'NotAllowedError') toast(t('printTapAgain'), 6000); });
}
function printKey() {
  if (!printBlocked()) { window.print(); return; }
  const job = prepareKeyPdf();
  if (job.file) { sharePdf(job.file); return; }
  toast(t('printPreparing'), 15000);
  job.promise.then(() => { if (job.file) sharePdf(job.file, true); else toast(t('printFailed'), 7000); });
}
