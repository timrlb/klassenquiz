// ------------------------------------------------------------ editor windows for code and sheet music, pasted code/formulas (split from 13b-fxedit.js, Etappe 9)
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
