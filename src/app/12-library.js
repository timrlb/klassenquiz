// ------------------------------------------------------- quiz library ops
function activate(id) {
  flush();
  store.activeId = id; quiz = quizzes[id];
  if (!games[id]) games[id] = newGame(quiz);
  game = games[id]; ensureTurn(game); reindex(); ensureJokers(quiz, game); puFitMode(game);
  hideSnack(); stopShows();
  markMeta(); markGame(); closeQuestion(); hideResults(); shownScores.clear(); renderAll(); resetLead();
}
function addQuiz(q, atIndex) {
  quizzes[q.id] = q; games[q.id] = newGame(q, game ? game.teams.map(tm => ({ id: tm.id, name: tm.name, adjust: 0 })) : null);
  if (atIndex == null) store.order.push(q.id); else store.order.splice(atIndex, 0, q.id);
  markQuiz(q.id); markGame(q.id); activate(q.id);
}
function duplicateQuiz(id) {
  const src = quizzes[id]; const copy = sanitizeQuiz(clone(src), { newIds: true });
  copy.topic = quizName(src) + ' ' + t('copySuffix');
  addQuiz(copy, store.order.indexOf(id) + 1); drawer.refresh(); toast(t('duplicated'));
}
async function deleteQuiz(id) {
  const q = quizzes[id];
  if (!(await uiConfirm(t('deleteQuizConfirm', { title: quizName(q) }), { title: t('deleteQuiz'), ok: t('delete'), danger: true }))) return;
  store.order = store.order.filter(x => x !== id); delete quizzes[id]; delete games[id];
  dirty.add('quiz:' + id); dirty.add('game:' + id);
  if (!store.order.length) { const nq = makeQuiz(''); quizzes[nq.id] = nq; games[nq.id] = newGame(nq); store.order.push(nq.id); markQuiz(nq.id); markGame(nq.id); }
  if (store.activeId === id || !quizzes[store.activeId]) activate(sortedQuizIds()[0]); else markMeta();
  drawer.refresh(); toast(t('quizDeleted'));
}
// "Meine Quizze" is always sorted (Tim, Dec 2026): by game language (de, en, fr, es), then by grade from low to high, then by
// title. The grade is read from the title, e.g. "(Englisch 7)", "Klasse 8", "8. Klasse", "Year 8", "K2"; no grade: last.
const UPPER_GRADES = { ef: 11, e1: 11, e2: 11.5, k1: 12, q1: 12, j1: 12, k2: 13, q2: 13, j2: 13 };
function quizGrade(topic) {
  const s = String(topic || '');
  let m = s.match(/\b(?:klassen?(?:stufe)?|kl\.|jahrgang(?:sstufe)?|jgst\.?|jg\.|stufe|schuljahr|year|grade|class|classe|curso)\s*(\d{1,2})(?![\d.,])/i)
    || s.match(/(?:^|[\s(])(\d{1,2})\.\s*(?:klasse|jahrgang|schuljahr)/i);
  if (m && +m[1] >= 1 && +m[1] <= 13) return +m[1];
  m = s.match(/\b(EF|E[12]|[KQJ][12])\b/i);
  if (m) return UPPER_GRADES[m[1].toLowerCase()];
  // Otherwise a number in brackets: "(Deutsch 6)", "(7a)", "(5/6)".
  for (const g of s.match(/\([^)]*\)/g) || []) {
    const n = g.match(/(?:^|[^\d.,])(\d{1,2})(?:[a-z]?\b|\/)(?![\d.,])/i);
    if (n && +n[1] >= 1 && +n[1] <= 13) return +n[1];
  }
  return null;
}
function sortedQuizIds() {
  return store.order.map((id, i) => { const q = quizzes[id], g = quizGrade(q.topic); return { id, i, l: Math.max(0, LANGS.indexOf(q.lang)), g: g == null ? Infinity : g, name: quizName(q) }; })
    .sort((a, b) => a.l - b.l || a.g - b.g || a.name.localeCompare(b.name, 'de', { numeric: true, sensitivity: 'base' }) || a.i - b.i)
    .map(k => k.id);
}
function afterStructureChange() {
  reindex(); ensureJokers(quiz, game, true); markQuiz(); markGame(); renderBoard(); drawer.refresh();
}

// ----------------------------------------------------- export & import
function safeFileName(s) {
  let out;
  try { out = s.replace(new RegExp('[^\\p{L}\\p{N} ._-]+', 'gu'), ' '); } catch (e) { out = s.replace(/[^A-Za-z0-9À-ɏ ._-]+/g, ' '); }
  return out.replace(/\s+/g, ' ').trim().slice(0, 80) || 'Quiz';
}
// Started as a Home Screen app (or installed app): already full screen, no browser bar.
function isAppMode() { try { return navigator.standalone === true || matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches; } catch (e) { return false; } }
function isIOS() { return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }
function exportQuiz(q) {
  const data = { app: 'classroom-quiz', format: 2, exported: new Date().toISOString(), quiz: { topic: q.topic, lang: q.lang, points: q.points, categories: q.categories.map(c => ({ name: c.name, items: c.items.map(it => ({ q: it.q, a: it.a, ex: it.ex || undefined, img: it.img || undefined, aimg: it.aimg || undefined, type: it.type !== 'open' ? it.type : undefined, opts: it.type === 'mc' ? it.opts : undefined, tf: it.type === 'tf' ? it.tf : undefined })) })) } };
  const json = JSON.stringify(data, null, 1);
  const name = safeFileName('Klassenquiz - ' + quizName(q)) + '.json';
  shareFile(json, name, 'application/json', t('exported', { name }));
}
// iPad/iPhone: share sheet (AirDrop, Files, mail). Elsewhere a download with a short confirmation.
function shareFile(content, name, type, done) {
  const blob = new Blob([content], { type });
  if (isIOS() && navigator.canShare && navigator.share && typeof File === 'function') {
    try {
      const file = new File([blob], name, { type });
      if (navigator.canShare({ files: [file] })) { navigator.share({ files: [file] }).catch(() => {}); return; }
    } catch (e) {}
  }
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: name, style: 'display:none' }); document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  if (done) toast(done, 4000);
}
function importFile(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onerror = () => uiAlert(t('importInvalid'));
  reader.onload = () => {
    const text = String(reader.result || '');
    if (/\.(csv|tsv|txt)$/i.test(file.name) || !/^\s*[[{]/.test(text)) {
      const parsed = parseTable(text);
      if (!parsed || !parsed.count) { uiAlert(t('importInvalid')); return; }
      createFromTable(parsed, { topic: file.name.replace(/\.[^.]*$/, '').replace(/^klassenquiz\s*-\s*/i, '') });
      return;
    }
    let data; try { data = JSON.parse(text); } catch (e) { uiAlert(t('importInvalid')); return; }
    const raw = data && data.quiz ? data.quiz : data;
    const q = sanitizeQuiz(raw, { newIds: true });
    if (!q) { uiAlert(t('importInvalid')); return; }
    addQuiz(q); drawer.open('quizzes'); toast(t('imported', { title: quizName(q) }), 3500);
  };
  reader.readAsText(file);
}

// -------------------------------------------------------- table import
function parseDelimited(text, delim) {
  const rows = []; let row = [], field = '', i = 0, inQ = false;
  while (i < text.length) {
    const ch = text[i];
    if (inQ) {
      if (ch === '"') { if (text[i + 1] === '"') { field += '"'; i += 2; continue; } inQ = false; i++; continue; }
      field += ch; i++; continue;
    }
    if (ch === '"' && field.trim() === '') { inQ = true; field = ''; i++; continue; }
    if (ch === delim) { row.push(field); field = ''; i++; continue; }
    if (ch === '\n') { row.push(field); rows.push(row); row = []; field = ''; i++; continue; }
    if (ch === '\r') { i++; continue; }
    field += ch; i++;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows;
}
const HTML_ENT = { lt: '<', gt: '>', amp: '&', quot: '"', nbsp: ' ', '#39': "'" };
function parseMarkdown(text) {
  const rows = [];
  text.split(/\r?\n/).forEach(line => {
    let l = line.trim(); if (!l || l.indexOf('|') < 0) return;
    l = fxProtect(l.replace(/\\\|/g, '\u0001'), /\|/g, '\u0001', true);
    if (l[0] === '|') l = l.slice(1);
    if (l[l.length - 1] === '|') l = l.slice(0, -1);
    const cells = l.split('|').map(c => c.replace(/\u0001/g, '|').trim());
    if (cells.every(c => /^:?-{2,}:?$/.test(c) || c === '')) return;
    rows.push(cells.map(c => c.replace(/<br\s*\/?>/gi, '\n').replace(/&(lt|gt|amp|quot|nbsp|#39);/g, (m, e) => HTML_ENT[e]).replace(/^\*\*([\s\S]*)\*\*$/, '$1').replace(/^__([\s\S]*)__$/, '$1')));
  });
  return rows;
}
const HEADER_WORDS = {
  cat: ['kategorie', 'category', 'catégorie', 'categorie', 'categoría', 'categoria', 'thema', 'topic', 'thème', 'tema', 'rubrik'],
  pts: ['punkte', 'punktzahl', 'punktwert', 'wert', 'points', 'point', 'pts', 'value', 'score', 'puntos', 'puntuación', 'puntuacion', 'valor', 'valeur'],
  q: ['frage', 'fragen', 'question', 'questions', 'pregunta', 'preguntas', 'aufgabe'],
  a: ['antwort', 'antworten', 'musterantwort', 'lösung', 'loesung', 'answer', 'answers', 'solution', 'réponse', 'reponse', 'respuesta', 'solución', 'solucion'],
  type: ['typ', 'type', 'tipo', 'fragetyp', 'art'],
  ex: ['erklärung', 'erklaerung', 'erläuterung', 'begründung', 'warum', 'explanation', 'why', 'explication', 'pourquoi', 'explicación', 'explicacion', 'por qué', 'porqué']
};
const TYPE_WORDS = {
  open: ['offen', 'open', 'ouverte', 'ouvert', 'abierta', 'abierto', 'frei', 'text'],
  mc: ['mc', 'multiple choice', 'multiple-choice', 'multiplechoice', 'auswahl', 'qcm', 'choix multiple', 'opción múltiple', 'opcion multiple', 'om'],
  tf: ['wf', 'tf', 'vf', 'rf', 'w/f', 't/f', 'v/f', 'r/f', 'wahr/falsch', 'wahr-falsch', 'richtig/falsch', 'true/false', 'true-false', 'vrai/faux', 'vrai-faux', 'verdadero/falso', 'verdadero-falso']
};
function normType(tok) { const x = String(tok || '').trim().toLowerCase(); for (const k in TYPE_WORDS) if (TYPE_WORDS[k].includes(x)) return k; return null; }
// The explanation column (A3) goes to `ex` of an open question and to `a` of the other types (see itemExpl).
function parseAnswer(tok, q, a, ex) {
  const it = parseAnswerOnly(tok, q, a); ex = ex || '';
  if (it.type === 'open') it.ex = ex;
  else if (ex) it.a = it.a ? it.a + '\n' + ex : ex;
  return it;
}
function parseAnswerOnly(tok, q, a) {
  let type = normType(tok);
  // Options are split at ";", but not inside formulas or code (\; is a LaTeX space, code ends lines with ;).
  const parts = fxProtect(a.replace(/\\;/g, '\u0003'), /;/g, '\u0002').split(/\s*;\s*/).map(p => p.replace(/\u0002/g, ';').replace(/\u0003/g, '\\;')).filter(Boolean), marked = parts.some(p => /^\*/.test(p));
  const low = a.trim().toLowerCase().replace(/[.!]$/, '');
  if (!type) type = parts.length >= 2 && marked ? 'mc' : ['wahr', 'falsch', 'true', 'false', 'vrai', 'faux', 'verdadero', 'falso'].includes(low) ? 'tf' : 'open';
  if (type === 'mc') return { q, a: '', type, opts: parts.slice(0, 4).map(p => ({ t: p.replace(/^\*+\s*/, '').trim(), ok: /^\*/.test(p) })), tf: null };
  if (type === 'tf') { const tf = TRUE_WORDS.includes(low) ? true : FALSE_WORDS.includes(low) ? false : null; return { q, a: tf === null ? a : '', type, opts: [], tf }; }
  return { q, a, type: 'open', opts: [], tf: null };
}
function parseTable(text) {
  if (!text || !text.trim()) return null;
  text = text.replace(/ /g, ' ');
  let rows;
  const lines = text.split(/\r?\n/).filter(l => l.trim());
  if (text.indexOf('\t') >= 0) rows = parseDelimited(text, '\t');
  else if (lines.filter(l => (l.match(/\|/g) || []).length >= 2).length >= Math.max(1, lines.length * 0.6)) rows = parseMarkdown(text);
  else if ((lines[0] || '').indexOf(';') >= 0) rows = parseDelimited(text, ';');
  else rows = parseDelimited(text, ',');
  rows = rows.filter(r => r.some(c => String(c).trim()));
  if (!rows.length) return null;
  let map = { cat: 0, pts: 1, q: 2, a: 3, type: -1, ex: 4 }, start = 0;
  const head = rows[0].map(c => String(c).trim().toLowerCase().replace(/[*_:]/g, ''));
  const found = {};
  Object.keys(HEADER_WORDS).forEach(k => { const i = head.findIndex(c => HEADER_WORDS[k].includes(c)); if (i >= 0) found[k] = i; });
  if (Object.keys(found).length >= 2) { map = Object.assign(map, { ex: -1 }, found); start = 1; }
  else {
    const typed = rows.filter(r => r.length >= 5 && normType(r[2])).length;
    if (typed >= Math.max(1, rows.length * 0.5)) map = { cat: 0, pts: 1, type: 2, q: 3, a: 4, ex: 5 };
  }
  const cats = [], catByName = new Map(); let skipped = 0, dupes = 0;
  for (let i = start; i < rows.length; i++) {
    const r = rows[i]; const cat = String(r[map.cat] || '').trim(); const m = String(r[map.pts] || '').replace(/[.\s]/g, '').match(/\d+/);
    const pts = m ? parseInt(m[0], 10) : NaN;
    if (!cat || !Number.isSafeInteger(pts) || pts <= 0 || pts > MAX_POINTS) { skipped++; continue; }
    let c = catByName.get(cat); if (!c) { c = { name: cat.slice(0, 120), byPts: new Map() }; catByName.set(cat, c); cats.push(c); }
    if (c.byPts.has(pts)) dupes++;
    c.byPts.set(pts, parseAnswer(map.type >= 0 ? r[map.type] : '', String(r[map.q] || '').trim(), String(r[map.a] || '').trim(), map.ex >= 0 ? String(r[map.ex] || '').trim() : ''));
  }
  let points = [...new Set(cats.flatMap(c => [...c.byPts.keys()]))].sort((a, b) => a - b);
  const truncCats = Math.max(0, cats.length - MAX_CATS), truncRows = Math.max(0, points.length - MAX_ROWS);
  const usedCats = cats.slice(0, MAX_CATS); points = points.slice(0, MAX_ROWS);
  let count = 0; usedCats.forEach(c => points.forEach(p => { if (c.byPts.has(p)) count++; }));
  return { cats: usedCats, points, count, skipped, dupes, truncCats, truncRows, empty: usedCats.length * points.length - count };
}
function htmlTableToTsv(html) {
  try {
    const doc = new DOMParser().parseFromString(html.replace(/<br\s*\/?>/gi, '\n'), 'text/html');
    const table = doc.querySelector('table'); if (!table) return '';
    fxFromHtml(table);
    return [...table.querySelectorAll('tr')].map(tr => [...tr.querySelectorAll('th,td')].map(td => tsvCell(td.textContent.replace(/ /g, ' ').replace(/<br\s*\/?>/gi, '\n').trim())).join('\t')).join('\n');
  } catch (e) { return ''; }
}
function tsvCell(s) { s = String(s == null ? '' : s); return /[\t\n"]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }
// A pasted or imported table always becomes a new quiz; the current one stays untouched.
function createFromTable(parsed, opts) {
  opts = opts || {};
  const nq = sanitizeQuiz({ topic: str(opts.topic, LIMITS.topic).trim(), lang: opts.lang, points: parsed.points,
    categories: parsed.cats.map(c => ({ name: c.name, items: parsed.points.map(p => c.byPts.get(p) || { q: '', a: '' }) })) }, { newIds: true });
  addQuiz(nq);
  drawer.stack = [{ page: 'home' }, { page: 'edit', arg: { fresh: !nq.topic } }]; drawer.render();
  toast(t('tableCreated', { n: parsed.count }), 3500);
  return nq;
}

// "Neues Quiz mit KI": key data → prompt to copy → paste the AI's table → new quiz.
// The draft survives a reload (Safari may reload the page while the AI app is in front).
const AI_DRAFT_KEY = 'klassenquiz-ai-draft', AI_POINTS = '100, 200, 300, 400, 500';
function loadAiDraft() {
  let d = null; try { d = JSON.parse(localStorage.getItem(AI_DRAFT_KEY) || 'null'); } catch (e) {}
  d = d && typeof d === 'object' ? d : {};
  return { topic: str(d.topic, LIMITS.topic), audience: str(d.audience, 80), lang: LANGS.includes(d.lang) ? d.lang : 'de',
    cats: clamp(Math.round(Number(d.cats)) || 6, 1, MAX_CATS), points: str(d.points, 80).trim() ? str(d.points, 80) : AI_POINTS,
    types: aiTypesOf(d), notes: str(d.notes, 400), answer: str(d.answer, 200000) };
}
function saveAiDraft(d) { try { localStorage.setItem(AI_DRAFT_KEY, JSON.stringify(d)); } catch (e) {} }
function aiPointList(s) {
  const nums = (String(s).replace(/(\d)[.'’ ](?=\d{3}\b)/g, '$1').match(/\d+/g) || []).map(Number).filter(n => Number.isSafeInteger(n) && n >= 1 && n <= MAX_POINTS);
  return [...new Set(nums)].sort((x, y) => x - y).slice(0, MAX_ROWS);
}
// Question types for the AI (Tim, 16.12.2026: a tick per type instead of "Gemischt / Nur offene"; all three by default).
// Drafts from before keep their choice: mixed false = only open questions.
const AI_TYPES = ['open', 'mc', 'tf'];
function aiTypesOf(d) {
  const l = Array.isArray(d.types) ? AI_TYPES.filter(k => d.types.includes(k)) : [];
  return l.length ? l : d.mixed === false ? ['open'] : AI_TYPES.slice();
}
// Difficulty by value (Tim, 16.12.2026: the top values were a safe source of points, picked from the top down): the second
// highest clearly harder, the highest expert questions. Fewer than three values: just "higher = harder".
function aiLevels(pts) {
  const n = pts.length;
  return n >= 3 ? t('aiLevelsTop', { hi2: pts[n - 2], hi: pts[n - 1] }) : t('aiLevels');
}
function aiPrompt(d) {
  // The notation for formulas, chemistry, structures and code goes in every prompt; the AI uses it only where a question needs it.
  const ty = aiTypesOf(d), has = k => ty.includes(k);
  const NAME = { open: t('aiTypeOpen'), mc: t('aiTypeMc'), tf: t('aiTypeTf') }, ANS = { open: t('aiAnsOpen'), mc: t('aiAnsMc'), tf: t('aiAnsTf') };
  const list = l => l.length > 1 ? l.slice(0, -1).join(', ') + ' und ' + l[l.length - 1] : l[0];
  const pts = aiPointList(d.points);
  const vars = { topic: d.topic.trim(), audience: t('aiAudienceLine', { audience: d.audience.trim() }) + '\n', lang: LANG_NAMES_DE[d.lang],
    n: d.cats, points: pts.join(', '), levels: aiLevels(pts), notes: d.notes.trim() ? t('aiNotesLine', { notes: d.notes.trim().replace(/\s*\n+\s*/g, '; ') }) + '\n' : '' };
  if (ty.length === 1 && has('open')) return t('aiPrompt', vars) + '\n' + t('aiFormatLine');
  return t('aiPromptMixed', Object.assign(vars, {
    types: ty.length > 1 ? t('aiTypesMix', { list: list(ty.map(k => NAME[k])) }) : t('aiTypesOnly', { list: NAME[ty[0]] }),
    answers: ty.map(k => ANS[k]).join('; '),
    distractors: (has('mc') ? t('aiDistractMc') + (has('tf') ? ' ' : '\n') : '') + (has('tf') ? t('aiDistractTf') + '\n' : ''),
    mistake: has('mc') || has('tf') ? t('aiExplainMistake') : '' })) + '\n' + t('aiFormatLine');
}

// ------------------------------------------------------------ images
function imageToDataURL(file) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      try {
        const max = 1600, s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
        const w = Math.max(1, Math.round(img.naturalWidth * s)), hh = Math.max(1, Math.round(img.naturalHeight * s));
        const cv = document.createElement('canvas'); cv.width = w; cv.height = hh;
        const cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, w, hh); cx.drawImage(img, 0, 0, w, hh);
        URL.revokeObjectURL(url); res(cv.toDataURL('image/jpeg', 0.84));
      } catch (e) { URL.revokeObjectURL(url); rej(e); }
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('image')); };
    img.src = url;
  });
}

