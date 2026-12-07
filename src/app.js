'use strict';
(function () {
// ======================================================================
// Classroom Quiz – a configurable team quiz board for live lessons.
// Everything is stored locally in the browser (IndexedDB, falling back to
// localStorage). No data leaves the device.
// ======================================================================

const MAX_CATS = 8, MAX_ROWS = 8, MAX_TEAMS = 6, MAX_POINTS = 99999;
// Input limits shown as counters in the editor (stored data may be longer, e.g. from imports).
const LIMITS = { topic: 60, cat: 40, q: 300, a: 500, team: 20, opt: 120 };
// Vivid, clearly distinct team colours: glow on the scoreboard, pale tints on won tiles.
// Team colours are deliberately far from the indigo structure colour and from the gold reward colour.
// Fixed order: team 1 coral, 2 sky blue, 3 green, 4 orange, 5 teal, 6 violet.
const TEAM_COLORS = ['#f25c54', '#3b9bf5', '#4cb944', '#f7902a', '#14a8b8', '#b851c9'];
const ANSWER_COLORS = ['#4f46e5', '#4f46e5', '#4f46e5', '#4f46e5'];
const TIMER_STEPS = [0, 15, 30, 45, 60, 90, 120];
const TRUE_WORDS = ['wahr', 'richtig', 'true', 'vrai', 'verdadero', 'cierto', 'ja', 'yes', 'oui', 'sí', 'si', 'w', 't', 'v'];
const FALSE_WORDS = ['falsch', 'false', 'faux', 'falso', 'nein', 'no', 'non', 'f'];
const reducedMotion = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
const LANGS = ['de', 'en', 'fr', 'es'];
const $ = id => document.getElementById(id);

// ---------------------------------------------------------------- utils
function uid(p) { return p + Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 8); }
function clone(x) { return JSON.parse(JSON.stringify(x)); }
function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function debounce(fn, ms) { let tm; return (...args) => { clearTimeout(tm); tm = setTimeout(() => fn(...args), ms); }; }
function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  if (props) for (const k in props) {
    const v = props[k];
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k === 'value') el.value = v;
    else if (k === 'checked' || k === 'disabled') el[k] = !!v;
    else if (k.slice(0, 2) === 'on' && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const kid of kids.flat(3)) {
    if (kid == null || kid === false) continue;
    el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return el;
}
const ICONS = {
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  right: '<path d="M9 6l6 6-6 6"/>',
  users: '<circle cx="9" cy="8.5" r="3.2"/><path d="M3.3 19.5c.6-3.3 2.9-5.2 5.7-5.2s5.1 1.9 5.7 5.2"/><circle cx="17" cy="9.5" r="2.5"/><path d="M16.2 14.4c2.3.3 3.9 1.9 4.5 5"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0V4z"/><path d="M8 6H5.5a2.5 2.5 0 0 0 2.6 4M16 6h2.5a2.5 2.5 0 0 1-2.6 4"/><path d="M12 13v4M8.5 20h7M10 17h4"/>',
  refresh: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 4.5v4.5H15"/>',
  type: '<path d="M5 6.5V5h14v1.5M12 5v14M9 19h6"/>',
  grid: '<rect x="4" y="4" width="16" height="16" rx="2.5"/><path d="M4 9.5h16M4 14.8h16M9.3 4v16M14.7 4v16"/>',
  list: '<path d="M9.5 7H20M9.5 12H20M9.5 17H20"/><circle cx="5" cy="7" r="1.1"/><circle cx="5" cy="12" r="1.1"/><circle cx="5" cy="17" r="1.1"/>',
  // Same shape as the joker star in the game.
  star: '<path d="M12 2.8l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 16.8l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
  folder: '<path d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/>',
  table: '<rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="M3.5 10h17M3.5 14.5h17M10 10v9"/>',
  download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  upload: '<path d="M12 16V5M7 10l5-5 5 5M5 20h14"/>',
  book: '<path d="M5 5.5A2.5 2.5 0 0 1 7.5 3H19v15H7.5A2.5 2.5 0 0 0 5 20.5z"/><path d="M5 20.5A2.5 2.5 0 0 1 7.5 18H19v3H7.5"/>',
  volume: '<path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>',
  expand: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  trash: '<path d="M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13"/>',
  up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  image: '<rect x="3.5" y="5" width="17" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M20.5 16l-5-5-8.5 8"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  sparkle: '<path d="M12 3.5l1.9 4.6 4.6 1.9-4.6 1.9L12 16.5l-1.9-4.6L5.5 10l4.6-1.9z"/><path d="M18.5 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/>',
  shuffle: '<path d="M4 7h3c4.5 0 5.5 10 10 10h3M17 14l3 3-3 3M4 17h3c1.6 0 2.6-1.3 3.5-3M13.5 10c.9-1.7 1.9-3 3.5-3h3M17 4l3 3-3 3"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  alert: '<path d="M12 4l9 16H3z"/><path d="M12 10v4.5M12 17.2v.1"/>',
  next: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  crown: '<path d="M4 8l4.2 3.6L12 5l3.8 6.6L20 8l-1.6 10H5.6z"/>',
  more: '<circle cx="5.5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="18.5" cy="12" r="1.3"/>',
  timer: '<circle cx="12" cy="13" r="7.5"/><path d="M12 9.5V13l2.4 1.8M9.5 3h5"/>',
  shrink: '<path d="M9 4v5H4M15 4v5h5M15 20v-5h5M9 20v-5H4"/>',
  handshake: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
  ban: '<circle cx="12" cy="12" r="8.5"/><path d="M6 6l12 12"/>',
  half: '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5v17"/>',
  bolt: '<path d="M13 3L5 13.5h6L10 21l8-10.5h-6z"/>',
  gem: '<path d="M7 4h10l4 5-9 11L3 9z"/><path d="M3 9h18M9.5 4L8 9l4 11 4-11-1.5-5"/>',
  fire: '<path d="M12 21c-3.9 0-6.5-2.6-6.5-6.2 0-3.4 2.4-5.2 3.6-8.3.4 2 1.6 3.1 2.6 3.6.2-2.8 1.6-5.2 3.8-6.6-.4 3 1.4 4.7 2.4 6.4.9 1.5 1.1 2.8 1.1 4.9C19 18.4 15.9 21 12 21z"/>',
  target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r=".9"/>',
  swap: '<path d="M4 8h13M13 4l4 4-4 4M20 16H7M11 12l-4 4 4 4"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  play: '<path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/>'
};
// Flag corners for the quiz list: colour bands drawn for a triangle (corner at the top left).
const CORNER_FLAGS = (() => {
  const band = (a, b, c) => '<polygon points="' + [a, 0, b, 0, 0, b, 0, a].join(' ') + '" fill="' + c + '"/>';
  const svg = inner => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 34 34">' + inner + '</svg>';
  return {
    de: svg(band(0, 17, '#000') + band(17, 25.5, '#dd0000') + band(25.5, 34, '#ffce00')),
    // France: stripes run from the corner outwards (blue | white | red along the edge), unlike Germany and Spain.
    fr: svg('<rect width="34" height="34" fill="#fff"/><path d="M0 34L34 0" stroke="#1c1b3f" stroke-opacity=".22" stroke-width="2.4"/><polygon points="0 11.3 0 34 22.7 34" fill="#0055a4"/><polygon points="11.3 0 34 0 34 22.7" fill="#ef4135"/>'),
    es: svg(band(0, 15.5, '#c60b1e') + band(15.5, 28, '#ffc400') + band(28, 34, '#c60b1e')),
    // Union Jack centred on the corner's edge: the red of the second diagonal shows by half, its outer white not at all.
    en: svg('<rect width="34" height="34" fill="#012169"/><path d="M-5-5L39 39M-5 39L39-5" stroke="#fff" stroke-width="6"/><path d="M-5-5L39 39M-5 39L39-5" stroke="#c8102e" stroke-width="2.6"/>'
      + '<path d="M17 0V34M0 17H34" stroke="#fff" stroke-width="8"/><path d="M17 0V34M0 17H34" stroke="#c8102e" stroke-width="4.4"/>')
  };
})();
function flagImg(l) { return h('img', { class: 'flag', src: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(FLAGS[l]), alt: '', width: '36', height: '24', draggable: 'false' }); }
function icon(name, cls) { const s = document.createElement('span'); s.className = 'ico' + (cls ? ' ' + cls : ''); s.setAttribute('aria-hidden', 'true'); s.innerHTML = '<svg viewBox="0 0 24 24">' + (ICONS[name] || '') + '</svg>'; return s; }
const FLAGS = {
  de: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 5 3" preserveAspectRatio="xMidYMid slice"><rect width="5" height="3" fill="#000"/><rect width="5" height="2" y="1" fill="#DD0000"/><rect width="5" height="1" y="2" fill="#FFCE00"/></svg>',
  en: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 30" preserveAspectRatio="xMidYMid slice"><clipPath id="ukS"><path d="M0,0v30h60V0z"/></clipPath><clipPath id="ukT"><path d="M30,15h30v15zv15H0zH0V0zV0h30z"/></clipPath><g clip-path="url(#ukS)"><path d="M0,0v30h60V0z" fill="#012169"/><path d="M0,0 60,30M60,0 0,30" stroke="#fff" stroke-width="6"/><path d="M0,0 60,30M60,0 0,30" clip-path="url(#ukT)" stroke="#C8102E" stroke-width="4"/><path d="M30,0v30M0,15h60" stroke="#fff" stroke-width="10"/><path d="M30,0v30M0,15h60" stroke="#C8102E" stroke-width="6"/></g></svg>',
  fr: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 3 2" preserveAspectRatio="xMidYMid slice"><rect width="1" height="2" fill="#002654"/><rect x="1" width="1" height="2" fill="#fff"/><rect x="2" width="1" height="2" fill="#CE1126"/></svg>',
  es: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 3 2" preserveAspectRatio="xMidYMid slice"><rect width="3" height="2" fill="#C60B1E"/><rect y=".5" width="3" height="1" fill="#FFC400"/></svg>'
};

// ----------------------------------------------------------------- i18n
// The app's name is the same in every language.
const APP_NAME = 'Klassenquiz';
// Two languages: the menu (and every teacher dialog) is always German; the game itself
// (board, question card, banners, ceremony) speaks the language of the current quiz.
const lang = 'de';
const LANG_NAMES_DE = { de: 'Deutsch', en: 'Englisch', fr: 'Französisch', es: 'Spanisch' };
function gameLang() { return typeof quiz !== 'undefined' && quiz && LANGS.includes(quiz.lang) ? quiz.lang : 'de'; }
function tr(l, key, vars) {
  let s = I18N[l] && I18N[l][key];
  if (s == null) s = I18N.de[key];
  if (s == null) s = key;
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? vars[k] : m));
  return s;
}
function trn(l, key, n, vars) {
  const one = n === 1 && ((I18N[l] && I18N[l][key + '_1'] != null) || I18N.de[key + '_1'] != null);
  return tr(l, one ? key + '_1' : key, Object.assign({ n }, vars || {}));
}
function t(key, vars) { return tr(lang, key, vars); }
function tn(key, n, vars) { return trn(lang, key, n, vars); }
function tg(key, vars) { return tr(gameLang(), key, vars); }
function tng(key, n, vars) { return trn(gameLang(), key, n, vars); }
function applyStaticI18n() {
  const gl = gameLang();
  document.documentElement.lang = lang;
  document.querySelectorAll('[data-game]').forEach(el => { el.lang = gl; });
  const pick = el => (el.closest('[data-game]') ? tg : t);
  document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = pick(el)(el.dataset.i18n); });
  document.querySelectorAll('[data-i18n-title]').forEach(el => { el.title = pick(el)(el.dataset.i18nTitle); });
  document.querySelectorAll('[data-i18n-aria]').forEach(el => { el.setAttribute('aria-label', pick(el)(el.dataset.i18nAria)); });
}
// Language of a quiz without a stored language (older files): a quick look at its most common little words.
const LANG_HINTS = {
  de: 'der die das und ist nicht ein eine mit von zu den im auf für sich auch wie wer was welche welcher welches wird sind oder',
  en: 'the and is are of to in you was were what which who this that with for it does do how why your',
  fr: 'le les et est une des du qui dans pour pas avec au ce sont où quel quelle vrai faux',
  es: 'el los las y es una del por para con se lo no está son cuál qué verdadero falso'
};
function guessLang(q) {
  const words = (q.topic + ' ' + q.categories.map(c => c.name + ' ' + c.items.map(it => it.q + ' ' + (it.opts || []).map(o => o.t).join(' ')).join(' ')).join(' ')).toLowerCase().match(/[a-zäöüßàâçéèêëîïôûùœñáíóú]+/g) || [];
  const score = {}, sets = {};
  LANGS.forEach(l => { score[l] = 0; sets[l] = new Set(LANG_HINTS[l].split(' ')); });
  words.forEach(w => LANGS.forEach(l => { if (sets[l].has(w)) score[l]++; }));
  const best = LANGS.slice().sort((a, b) => score[b] - score[a])[0];
  return score[best] > 0 ? best : 'de';
}

// -------------------------------------------------------------- storage
const Store = (() => {
  const PREFIX = 'classroom-quiz:';
  let mode = 'memory', db = null; const mem = {};
  function openIDB() {
    return new Promise((res, rej) => {
      try {
        const r = indexedDB.open('classroom-quiz', 1);
        r.onupgradeneeded = () => { r.result.createObjectStore('kv'); };
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error || new Error('idb'));
        r.onblocked = () => rej(new Error('blocked'));
      } catch (e) { rej(e); }
    });
  }
  function timeout(p, ms) { return Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]); }
  async function init() {
    if (window.indexedDB) {
      try { db = await timeout(openIDB(), 3000); await timeout(tx('readwrite', s => s.put(1, '__probe')), 3000); mode = 'idb'; return; } catch (e) { db = null; }
    }
    try { localStorage.setItem(PREFIX + '__probe', '1'); localStorage.removeItem(PREFIX + '__probe'); mode = 'ls'; } catch (e) { mode = 'memory'; }
  }
  function tx(type, fn) {
    return new Promise((res, rej) => {
      const t = db.transaction('kv', type); const s = t.objectStore('kv'); let out;
      const r = fn(s); if (r) r.onsuccess = () => { out = r.result; };
      t.oncomplete = () => res(out); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error || new Error('abort'));
    });
  }
  async function getAll() {
    const out = {};
    if (mode === 'idb') {
      await new Promise((res, rej) => {
        const t = db.transaction('kv', 'readonly'); const c = t.objectStore('kv').openCursor();
        c.onsuccess = () => { const cur = c.result; if (cur) { out[cur.key] = cur.value; cur.continue(); } };
        t.oncomplete = res; t.onerror = () => rej(t.error);
      });
    } else if (mode === 'ls') {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.indexOf(PREFIX) === 0 && k !== PREFIX + 'settings') { try { out[k.slice(PREFIX.length)] = JSON.parse(localStorage.getItem(k)); } catch (e) {} }
      }
    } else Object.assign(out, clone(mem));
    return out;
  }
  async function put(k, v) {
    if (mode === 'idb') return tx('readwrite', s => s.put(v, k));
    if (mode === 'ls') { localStorage.setItem(PREFIX + k, JSON.stringify(v)); return; }
    mem[k] = clone(v);
  }
  async function del(k) {
    if (mode === 'idb') return tx('readwrite', s => s.delete(k));
    if (mode === 'ls') { localStorage.removeItem(PREFIX + k); return; }
    delete mem[k];
  }
  return { init, getAll, put, del, get mode() { return mode; } };
})();

// ---------------------------------------------------------------- state
const store = { order: [], activeId: null };
const quizzes = {}, games = {};
const settings = { sound: true, timer: 0, jokers: true };
// Jokers are a global setting: always double points, count follows the board size.
const JOKER_FACTOR = 2;
// The joker star as it appears in the game (reveal card); also used on the joker settings page.
const STAR_PATH = 'M12 2.8l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 16.8l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z';
let quiz = null, game = null, itemIndex = new Map();

const dirty = new Set(); let saveTimer = null, saving = Promise.resolve(), storageWarned = false;
function markQuiz(id) { const q = quizzes[id || quiz.id]; if (!q) return; q.updated = Date.now(); dirty.add('quiz:' + q.id); schedule(); }
function markGame(id) { dirty.add('game:' + (id || quiz.id)); schedule(); }
function markMeta() { dirty.add('meta'); schedule(); }
function schedule() { clearTimeout(saveTimer); saveTimer = setTimeout(flush, 300); }
function flush() {
  clearTimeout(saveTimer);
  const keys = [...dirty]; dirty.clear();
  if (!keys.length) return saving;
  saving = saving.then(async () => {
    for (const k of keys) {
      let v;
      if (k === 'meta') v = { order: store.order, activeId: store.activeId, sound: settings.sound, timer: settings.timer, jokers: settings.jokers, seed: SEED_VERSION };
      else { const i = k.indexOf(':'); const type = k.slice(0, i), id = k.slice(i + 1); v = type === 'quiz' ? quizzes[id] : games[id]; }
      try { if (v === undefined) await Store.del(k); else await Store.put(k, v); }
      catch (e) { if (!storageWarned) { storageWarned = true; toast(t('storageFull'), 6000); setTimeout(() => { storageWarned = false; }, 20000); } }
    }
  });
  return saving;
}
window.addEventListener('pagehide', flush);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });

// ---------------------------------------------------------------- model
function blankItem() { return { id: uid('i'), q: '', a: '', img: '', aimg: '', type: 'open', opts: [], tf: null }; }
const isImgData = x => (typeof x === 'string' && /^data:image\/(png|jpe?g|gif|webp);base64,/i.test(x) ? x : '');
function sanitizeItem(it, fresh) {
  it = it && typeof it === 'object' ? it : {};
  const type = ['open', 'mc', 'tf'].includes(it.type) ? it.type : 'open';
  const opts = Array.isArray(it.opts) ? it.opts.slice(0, 4).map(o => ({ t: str(o && o.t, 240), ok: !!(o && o.ok) })) : [];
  return { id: fresh(it.id, 'i'), q: str(it.q), a: str(it.a), img: isImgData(it.img), aimg: isImgData(it.aimg), type, opts, tf: typeof it.tf === 'boolean' ? it.tf : null };
}
function str(x, max) { return (typeof x === 'string' ? x : x == null ? '' : String(x)).slice(0, max || 6000); }
function sanitizeQuiz(raw, opts) {
  const newIds = !!(opts && opts.newIds);
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.categories)) return null;
  let points = Array.isArray(raw.points) ? raw.points.map(n => Math.round(Number(n))).filter(n => Number.isSafeInteger(n) && n > 0 && n <= MAX_POINTS) : [];
  points = points.slice(0, MAX_ROWS);
  if (!points.length) points = [100, 200, 300, 400, 500];
  const seen = new Set();
  const fresh = (x, p) => { if (!newIds && typeof x === 'string' && x && !seen.has(x)) { seen.add(x); return x; } const n = uid(p); seen.add(n); return n; };
  let cats = raw.categories.slice(0, MAX_CATS).map(c => {
    c = c && typeof c === 'object' ? c : {};
    const items = Array.isArray(c.items) ? c.items : [];
    return {
      id: fresh(c.id, 'c'), name: str(c.name, 120),
      items: points.map((_, r) => {
        return sanitizeItem(items[r], fresh);
      })
    };
  });
  if (!cats.length) cats = [{ id: uid('c'), name: '', items: points.map(blankItem) }];
  // Older files had "title" + "subtitle"; both become the single, optional topic.
  let topic = str(raw.topic, 80);
  if (raw.topic == null) {
    const sub = str(raw.subtitle, 80).trim(), ti = str(raw.title, 80).trim();
    topic = sub || (DEFAULT_TITLES.includes(ti.toLowerCase()) ? '' : ti);
  }
  const q = {
    id: fresh(raw.id, 'q'), topic, points, categories: cats,
    updated: Number(raw.updated) || Date.now()
  };
  q.lang = LANGS.includes(raw.lang) ? raw.lang : guessLang(q);
  return q;
}
function sanitizeGame(raw, q) {
  const g = { teams: [], played: {}, jokers: [], finishedShown: false, decidedShown: false, ended: false };
  if (raw && Array.isArray(raw.teams)) {
    const ids = new Set();
    raw.teams.forEach(tm => {
      if (!tm || typeof tm.id !== 'string' || ids.has(tm.id) || g.teams.length >= MAX_TEAMS) return;
      ids.add(tm.id); g.teams.push({ id: tm.id, name: str(tm.name, 35) || 'Team', adjust: Number.isSafeInteger(tm.adjust) ? tm.adjust : 0 });
    });
  }
  if (!g.teams.length) g.teams = defaultTeams();
  if (raw && raw.played && typeof raw.played === 'object') {
    for (const k of Object.keys(raw.played)) {
      const v = raw.played[k]; if (!v || typeof v.alloc !== 'object' || !v.alloc) continue;
      const alloc = {}; for (const tid of Object.keys(v.alloc)) if (Number.isSafeInteger(v.alloc[tid])) alloc[tid] = v.alloc[tid];
      const e = { alloc };
      if (Number.isSafeInteger(v.at) && v.at > 0) e.at = v.at;
      if (Number.isSafeInteger(v.rt) && v.rt >= 0) e.rt = v.rt;
      if (v.jk === true) e.jk = true;
      if (typeof v.turn === 'string') e.turn = v.turn;
      g.played[k] = e;
    }
  }
  if (raw && Array.isArray(raw.jokers)) g.jokers = raw.jokers.filter(x => typeof x === 'string');
  g.finishedShown = !!(raw && raw.finishedShown);
  g.decidedShown = !!(raw && raw.decidedShown);
  g.ended = !!(raw && raw.ended);
  // Games from before the start screen count as started as soon as anything happened in them.
  g.started = raw && typeof raw.started === 'boolean' ? raw.started : Object.keys(g.played).length > 0 || g.teams.some(tm => tm.adjust);
  g.turnSet = !!(raw && raw.turnSet);
  g.turn = raw && typeof raw.turn === 'string' && g.teams.some(tm => tm.id === raw.turn) ? raw.turn : g.teams[0].id;
  ensureJokers(q, g);
  return g;
}
const DEFAULT_TITLES = ['', 'neues quiz', 'new quiz', 'nouveau quiz', 'nuevo quiz', 'classroom quiz', 'klassenquiz', 'quiz de classe', 'quiz de clase', 'the grand prize'];
// About every sixth field hides a joker: 25 fields → 4, 30 → 5, 64 → 10.
function jokerCount(cells) { return clamp(Math.round(cells / 6), 0, 10); }
function makeQuiz(topic, lang) {
  const points = [100, 200, 300, 400, 500];
  const q = { id: uid('q'), topic: topic || '', lang: LANGS.includes(lang) ? lang : 'de', points, categories: [], updated: Date.now() };
  for (let i = 0; i < 5; i++) q.categories.push({ id: uid('c'), name: t('categoryN', { n: i + 1 }), items: points.map(blankItem) });
  return q;
}
// Bump SEED_VERSION when DEFAULT_QUIZZES gains new quizzes: existing installations then get the missing ones once.
const SEED_VERSION = 2;
function defaultQuizzes() { return DEFAULT_QUIZZES.map(raw => sanitizeQuiz(clone(raw), { newIds: true })).filter(Boolean); }
function defaultTeams(l) { return [1, 2].map(n => ({ id: uid('t'), name: tr(l || 'de', 'teamN', { n }), adjust: 0 })); }
// A team's colour follows its position in the list: no settings, always distinct.
function teamColor(tm) { const i = game ? game.teams.indexOf(tm) : -1; return TEAM_COLORS[Math.max(0, i) % TEAM_COLORS.length]; }
function hexRgb(hex) { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function rgba(hex, a) { const [r, g, b] = hexRgb(hex); return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')'; }
function shade(hex, k) { const [r, g, b] = hexRgb(hex).map(v => Math.round(v * (1 - k))); return 'rgb(' + r + ',' + g + ',' + b + ')'; }
// CSS custom properties for one team colour: base, darker text shade, two glow strengths.
function teamVars(tm) { const c = teamColor(tm); return '--tc:' + c + ';--tcd:' + shade(c, 0.28) + ';--tc12:' + rgba(c, 0.12) + ';--tc30:' + rgba(c, 0.3) + ';--tc50:' + rgba(c, 0.5); }
function ensureTurn(g) { if (!g.teams.some(tm => tm.id === g.turn)) g.turn = g.teams[0] ? g.teams[0].id : null; }
function randomTeam(g) { return g.teams.length ? g.teams[Math.floor(Math.random() * g.teams.length)].id : null; }
function newGame(q, teams) { const g = { teams: teams || defaultTeams(q && q.lang), played: {}, jokers: [], finishedShown: false, decidedShown: false, ended: false, started: false, turn: null }; g.turn = randomTeam(g); ensureJokers(q, g); return g; }
// Same game object, fresh round: scores, flags and jokers reset; a random team starts.
function resetGame(g) { g.played = {}; g.teams.forEach(tm => { tm.adjust = 0; }); g.finishedShown = false; g.decidedShown = false; g.ended = false; g.started = false; g.turnSet = false; g.jokers = []; g.turn = randomTeam(g); }
function cellsOf(q) { const out = []; q.categories.forEach((c, ci) => c.items.forEach((it, ri) => out.push({ id: it.id, c: ci, r: ri }))); return out; }

// Hidden jokers: spread over rows and columns, and more likely on low point values than on high ones
// (weight per row: lowest row = rows, highest = 1, to the power of 1.5). Played jokers stay as they were.
// Before the first answer the full number is dealt. Once questions have been played, jokers are only added on
// request (switching them on, changing the board) and only in proportion to the open fields: switching on with
// 5 of 30 fields left adds 1 joker, not 5. A plain reload never adds any.
function ensureJokers(q, g, deal) {
  const cells = cellsOf(q); const byId = new Map(cells.map(x => [x.id, x]));
  let keep = g.jokers.filter((id, i, arr) => byId.has(id) && arr.indexOf(id) === i);
  // Switched off: open jokers disappear, played ones stay on record (their points are already booked).
  if (!settings.jokers) { g.jokers = keep.filter(id => g.played[id]); return; }
  const want = Math.min(jokerCount(cells.length), cells.length);
  if (keep.length > want) keep = keep.filter(id => g.played[id]).concat(shuffle(keep.filter(id => !g.played[id]))).slice(0, want);
  let need = want - keep.length;
  const open = cells.filter(x => !g.played[x.id]).length;
  if (need > 0 && open < cells.length) {
    const openJokers = keep.filter(id => !g.played[id]).length;
    need = deal ? Math.min(need, Math.max(0, Math.round(want * open / cells.length) - openJokers)) : 0;
  }
  if (need > 0) {
    const keepSet = new Set(keep);
    const cand = cells.filter(x => !keepSet.has(x.id) && !g.played[x.id]);
    const rows = q.points.length, cols = q.categories.length;
    const weight = x => Math.pow(rows - x.r, 1.5);
    // Weighted random order (Efraimidis–Spirakis): sort by u^(1/w), largest first.
    const order = () => cand.map(x => ({ x, k: Math.pow(Math.random() || 1e-9, 1 / weight(x)) })).sort((a, b) => b.k - a.k).map(o => o.x);
    // One extra per row and column: room for the weighting, but never crowded.
    const capR = Math.ceil(want / rows) + 1, capC = Math.ceil(want / cols) + 1;
    let chosen = null;
    for (let relax = 0; relax < 12 && !chosen; relax++) {
      for (let attempt = 0; attempt < 40 && !chosen; attempt++) {
        const rc = new Array(rows).fill(0), cc = new Array(cols).fill(0);
        keep.forEach(id => { const p = byId.get(id); rc[p.r]++; cc[p.c]++; });
        const picks = [];
        for (const x of order()) {
          if (picks.length === need) break;
          if (rc[x.r] >= capR + relax || cc[x.c] >= capC + relax) continue;
          picks.push(x.id); rc[x.r]++; cc[x.c]++;
        }
        if (picks.length === Math.min(need, cand.length)) chosen = picks;
      }
    }
    if (!chosen) chosen = order().slice(0, need).map(x => x.id);
    keep = keep.concat(chosen);
  }
  g.jokers = keep;
}

function reindex() { itemIndex = new Map(); quiz.categories.forEach((c, ci) => c.items.forEach((it, ri) => itemIndex.set(it.id, { item: it, c: ci, r: ri }))); }
function isJoker(id) { const e = game.played[id]; return e ? !!e.jk || game.jokers.includes(id) : settings.jokers && game.jokers.includes(id); }
function baseValue(id) { const p = itemIndex.get(id); return p ? quiz.points[p.r] : 0; }
function valueOf(id) { return baseValue(id) * (isJoker(id) ? JOKER_FACTOR : 1); }
function allocOf(entry, tid) { return entry && entry.alloc && Number.isSafeInteger(entry.alloc[tid]) ? entry.alloc[tid] : 0; }
function awardedTo(tid) { let s = 0; for (const k in game.played) s += allocOf(game.played[k], tid); return s; }
function teamScore(team) { return (team.adjust || 0) + awardedTo(team.id); }
function playedCount() { let n = 0; itemIndex.forEach((v, id) => { if (game.played[id]) n++; }); return n; }
function isComplete() { return itemIndex.size > 0 && playedCount() === itemIndex.size; }
function hasContent(it) { return !!(it.q.trim() || it.a.trim() || it.img || it.aimg || it.opts.some(o => o.t.trim())); }
function mcOptions(it) { return it.opts.filter(o => o.t.trim()); }
function answerReady(it) {
  if (it.type === 'mc') { const o = mcOptions(it); return o.length >= 2 && o.some(x => x.ok); }
  if (it.type === 'tf') return it.tf !== null;
  return !!(it.a.trim() || it.aimg);
}
function isFilled(it) { return !!(it.q.trim() || it.img); }
function filledCount(q) { let n = 0; q.categories.forEach(c => c.items.forEach(it => { if (isFilled(it)) n++; })); return n; }
function quizName(q) { return (q.topic || '').trim() || t('untitledTopic'); }

// ---------------------------------------------------------------- sound
// Synthesised in the browser (no audio files): punchy "neon level-up" style.
const Sound = (() => {
  let ctx = null, master = null;
  // iPad/iPhone: Web Audio is muted in silent mode by default. The app has its own sound switch,
  // so it asks for the "playback" audio session (Safari 16.4+), like a video would.
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
  function ac() {
    if (!ctx) {
      const C = window.AudioContext || window.webkitAudioContext; if (!C) return null;
      try { ctx = new C(); master = ctx.createGain(); master.gain.value = 0.55; master.connect(ctx.destination); } catch (e) { ctx = null; return null; }
    }
    // "suspended" before the first tap, "interrupted" on iOS after locking the screen or a call.
    if (ctx.state !== 'running') { try { const p = ctx.resume(); if (p && p.catch) p.catch(() => {}); } catch (e) {} }
    return ctx;
  }
  // Safari only starts (or wakes) audio inside a tap or key press: do it on every interaction until it runs,
  // and play one silent sample the first time, which is what reliably unlocks iOS.
  let primed = false;
  function unlock() {
    if (!settings.sound) return;
    if (ctx && ctx.state === 'running' && primed) return;
    const c = ac(); if (!c) return;
    if (!primed) {
      try { const s = c.createBufferSource(); s.buffer = c.createBuffer(1, 1, c.sampleRate); s.connect(c.destination); s.start(0); s.onended = () => { try { s.disconnect(); } catch (e) {} }; primed = true; } catch (e) {}
    }
  }
  ['touchend', 'pointerup', 'click', 'keydown'].forEach(ev => document.addEventListener(ev, unlock, { capture: true, passive: true }));
  document.addEventListener('visibilitychange', () => { if (!document.hidden && ctx && ctx.state !== 'running') { try { ctx.resume().catch(() => {}); } catch (e) {} } });
  function tone(f, t, d, o) {
    o = o || {}; const c = ac(); if (!c) return;
    const os = c.createOscillator(), v = c.createGain(), t0 = c.currentTime + t + 0.01;
    os.type = o.type || 'sine'; os.frequency.setValueAtTime(f, t0);
    if (o.to) os.frequency.exponentialRampToValueAtTime(o.to, t0 + (o.glide || d));
    if (o.det) os.detune.value = o.det;
    v.gain.setValueAtTime(0.0001, t0); v.gain.exponentialRampToValueAtTime(o.g || 0.12, t0 + (o.a || 0.006)); v.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
    let n = v;
    if (o.lp) { const l = c.createBiquadFilter(); l.type = 'lowpass'; l.frequency.setValueAtTime(o.lp, t0); if (o.lpTo) l.frequency.exponentialRampToValueAtTime(o.lpTo, t0 + d); v.connect(l); n = l; }
    os.connect(v); const nodes = [os, v]; if (n !== v) nodes.push(n);
    if (o.echo) { const dl = c.createDelay(), fb = c.createGain(); dl.delayTime.value = o.echo; fb.gain.value = 0.3; n.connect(dl); dl.connect(fb); fb.connect(dl); dl.connect(master); nodes.push(dl, fb); }
    n.connect(master); os.start(t0); os.stop(t0 + d + 0.05);
    // Release every node once the sound (and its echo tail) has died away, so long lessons don't pile up audio nodes.
    setTimeout(() => nodes.forEach(x => { try { x.disconnect(); } catch (e) {} }), (t + d + (o.echo ? 1.6 : 0.3)) * 1000 + 100);
  }
  function noise(t, d, g, type, freq, to) {
    const c = ac(); if (!c) return;
    const b = c.createBuffer(1, Math.max(1, Math.floor(c.sampleRate * d)), c.sampleRate), a = b.getChannelData(0);
    for (let i = 0; i < a.length; i++) a[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / a.length, 1.5);
    const s = c.createBufferSource(), v = c.createGain(), f = c.createBiquadFilter(), t0 = c.currentTime + t + 0.01;
    f.type = type || 'highpass'; f.frequency.setValueAtTime(freq || 7000, t0); if (to) f.frequency.exponentialRampToValueAtTime(to, t0 + d);
    s.buffer = b; v.gain.value = g; s.connect(f); f.connect(v); v.connect(master); s.start(t0);
    s.onended = () => { [s, f, v].forEach(x => { try { x.disconnect(); } catch (e) {} }); };
  }
  const kick = (t, g) => tone(140, t, 0.35, { to: 40, glide: 0.13, g: g || 0.45, a: 0.002 });
  const fx = {
    award() {
      [659.25, 987.77, 1318.5, 1975.5].forEach((f, i) => tone(f, i * 0.06, 0.25, { type: 'sawtooth', g: 0.05, lp: 5000, lpTo: 1500, echo: 0.14 }));
      noise(0, 0.35, 0.05, 'bandpass', 600, 7000); tone(2637, 0.3, 0.5, { g: 0.05, echo: 0.15 }); kick(0, 0.25);
    },
    jokerWin() {
      [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98, 2093].forEach((f, i) => tone(f, i * 0.045, 0.3, { type: 'triangle', g: 0.07, echo: 0.12 }));
      kick(0.36, 0.55); tone(55, 0.36, 0.8, { g: 0.22 });
      [523.25, 659.25, 783.99, 1046.5].forEach(f => tone(f, 0.36, 1.1, { type: 'sawtooth', g: 0.04, lp: 6000, lpTo: 900, det: 9, echo: 0.19 }));
    },
    // Joker reveal: sparkling glissando up, then a bright "drop" (no noisy riser).
    tease() {
      [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.5, 1567.98, 2093].forEach((f, i) => tone(f, i * 0.05, 0.28, { type: 'triangle', g: 0.06, echo: 0.11 }));
      tone(1046.5, 0, 0.55, { g: 0.03, a: 0.4, lp: 3000 });
      kick(0.55, 0.55); tone(55, 0.55, 0.9, { g: 0.22 });
      [261.63, 329.63, 392, 523.25].forEach(f => tone(f * 2, 0.55, 1, { type: 'sawtooth', g: 0.045, lp: 6000, lpTo: 800, det: 10, echo: 0.19 }));
      [2093, 2637, 3136].forEach((f, i) => tone(f, 0.62 + i * 0.07, 0.5, { g: 0.04, echo: 0.15 }));
    },
    none() { tone(392, 0, 0.22, { type: 'triangle', g: 0.09, lp: 1800 }); tone(293.66, 0.14, 0.4, { type: 'triangle', g: 0.09, lp: 1400 }); },
    soft() { tone(880, 0, 0.18, { type: 'triangle', g: 0.07, echo: 0.1 }); tone(1318.5, 0.06, 0.25, { g: 0.05 }); },
    flip() { noise(0, 0.32, 0.05, 'bandpass', 900, 4200); tone(784, 0.12, 0.22, { g: 0.05, echo: 0.1 }); tone(1175, 0.18, 0.3, { g: 0.04 }); },
    open() { noise(0, 0.22, 0.035, 'bandpass', 500, 2600); tone(660, 0.05, 0.16, { g: 0.04 }); },
    tick() { tone(1760, 0, 0.05, { type: 'square', g: 0.025, lp: 4000 }); },
    timeup() { tone(330, 0, 0.25, { type: 'triangle', g: 0.1 }); tone(262, 0.22, 0.45, { type: 'triangle', g: 0.1 }); },
    turn() { tone(988, 0, 0.12, { g: 0.05 }); tone(1319, 0.07, 0.18, { g: 0.05 }); },
    roll(k) { tone(880 + 440 * (k || 0), 0, 0.07, { type: 'triangle', g: 0.05, lp: 5000 }); },
    undo() { tone(1046.5, 0, 0.12, { type: 'triangle', g: 0.06 }); tone(784, 0.07, 0.18, { type: 'triangle', g: 0.06 }); },
    lead() { [783.99, 1046.5, 1318.5].forEach((f, i) => tone(f, i * 0.07, 0.25, { type: 'triangle', g: 0.07, echo: 0.12 })); },
    drumroll(sec) { const n = Math.floor(sec / 0.06); for (let i = 0; i < n; i++) noise(i * 0.06, 0.07, 0.02 + 0.05 * (i / n), 'bandpass', 1800); },
    fanfare() {
      const ch = [[523.25, 659.25, 783.99], [587.33, 739.99, 880], [659.25, 830.61, 987.77]];
      ch.forEach((c, i) => { kick(i * 0.4, 0.45); c.forEach(f => tone(f, i * 0.4, 0.45, { type: 'sawtooth', g: 0.035, lp: 5000, lpTo: 1200, det: 8, echo: 0.18 })); });
      [1046.5, 1318.5, 1567.98, 2093].forEach(f => tone(f, 1.2, 1.6, { type: 'sawtooth', g: 0.03, lp: 6000, lpTo: 1500, det: 9, echo: 0.22 }));
      kick(1.2, 0.55); noise(1.2, 1.3, 0.06, 'highpass', 5000);
    }
  };
  return { play(name, arg) { if (!settings.sound) return; try { fx[name](arg); } catch (e) {} } };
})();

// ------------------------------------------------------- dialogs & toast
let modalClose = null, modalDismiss = null;
function modalCancel() { if (modalClose) modalClose(modalDismiss); }
function modal(o) {
  modalCancel();
  return new Promise(res => {
    const box = $('modalBox'); box.replaceChildren();
    if (o.title) box.append(h('h3', null, o.title));
    if (o.text) box.append(h('p', { class: 'modal-text' }, o.text));
    if (o.body) [].concat(o.body).forEach(b => b && box.append(b));
    const acts = h('div', { class: 'modal-actions' });
    const close = v => { if (modalClose !== closer) return; modalClose = null; $('modal').classList.remove('open'); res(v); };
    const closer = v => close(v);
    (o.actions || [{ label: t('ok'), kind: 'primary', value: true }]).forEach(a => {
      acts.append(h('button', { class: 'btn ' + (a.kind || ''), onclick: () => { if (a.onClick && a.onClick() === false) return; close(a.value); } }, a.label));
    });
    box.append(acts);
    modalClose = closer; modalDismiss = o.dismiss == null ? null : o.dismiss;
    $('modal').classList.add('open');
    $('modal').onclick = e => { if (e.target === $('modal')) close(modalDismiss); };
    const f = box.querySelector('input,textarea');
    if (f && o.focus !== false) setTimeout(() => { try { f.focus(); if (f.select && o.select !== false) f.select(); } catch (e) {} }, 60);
  });
}
function uiAlert(text, title) { return modal({ title, text, actions: [{ label: t('ok'), kind: 'primary', value: true }], dismiss: true }); }
function uiConfirm(text, o) {
  o = o || {};
  return modal({ title: o.title, text, dismiss: false, actions: [{ label: t('cancel'), value: false }, { label: o.ok || t('ok'), kind: o.danger ? 'danger' : 'primary', value: true }] });
}
function uiPrompt(title, value, o) {
  o = o || {};
  const inp = h('input', { class: 'inp', value: value || '', maxlength: o.maxlength || 120 });
  let resolve;
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); resolve && resolve(); } });
  const p = modal({ title, body: inp, dismiss: null, actions: [{ label: t('cancel'), value: null }, { label: t('ok'), kind: 'primary', value: '__ok' }] });
  resolve = () => { if (modalClose) modalClose('__ok'); };
  return p.then(v => (v === '__ok' ? inp.value : null));
}
let toastTimer = null;
function toast(msg, ms) { const el = $('toast'); el.textContent = msg; el.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), ms || 2600); }
function show(el) { el.classList.add('active'); }
function hide(el) { el.classList.remove('active'); }

function copyText(text) {
  const fallback = () => {
    try {
      const ta = h('textarea', { style: 'position:fixed;top:-1000px;left:0;opacity:0', readonly: true }); ta.value = text;
      document.body.append(ta); ta.focus(); ta.select(); ta.setSelectionRange(0, text.length);
      const ok = document.execCommand('copy'); ta.remove(); return ok;
    } catch (e) { return false; }
  };
  if (navigator.clipboard && navigator.clipboard.writeText && window.isSecureContext) {
    return navigator.clipboard.writeText(text).then(() => true, () => fallback());
  }
  return Promise.resolve(fallback());
}
function copyWithFeedback(text, okMsg) {
  copyText(text).then(ok => {
    if (ok) { toast(okMsg, 4200); return; }
    const ta = h('textarea', { class: 'inp mono', rows: 10, readonly: true }); ta.value = text;
    modal({ title: t('copyManualTitle'), text: t('copyManual'), body: ta, actions: [{ label: t('close'), kind: 'primary', value: true }], dismiss: true });
  });
}

// ------------------------------------------------------------ rendering
function renderAll() { applyStaticI18n(); renderHeader(); renderTeams(); renderBoard(); }
function renderHeader() {
  $('quizTitle').textContent = APP_NAME;
  const topic = quiz.topic.trim(), sub = $('quizSubtitle'); sub.textContent = topic;
  sub.classList.toggle('hidden', !topic);
  document.title = APP_NAME + (topic ? ' – ' + topic : '');
}
function updateProgress() {
  const used = playedCount(), total = itemIndex.size, C = 2 * Math.PI * 19, arc = $('progressArc');
  arc.style.strokeDasharray = String(C); arc.style.strokeDashoffset = String(C * (1 - (total ? used / total : 0)));
  const label = tg('progressLabel', { n: used, total }) + ' · ' + tg('results');
  $('resultsBtn').setAttribute('aria-label', label); $('resultsBtn').title = label;
}
// Each category column shows its own slice of the brand gradient.
function sliceVars(ci, cols) { const pos = cols > 1 ? (ci / (cols - 1)) * 100 : 50; return '--gs:' + (cols * 100) + '% 100%;--gp:' + pos + '% 0'; }

const shownScores = new Map();
function countUp(el, from, to, ms) {
  if (from === to || reducedMotion()) { el.textContent = String(to); return; }
  const t0 = performance.now();
  const step = now => {
    const k = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - k, 3);
    el.textContent = String(Math.round(from + (to - from) * e));
    if (k < 1) requestAnimationFrame(step);
  };
  el.textContent = String(from); requestAnimationFrame(step);
}
function turnsActive() { return game.teams.length > 1; }
function leaders() {
  const scores = game.teams.map(teamScore), max = Math.max(...scores);
  return max > 0 && scores.some(v => v !== max) ? game.teams.filter((tm, i) => scores[i] === max) : [];
}
function renderTeams(opts) {
  opts = opts || {};
  const sb = $('scorebar'), ids = game.teams.map(tm => tm.id).join(',');
  if (sb.dataset.ids !== ids) {
    sb.replaceChildren(); sb.dataset.ids = ids;
    game.teams.forEach(tm => {
      const id = tm.id;
      sb.append(h('button', { class: 'team', 'data-team': id, onclick: () => { const x = game.teams.find(z => z.id === id); if (x) teamActions(x); } },
        h('span', { class: 'team-turn' }, tg('turnLabel')),
        h('span', { class: 'team-name' }, h('span', { class: 'crown' }, icon('crown')), h('span', { class: 'team-name-text' })),
        h('span', { class: 'team-score' }, String(teamScore(tm)))));
    });
  }
  sb.classList.toggle('many', game.teams.length > 4);
  const turnOn = turnsActive(); sb.classList.toggle('turns', turnOn);
  game.teams.forEach(tm => {
    const card = sb.querySelector('[data-team="' + tm.id + '"]'); if (!card) return;
    card.setAttribute('style', teamVars(tm));
    card.querySelector('.team-name-text').textContent = tm.name;
    card.querySelector('.team-turn').textContent = tg('turnLabel');
    card.classList.toggle('active', turnOn && game.started && game.turn === tm.id && !rolling);
    const sc = teamScore(tm), el = card.querySelector('.team-score'), prev = shownScores.has(tm.id) ? shownScores.get(tm.id) : sc;
    card.setAttribute('aria-label', tm.name + ': ' + sc + ' ' + tg('pointsWord') + (turnOn && game.turn === tm.id ? ', ' + tg('turnLabel') : ''));
    if (sc !== prev) {
      const run = () => { countUp(el, prev, sc, 800); if (sc > prev) bump(card); };
      if (opts.delay && !reducedMotion()) { el.textContent = String(prev); setTimeout(run, opts.delay); } else run();
    } else el.textContent = String(sc);
    shownScores.set(tm.id, sc);
  });
  requestAnimationFrame(fitTeamNames);
  const sm = $('board').querySelector('.startmeta');
  if (sm) sm.textContent = tng('teamsN', game.teams.length) + ' · ' + tng('questionsN', filledCount(quiz));
  // The crown moves only once the numbers have finished counting.
  const crown = () => { const lead = leaders(); game.teams.forEach(tm => { const card = sb.querySelector('[data-team="' + tm.id + '"]'); if (card) card.classList.toggle('lead', lead.includes(tm)); }); };
  clearTimeout(renderTeams.crownTm);
  if (opts.delay && !reducedMotion()) renderTeams.crownTm = setTimeout(crown, opts.delay + 760); else crown();
}
// Long team names shrink a little (down to 72 %) before they are cut off with "…".
function shrinkToFit(el, min) {
  el.style.fontSize = '';
  const base = parseFloat(getComputedStyle(el).fontSize);
  for (let k = 0.94; k >= (min || 0.72) && el.scrollWidth > el.clientWidth + 1; k -= 0.04) el.style.fontSize = (base * k) + 'px';
}
function fitTeamNames() {
  $('scorebar').querySelectorAll('.team-name-text').forEach(el => {
    const key = el.textContent + '|' + el.closest('.team').clientWidth;
    if (el.dataset.fit !== key) { shrinkToFit(el); el.dataset.fit = key; }
  });
}
window.addEventListener('resize', debounce(fitTeamNames, 150));
function bump(el) {
  if (reducedMotion() || !el.animate) return;
  const base = getComputedStyle(el).transform, b = base && base !== 'none' ? base + ' ' : '';
  el.animate([{ transform: b + 'translateY(0)' }, { transform: b + 'translateY(-3px) scale(1.06)' }, { transform: b + 'translateY(0)' }], { duration: 600, easing: 'cubic-bezier(.2,1.4,.3,1)' });
}
// Who starts? A short "roulette" glow runs across the teams and stops on the (already chosen) starting team.
let rolling = false, rollTimers = [];
function rollStart() {
  rollTimers.forEach(clearTimeout); rollTimers = [];
  const sb = $('scorebar'), cards = game.teams.map(tm => sb.querySelector('[data-team="' + tm.id + '"]'));
  const target = game.teams.findIndex(tm => tm.id === game.turn), starter = game.teams[target];
  const announce = () => {
    rolling = false; sb.classList.remove('rolling'); cards.forEach(c => c && c.classList.remove('pick')); renderTeams();
    Sound.play('lead'); if (starter) banner(starter, tg('startsFirst', { name: starter.name }), 'next', 3000);
    if (cards[target]) bump(cards[target]);
  };
  if (!turnsActive() || target < 0) return;
  rolling = true; sb.classList.add('rolling'); renderTeams();
  banner(null, tg('whoStarts'), 'shuffle', 8000);
  // A few full rounds, slowing down like a wheel, ending on the starting team.
  const n = cards.length, rounds = n === 2 ? 4 : n === 3 ? 3 : 2, steps = rounds * n + target;
  let tAcc = 450;
  for (let i = 0; i <= steps; i++) {
    const k = i / steps, idx = i % n;
    rollTimers.push(setTimeout(() => { cards.forEach((c, j) => c && c.classList.toggle('pick', j === idx)); Sound.play('roll', k); }, tAcc));
    tAcc += 95 + Math.pow(k, 2.4) * 420;
  }
  rollTimers.push(setTimeout(announce, tAcc + 450));
}

// Back of a played tile: pale team tint(s), split proportionally when points were shared.
// Shared points: equal diagonal bands, first team top left, last team bottom right, with a thin white seam.
function playedBackground(entry) {
  const cols = game.teams.filter(tm => allocOf(entry, tm.id) > 0).map(tm => rgba(teamColor(tm), 0.36));
  if (!cols.length) return 'none';
  if (cols.length === 1) return 'linear-gradient(' + cols[0] + ',' + cols[0] + ')';
  const stops = [], n = cols.length, seam = 'rgba(255,255,255,.85)';
  cols.forEach((c, i) => {
    const a = (i / n) * 100, b = ((i + 1) / n) * 100;
    stops.push(c + ' ' + (i ? a + 0.6 : a).toFixed(2) + '%', c + ' ' + (i < n - 1 ? b - 0.6 : b).toFixed(2) + '%');
    if (i < n - 1) stops.push(seam + ' ' + (b - 0.4).toFixed(2) + '%', seam + ' ' + (b + 0.4).toFixed(2) + '%');
  });
  return 'linear-gradient(to bottom right,' + stops.join(',') + ')';
}
let justPlayed = null;
function renderBoard(intro) {
  const b = $('board'); b.replaceChildren();
  b.classList.toggle('intro', !!intro && !reducedMotion());
  const cols = quiz.categories.length, rows = quiz.points.length;
  b.style.gridTemplateColumns = 'repeat(' + cols + ',minmax(0,1fr))';
  b.style.gridTemplateRows = 'clamp(54px,' + (rows > 6 ? 10 : 12) + '%,100px) repeat(' + rows + ',minmax(0,1fr))';
  b.style.setProperty('--cols', cols); b.style.setProperty('--rows', rows);
  b.style.setProperty('--digits', Math.max(1, ...quiz.points.map(p => String(p).length)));
  quiz.categories.forEach((c, ci) => b.append(h('div', { class: 'category', style: sliceVars(ci, cols) }, h('span', { class: 'cat-text' }, c.name.trim() || '—'))));
  let n = 0, flipEl = null;
  quiz.points.forEach((p, r) => quiz.categories.forEach((c, ci) => {
    const it = c.items[r], entry = game.played[it.id], done = !!entry, empty = !it.q.trim() && !it.img;
    const winners = done ? game.teams.filter(tm => allocOf(entry, tm.id) > 0) : [];
    const btn = h('button', {
      class: 'tile' + (done ? ' used' : '') + (empty && !done ? ' empty' : ''),
      style: '--i:' + (n++) + ';' + sliceVars(ci, cols) + (done ? ';--back:' + playedBackground(entry) : ''),
      'aria-label': (c.name || '—') + ', ' + p + ' ' + tg('pointsWord') + (done ? ', ' + tg('played') + (winners.length ? ': ' + winners.map(w => w.name).join(', ') : '') : ''),
      disabled: !game.started, onclick: e => { if (game.started) openQuestion(it.id, e.currentTarget); }
    }, h('span', { class: 'tile-num' }, String(p)));
    if (it.id === justPlayed) flipEl = btn;
    b.append(btn);
  }));
  justPlayed = null;
  // Before the game starts: categories readable, tiles faded, one big start button in the middle.
  b.classList.toggle('prestart', !game.started);
  if (!game.started) {
    b.append(h('div', { class: 'startpanel' }, h('div', { class: 'startcard' },
      h('button', { class: 'startbtn', onclick: startGame }, h('span', { class: 'startplay' }, icon('play')), h('span', { class: 'startlabel' }, tg('startGame'))),
      h('div', { class: 'startfoot' },
        h('div', { class: 'startmeta' }, tng('teamsN', game.teams.length) + ' · ' + tng('questionsN', filledCount(quiz))),
        h('button', { class: 'startlink', onclick: () => drawer.open('teams') }, icon('users'), tg('editTeams'))))));
  }
  if (flipEl && !reducedMotion() && flipEl.animate) flipEl.animate([{ transform: 'perspective(700px) rotateY(-180deg) scale(1.05)' }, { transform: 'perspective(700px) rotateY(0) scale(1)' }], { duration: 850, easing: 'cubic-bezier(.3,1.25,.4,1)' });
  updateProgress();
  requestAnimationFrame(fitBoard);
}
const renderBoardSoon = debounce(() => renderBoard(), 180);

// Category labels: balanced lines, no hyphenation; shrink the font until the label fits its tile.
const catOverflow = new Set(); let onFit = null;
function fitBoard() {
  const cells = $('board').querySelectorAll('.category'); catOverflow.clear();
  cells.forEach((el, i) => {
    const span = el.firstElementChild; if (!span) return;
    el.style.fontSize = ''; el.classList.remove('cramped');
    const cs = getComputedStyle(el), base = parseFloat(cs.fontSize);
    const availH = el.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    const fits = () => span.scrollWidth <= span.clientWidth + 1 && span.offsetHeight <= availH + 1;
    if (fits()) return;
    let lo = Math.max(9, base * 0.55), hi = base;
    for (let k = 0; k < 7; k++) { const mid = (lo + hi) / 2; el.style.fontSize = mid + 'px'; if (fits()) lo = mid; else hi = mid; }
    el.style.fontSize = lo + 'px';
    if (!fits()) el.classList.add('cramped');
    if ((!fits() || lo < base * 0.72) && quiz.categories[i]) catOverflow.add(quiz.categories[i].id);
  });
  if (onFit) onFit();
}
window.addEventListener('resize', debounce(fitBoard, 150));
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (quiz) fitBoard(); });
async function renameTeam(team) {
  const n = await uiPrompt(t('teamName'), team.name, { maxlength: LIMITS.team });
  if (n == null || !n.trim()) return;
  team.name = n.trim().slice(0, LIMITS.team); markGame(); renderTeams(); if (activeItem) renderAwards();
}
function teamActions(tm) {
  const list = h('div', { class: 'action-list' });
  if (turnsActive()) list.append(h('button', { class: 'btn', onclick: () => { setTurn(tm.id); modalCancel(); } }, icon('next'), t('makeActive')));
  list.append(h('button', { class: 'btn', onclick: () => { modalCancel(); renameTeam(tm); } }, icon('edit'), t('renameTeam2')));
  list.append(h('button', { class: 'btn', onclick: () => { modalCancel(); openScoreEditor(); } }, icon('trophy'), t('editScores')));
  modal({ title: tm.name, body: list, actions: [{ label: t('close'), value: null }], dismiss: null });
}
function setTurn(id) { if (game.turn === id) return; stopRoll(); game.turn = id; if (!game.started) game.turnSet = true; markGame(); renderTeams(); Sound.play('turn'); }
function stopRoll() {
  rollTimers.forEach(clearTimeout); rollTimers = []; if (!rolling) return;
  rolling = false; $('scorebar').classList.remove('rolling'); $('scorebar').querySelectorAll('.pick').forEach(c => c.classList.remove('pick')); hideBanner();
}
function advanceTurn() { const i = game.teams.findIndex(tm => tm.id === game.turn); game.turn = game.teams[(i + 1) % game.teams.length].id; }

// ------------------------------------------------------ question card
let activeItem = null;
function catLabel(c) { return quiz.categories[c].name.trim() || '—'; }
function renderOptions(box, item, reveal) {
  box.replaceChildren();
  if (item.type === 'open') { box.classList.add('hidden'); return; }
  const tf = item.type === 'tf';
  const list = tf ? [{ t: tg('trueWord'), ok: item.tf === true }, { t: tg('falseWord'), ok: item.tf === false }] : mcOptions(item);
  if (!list.length) { box.classList.add('hidden'); return; }
  box.className = 'qopts' + (reveal ? ' reveal' : '') + (tf ? ' tf' : '');
  list.forEach((o, i) => box.append(h('div', { class: 'qopt' + (reveal ? (o.ok ? ' right' : ' wrong') : ''), style: '--ac:' + (tf ? ['#10b981', '#ef4444'][i] : ANSWER_COLORS[i]) },
    tf ? null : h('span', { class: 'qopt-key' }, 'ABCD'[i]), h('span', { class: 'qopt-text' }, o.t), reveal && o.ok ? icon('check', 'qopt-ok') : null)));
}
let qTiming = null;
function openQuestion(id, fromEl, skipReveal, backSide) {
  const pos = itemIndex.get(id); if (!pos) return;
  hideSnack();
  if (isJoker(id) && !game.played[id] && !skipReveal) {
    if (fromEl && !reducedMotion()) { fromEl.classList.add('wiggle'); setTimeout(() => fromEl.classList.remove('wiggle'), 520); }
    setTimeout(() => showJokerReveal(() => openQuestion(id, null, true)), reducedMotion() ? 0 : 420);
    return;
  }
  activeItem = id; if (!backSide) qTiming = { id, open: Date.now(), flip: 0 };
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  const { item, c, r } = pos, joker = isJoker(id), base = quiz.points[r], val = valueOf(id);
  const card = $('qcard'); card.classList.remove('flipped', 'shake'); card.setAttribute('style', sliceVars(c, quiz.categories.length));
  $('questionCategory').textContent = catLabel(c); $('answerCategory').textContent = catLabel(c);
  const valText = tng('pointsN', val);
  $('questionValue').textContent = valText; $('answerValue').textContent = valText;
  $('jokerNotice').textContent = '★ ' + tg('jokerX2'); $('jokerNotice').classList.toggle('hidden', !joker);
  const qt = $('questionText'), hasQ = !!item.q.trim();
  qt.textContent = hasQ ? item.q : (item.img ? '' : tg('emptyQuestion'));
  qt.classList.toggle('placeholder', !hasQ); qt.classList.toggle('hidden', !hasQ && !!item.img);
  sizeClass(qt, item.q.length);
  setImg($('questionImage'), item.img);
  renderOptions($('questionOpts'), item, false);
  // Back side
  const at = $('answerText'), note = $('answerNote'); $('answerLabel').textContent = tg('solution');
  if (item.type === 'open') {
    at.textContent = item.a.trim() ? item.a : (item.aimg ? '' : tg('noAnswer')); at.classList.toggle('hidden', !item.a.trim() && !!item.aimg);
    sizeClass(at, item.a.length); note.classList.add('hidden');
  } else {
    const right = item.type === 'tf' ? (item.tf === null ? '' : tg(item.tf ? 'trueWord' : 'falseWord')) : mcOptions(item).filter(o => o.ok).map(o => o.t).join(' · ');
    at.textContent = right || tg('noAnswer'); at.classList.remove('hidden'); sizeClass(at, right.length);
    note.textContent = item.a; note.classList.toggle('hidden', !item.a.trim());
  }
  renderOptions($('answerOpts'), item, true);
  setImg($('answerImage'), item.aimg);
  $('customAward').classList.add('hidden');
  renderAwards(); show($('quizOverlay'));
  $('qbodyFront').scrollTop = 0; $('qbodyBack').scrollTop = 0;
  if (backSide) { card.classList.add('flipped'); startTimer(); stopTimer(true); zoomIn(card, null); return; }
  zoomIn(card, fromEl); Sound.play('open');
  startTimer();
}
// Question and answer share the same three text sizes.
function sizeClass(el, len) { el.classList.toggle('long', len > 140 && len <= 240); el.classList.toggle('xlong', len > 240); }
function setImg(el, src) { if (src) { el.src = src; el.classList.remove('hidden'); } else { el.removeAttribute('src'); el.classList.add('hidden'); } }
function zoomIn(el, fromEl) {
  if (reducedMotion() || !el.animate) return;
  try {
    const to = el.getBoundingClientRect(); let frames;
    if (fromEl) {
      const f = fromEl.getBoundingClientRect();
      const dx = (f.left + f.width / 2) - (to.left + to.width / 2), dy = (f.top + f.height / 2) - (to.top + to.height / 2);
      frames = [{ transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + (f.width / to.width) + ',' + (f.height / to.height) + ')', opacity: 0.4 }, { transform: 'none', opacity: 1 }];
    } else frames = [{ transform: 'scale(.9) translateY(20px)', opacity: 0 }, { transform: 'none', opacity: 1 }];
    el.animate(frames, { duration: fromEl ? 520 : 380, easing: 'cubic-bezier(.2,1.1,.3,1)' });
  } catch (e) {}
}
function closeQuestion() { stopTimer(); hide($('quizOverlay')); activeItem = null; }
function flipCard(toBack) {
  const card = $('qcard'), on = toBack == null ? !card.classList.contains('flipped') : toBack;
  if (card.classList.contains('flipped') === on) return;
  card.classList.toggle('flipped', on); stopTimer(true);
  if (on && qTiming && qTiming.id === activeItem && !qTiming.flip) qTiming.flip = Date.now();
  Sound.play('flip');
}
// Countdown (optional): a thin line along the card header, very quiet until the last 5 s.
let timerRAF = null;
function startTimer() {
  stopTimer(); const bar = $('qtimer'), secs = settings.timer;
  bar.classList.toggle('hidden', !secs); bar.classList.remove('t-warn', 't-over'); $('qtimerBar').style.transform = 'scaleX(1)';
  if (!secs) return;
  const total = secs * 1000, t0 = performance.now() + 500; let lastSec = null;
  const step = now => {
    const left = Math.max(0, total - Math.max(0, now - t0)), s = Math.ceil(left / 1000);
    $('qtimerBar').style.transform = 'scaleX(' + (left / total) + ')';
    if (left <= 5000 && left > 0) { bar.classList.add('t-warn'); if (s !== lastSec) { lastSec = s; Sound.play('tick'); } }
    if (left <= 0) { bar.classList.remove('t-warn'); bar.classList.add('t-over'); Sound.play('timeup'); const card = $('qcard'); card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake'); timerRAF = null; return; }
    timerRAF = requestAnimationFrame(step);
  };
  timerRAF = requestAnimationFrame(step);
}
function stopTimer(keepVisible) { if (timerRAF) cancelAnimationFrame(timerRAF); timerRAF = null; if (!keepVisible) $('qtimer').classList.remove('t-warn'); }

function allocFor(map) { const a = {}; game.teams.forEach(tm => { a[tm.id] = map[tm.id] || 0; }); return a; }
function renderAwards() {
  if (!activeItem) return;
  const bar = $('awardBar'); bar.replaceChildren(); const val = valueOf(activeItem);
  const active = turnsActive() ? game.teams.find(tm => tm.id === game.turn) : null;
  const main = h('div', { class: 'award-main' });
  (active ? [active] : game.teams).forEach(tm => main.append(h('button', { class: 'award-btn', style: teamVars(tm), onclick: () => record(allocFor({ [tm.id]: val })) },
    h('span', { class: 'award-pts' }, '+' + val), h('span', { class: 'award-name' }, active ? tg('giveTo', { name: tm.name }) : tm.name))));
  bar.append(main);
  const rest = h('div', { class: 'award-rest' });
  if (active) game.teams.filter(tm => tm !== active).forEach(tm => rest.append(h('button', { class: 'achip', style: teamVars(tm), onclick: () => record(allocFor({ [tm.id]: val })) }, h('i', { class: 'dot' }), tm.name)));
  rest.append(h('button', { class: 'achip neutral', onclick: () => record(allocFor({})) }, icon('ban'), tg('noPoints')));
  rest.append(h('button', { class: 'achip neutral', 'aria-label': tg('morePoints'), title: tg('morePoints'), onclick: toggleCustomAward }, icon('more')));
  bar.append(rest);
  const prev = game.played[activeItem];
  if (prev) {
    const parts = game.teams.map(tm => ({ n: tm.name, p: allocOf(prev, tm.id) })).filter(x => x.p !== 0);
    $('previousAward').textContent = tg('previousAward', { list: parts.length ? parts.map(x => x.n + ' ' + (x.p > 0 ? '+' : '') + x.p).join(' · ') : tg('noPoints') });
  } else $('previousAward').textContent = '';
}
function toggleCustomAward() {
  const panel = $('customAward');
  if (!panel.classList.contains('hidden')) { panel.classList.add('hidden'); return; }
  const val = valueOf(activeItem), prev = game.played[activeItem]; panel.replaceChildren();
  panel.append(h('h3', null, tg('customTitle')), h('p', null, tg('customHelp', { val })));
  const grid = h('div', { class: 'custom-award-grid' });
  game.teams.forEach(team => grid.append(h('label', { class: 'custom-field' }, h('span', null, team.name),
    h('input', { type: 'number', step: '1', 'data-team': team.id, value: String(allocOf(prev, team.id)), 'aria-label': tg('pointsFor', { name: team.name }) }))));
  panel.append(grid);
  const row = h('div', { class: 'btnrow' },
    h('button', { class: 'btn primary', onclick: () => {
      const map = {}; let ok = true;
      grid.querySelectorAll('input').forEach(inp => { const v = inp.value.trim() === '' ? 0 : Number(inp.value); if (!Number.isSafeInteger(v)) ok = false; map[inp.dataset.team] = v; });
      if (!ok) { uiAlert(tg('wholeNumbers')); return; }
      record(allocFor(map));
    } }, tg('applyPoints')));
  if (game.teams.length >= 2) {
    const share = Math.round(val / game.teams.length);
    row.append(h('button', { class: 'btn', onclick: () => { const m = {}; game.teams.forEach(tm => { m[tm.id] = share; }); record(allocFor(m)); } }, icon('half'), tg('splitAll', { n: share })));
  }
  row.append(h('button', { class: 'btn', onclick: () => panel.classList.add('hidden') }, tg('cancel')));
  panel.append(row); panel.classList.remove('hidden');
  setTimeout(() => { try { panel.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (e) {} }, 30);
}
let lastLeaderId = null, undoState = null, followUps = [];
function record(alloc) {
  if (!activeItem) return;
  for (const k in alloc) if (!Number.isSafeInteger(alloc[k])) { uiAlert(tg('wholeNumbers')); return; }
  const id = activeItem, prev = game.played[id] ? clone(game.played[id]) : null;
  const from = $('qcard').getBoundingClientRect();
  clearFollowUps();
  undoState = { game, id, prev, turn: game.turn, finishedShown: game.finishedShown, decidedShown: game.decidedShown, ended: game.ended, lastLeaderId, timing: qTiming && qTiming.id === id ? Object.assign({}, qTiming) : null };
  if (prev) game.played[id] = Object.assign(prev.at ? { at: prev.at } : {}, prev.rt != null ? { rt: prev.rt } : {}, prev.jk ? { jk: true } : {}, prev.turn ? { turn: prev.turn } : {}, { alloc });
  else {
    const e = { alloc, at: Date.now() };
    if (qTiming && qTiming.id === id) e.rt = Math.max(0, (qTiming.flip || e.at) - qTiming.open);
    if (isJoker(id)) e.jk = true;
    if (turnsActive() && game.turn) e.turn = game.turn;
    game.played[id] = e; game.ended = false;
  }
  if (!prev && turnsActive()) advanceTurn();
  const justCompleted = isComplete() && !game.finishedShown;
  if (justCompleted) game.finishedShown = true;
  const decided = !justCompleted && !game.decidedShown && !game.ended ? decidedWinner() : null;
  markGame(); flush();
  const deltas = game.teams.map(tm => ({ tm, d: (alloc[tm.id] || 0) - allocOf(prev, tm.id) })).filter(x => x.d !== 0);
  const joker = !prev && isJoker(id) && deltas.some(x => x.d > 0);
  closeQuestion();
  justPlayed = id; renderBoard();
  renderTeams({ delay: deltas.length ? 820 : 0 });
  if (deltas.length) flyPoints(from, deltas, joker);
  if (prev) Sound.play('soft');
  else Sound.play(joker ? 'jokerWin' : deltas.some(x => x.d > 0) ? 'award' : 'none');
  showSnack(prev ? tg('pointsCorrected') : snackText(alloc));
  followUps.push(setTimeout(checkLead, deltas.length ? 1300 : 200));
  if (justCompleted) followUps.push(setTimeout(showResults, deltas.length ? 2000 : 600));
  else if (decided) followUps.push(setTimeout(() => showDecided(decided), deltas.length ? 2600 : 900));
}
function clearFollowUps() { followUps.forEach(clearTimeout); followUps = []; }
function snackText(alloc) {
  const won = game.teams.filter(tm => (alloc[tm.id] || 0) !== 0);
  if (!won.length) return tg('snackNone');
  if (won.length === 1) { const v = alloc[won[0].id]; return tg('snackAward', { n: (v > 0 ? '+' : '') + v, name: won[0].name }); }
  return tg('snackSplit');
}
// Undo bar: visible for 5 seconds after points were given.
let snackTimer = null;
function showSnack(text) {
  const el = $('snack'); $('snackText').textContent = text;
  clearTimeout(toastTimer); $('toast').classList.remove('show');
  el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
  clearTimeout(snackTimer); snackTimer = setTimeout(hideSnack, 5000);
}
function hideSnack() { clearTimeout(snackTimer); $('snack').classList.remove('show'); undoState = null; }
function undo() {
  const u = undoState; hideSnack();
  if (!u || u.game !== game || !itemIndex.has(u.id)) return;
  clearFollowUps(); stopRoll();
  if (modalClose) modalCancel();
  hideResults(); hideBanner();
  if (u.prev) game.played[u.id] = u.prev; else delete game.played[u.id];
  game.turn = u.turn; game.finishedShown = u.finishedShown; game.decidedShown = u.decidedShown; game.ended = u.ended;
  lastLeaderId = u.lastLeaderId;
  markGame(); flush();
  renderBoard(); renderTeams();
  Sound.play('undo');
  // Back to the answer side, so the points can be given again straight away.
  qTiming = u.timing;
  openQuestion(u.id, null, true, true);
}
// The winner is certain once no other team can catch up with the points still on the board.
function remainingPoints() { let s = 0; itemIndex.forEach((v, id) => { if (!game.played[id]) s += valueOf(id); }); return s; }
function decidedWinner() {
  if (game.teams.length < 2) return null;
  const rest = remainingPoints(); if (rest <= 0) return null;
  const ranked = game.teams.map(tm => ({ tm, s: teamScore(tm) })).sort((a, b) => b.s - a.s);
  return ranked[0].s - ranked[1].s > rest ? ranked[0].tm : null;
}
async function showDecided(tm) {
  // Never interrupt an open question: the check simply runs again after the next award.
  if (!game.teams.includes(tm) || activeItem || modalClose || game.decidedShown || $('jokerReveal').classList.contains('visible') || $('resultsOverlay').classList.contains('visible') || decidedWinner() !== tm) return;
  game.decidedShown = true; markGame(); flush();
  Sound.play('lead');
  const body = h('div', { class: 'decided', style: teamVars(tm) }, h('div', { class: 'decided-badge' }, icon('trophy')), h('h3', null, tg('decidedTitle')), h('p', { class: 'modal-text' }, tg('decidedText', { name: tm.name })));
  const go = await modal({ body, dismiss: false,
    actions: [{ label: tg('keepPlaying'), value: false }, { label: tg('ceremony'), kind: 'primary', value: true }] });
  if (go) endGame();
}
function endGame() { hideSnack(); game.ended = true; markGame(); flush(); hideResults(); showResults(); }

// ------------------------------------------------- effects & results
function spawnConfetti(box, n) {
  box.replaceChildren();
  if (reducedMotion()) return;
  const colors = ['#f5b301', '#fde68a', '#6366f1', '#a5b4fc', '#f25c54', '#14a8b8', '#e5508f'];
  for (let i = 0; i < n; i++) {
    const p = h('span', { class: 'confetti-piece' });
    const angle = (i / n) * Math.PI * 2, dist = 190 + Math.random() * 330;
    p.style.setProperty('--dx', (Math.cos(angle) * dist) + 'px');
    p.style.setProperty('--dy', (Math.sin(angle) * dist * 0.65 + 90) + 'px');
    p.style.setProperty('--rotation', ((Math.random() - 0.5) * 900) + 'deg');
    p.style.setProperty('--delay', (Math.random() * 0.18) + 's');
    p.style.setProperty('--piece-color', colors[i % colors.length]);
    box.append(p);
  }
}
function flyPoints(from, deltas, joker) {
  if (reducedMotion()) return;
  const layer = $('fxLayer');
  deltas.forEach((x, i) => {
    const card = $('scorebar').querySelector('[data-team="' + x.tm.id + '"]'); if (!card) return;
    const to = card.getBoundingClientRect();
    const el = h('div', { class: 'flyer' + (joker ? ' joker' : ''), style: teamVars(x.tm) }, (x.d > 0 ? '+' : '') + x.d);
    layer.append(el);
    const w = el.offsetWidth, hh = el.offsetHeight;
    const sx = from.left + from.width / 2 - w / 2 + (i - (deltas.length - 1) / 2) * (w + 16), sy = from.top + from.height / 2 - hh / 2;
    const ex = to.left + to.width / 2 - w / 2, ey = to.top + to.height / 2 - hh / 2;
    const a = el.animate([
      { transform: 'translate(' + sx + 'px,' + sy + 'px) scale(.5)', opacity: 0 },
      { transform: 'translate(' + sx + 'px,' + (sy - 24) + 'px) scale(1.2)', opacity: 1, offset: 0.25 },
      { transform: 'translate(' + ex + 'px,' + ey + 'px) scale(.45)', opacity: 0.85 }
    ], { duration: 950, delay: i * 90, easing: 'cubic-bezier(.55,0,.35,1)', fill: 'forwards' });
    a.onfinish = () => { el.remove(); if (x.d > 0) burst(to, teamColor(x.tm), joker); };
  });
}
function burst(rect, color, joker) {
  const layer = $('fxLayer'), cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2, n = joker ? 26 : 16;
  for (let i = 0; i < n; i++) {
    const c = joker && i % 2 ? '#f5b301' : color, sp = h('i', { class: 'spark', style: '--c:' + c });
    layer.append(sp);
    const ang = (i / n) * Math.PI * 2 + Math.random() * 0.4, dist = 40 + Math.random() * (joker ? 120 : 80), size = 0.5 + Math.random() * 0.8;
    const a = sp.animate([
      { transform: 'translate(' + (cx - 5) + 'px,' + (cy - 5) + 'px) scale(' + size + ')', opacity: 1 },
      { transform: 'translate(' + (cx - 5 + Math.cos(ang) * dist) + 'px,' + (cy - 5 + Math.sin(ang) * dist) + 'px) scale(0)', opacity: 0 }
    ], { duration: 700 + Math.random() * 300, easing: 'cubic-bezier(.15,.7,.3,1)', fill: 'forwards' });
    a.onfinish = () => sp.remove();
  }
}
// Pill that drops in at the top, next to the team cards (new leader, who starts).
function banner(tm, text, ic, ms) {
  const el = $('leadBanner'), again = el.classList.contains('show');
  el.setAttribute('style', tm ? teamVars(tm) : ''); el.classList.toggle('team-ic', !!tm && ic !== 'crown'); el.classList.toggle('neutral', !tm);
  el.replaceChildren(h('span', { class: 'lb-icon' }, icon(ic)), h('span', null, text));
  if (!again) { el.classList.remove('show'); void el.offsetWidth; el.classList.add('show'); }
  else if (!reducedMotion() && el.animate) el.animate([{ transform: 'translate(-50%,0) scale(1)' }, { transform: 'translate(-50%,0) scale(1.08)' }, { transform: 'translate(-50%,0) scale(1)' }], { duration: 450, easing: 'cubic-bezier(.2,1.4,.3,1)' });
  document.body.classList.add('banner-on');
  clearTimeout(banner.tm); banner.tm = setTimeout(hideBanner, ms || 2600);
}
function hideBanner() { clearTimeout(banner.tm); $('leadBanner').classList.remove('show'); document.body.classList.remove('banner-on'); }
function checkLead() {
  const lead = leaders(), id = lead.length === 1 ? lead[0].id : null;
  if (id && id !== lastLeaderId) { banner(lead[0], tg('newLead', { name: lead[0].name }), 'crown'); Sound.play('lead'); }
  if (lead.length) lastLeaderId = id;
}
function resetLead() { const lead = leaders(); lastLeaderId = lead.length === 1 ? lead[0].id : null; }

let revealTimer = null, revealNext = null;
function showJokerReveal(next) {
  const ov = $('jokerReveal');
  $('jokerRevealTitle').textContent = tg('jokerRevealTitle');
  $('jokerRevealSub').textContent = tg('jokerX2');
  revealNext = next; ov.classList.add('visible');
  spawnConfetti($('jokerRevealConfetti'), 26);
  Sound.play('tease');
  clearTimeout(revealTimer); revealTimer = setTimeout(finishJokerReveal, reducedMotion() ? 900 : 1700);
}
function finishJokerReveal() {
  clearTimeout(revealTimer); const ov = $('jokerReveal'); if (!ov.classList.contains('visible')) return;
  ov.classList.remove('visible'); $('jokerRevealConfetti').replaceChildren();
  const n = revealNext; revealNext = null; if (n) n();
}
let podiumTimers = [];
function showResults() {
  podiumTimers.forEach(clearTimeout); podiumTimers = [];
  const complete = isComplete() || game.ended;
  const entries = game.teams.map(tm => ({ team: tm, score: teamScore(tm) })).sort((a, b) => b.score - a.score);
  entries.forEach(e => { e.rank = 1 + entries.filter(x => x.score > e.score).length; });
  const top = entries.filter(e => e.rank === 1);
  let heading;
  if (top.length === 1) heading = complete ? tg('winner', { name: top[0].team.name }) : tg('leader', { name: top[0].team.name });
  else if (top.length === entries.length) heading = tg('tieAll');
  else heading = tg('tieTop', { names: top.map(e => e.team.name).join(' & ') });
  $('resultsKicker').textContent = complete ? tg('finalScore') : tg('standings');
  $('resultsHeading').textContent = heading;
  let podiumEntries = entries.filter(e => e.rank <= 3);
  if (podiumEntries.length > 5) podiumEntries = podiumEntries.slice(0, 5);
  // Exactly three places: the familiar 2-1-3 podium. Otherwise the better places stand further left.
  const arranged = podiumEntries.length === 3 ? [podiumEntries[1], podiumEntries[0], podiumEntries[2]] : podiumEntries.slice();
  const pods = arranged.map(e => {
    const se = h('div', { class: 'pod-score' }, complete ? '0' : String(e.score));
    const el = h('div', { class: 'pod r' + e.rank, style: teamVars(e.team) }, h('div', { class: 'pod-name' }, h('i', { class: 'dot' }), h('span', null, e.team.name)), se, h('div', { class: 'pod-block' }, String(e.rank)));
    return { e, el, se };
  });
  $('podium').replaceChildren(...pods.map(p => p.el));
  requestAnimationFrame(() => $('podium').querySelectorAll('.pod-name span').forEach(el => shrinkToFit(el, 0.7)));
  const inPodium = new Set(podiumEntries);
  $('resultsRest').replaceChildren(...entries.filter(e => !inPodium.has(e)).map(e => h('li', { style: teamVars(e.team) }, h('span', null, e.rank + '.', h('i', { class: 'dot' }), e.team.name), h('b', null, String(e.score)))));
  $('resultsNewGame').classList.toggle('hidden', !complete);
  $('resultsEnd').classList.toggle('hidden', complete || !game.started);
  const stats = complete ? highlights(entries) : [];
  const statEls = stats.map(x => h('div', { class: 'stat', style: x.tm ? teamVars(x.tm) : '' }, h('span', { class: 'sic' + (x.tm ? '' : ' gold') }, icon(x.ic)), h('div', null, h('b', null, x.title), h('span', null, x.text))));
  $('resultsStats').replaceChildren(...statEls);
  $('resultsConfetti').replaceChildren();
  $('resultsOverlay').classList.add('visible');
  const showStats = delay => statEls.forEach((el, i) => podiumTimers.push(setTimeout(() => el.classList.add('in'), delay + i * 260)));
  if (complete && !reducedMotion()) {
    // Build the podium from third place up, with a drum roll before the winner.
    const order = pods.slice().sort((a, b) => b.e.rank - a.e.rank), lastDelay = 400 + (order.length - 1) * 750;
    Sound.play('drumroll', lastDelay / 1000);
    order.forEach((p, i) => podiumTimers.push(setTimeout(() => {
      p.el.classList.add('in'); countUp(p.se, 0, p.e.score, 900);
      if (i === order.length - 1) { spawnConfetti($('resultsConfetti'), 48); Sound.play('fanfare'); }
    }, 400 + i * 750)));
    showStats(lastDelay + 1400);
  } else { pods.forEach(p => { p.el.classList.add('in'); p.se.textContent = String(p.e.score); }); statEls.forEach(el => el.classList.add('in')); }
}
// Fun facts for the award ceremony: everything that applies is collected, up to three are shown at random.
function highlights(entries) {
  const byId = new Map(game.teams.map(tm => [tm.id, tm])), out = [];
  const plays = []; itemIndex.forEach((pos, id) => { const e = game.played[id]; if (e) plays.push({ id, pos, e }); });
  plays.sort((a, b) => (a.e.at || 0) - (b.e.at || 0));
  const soleWinner = e => { const w = game.teams.filter(tm => allocOf(e, tm.id) > 0); return w.length === 1 ? w[0] : null; };
  const winnerTeam = entries.length > 1 && entries[0].score > entries[1].score ? entries[0].team : null;
  // Fastest answer (question opened -> answer shown)
  const fast = plays.filter(p => p.e.rt >= 2000 && p.e.rt < 600000 && soleWinner(p.e)).sort((a, b) => a.e.rt - b.e.rt)[0];
  if (fast) out.push({ ic: 'bolt', tm: soleWinner(fast.e), title: tg('statFastT'), text: tg('statFastX', { name: soleWinner(fast.e).name, n: Math.round(fast.e.rt / 1000) }) });
  // Biggest single catch
  const big = plays.filter(p => soleWinner(p.e)).map(p => ({ p, v: allocOf(p.e, soleWinner(p.e).id) })).sort((a, b) => b.v - a.v)[0];
  if (big && big.v >= Math.max(...quiz.points)) out.push({ ic: 'gem', tm: soleWinner(big.p.e), title: tg('statBigT'), text: tg('statBigX', { name: soleWinner(big.p.e).name, n: big.v, cat: catLabel(big.p.pos.c) }) });
  // Joker luck
  const jk = new Map(); plays.forEach(p => { const w = soleWinner(p.e); if (p.e.jk && w) jk.set(w.id, (jk.get(w.id) || 0) + 1); });
  const jBest = [...jk.entries()].sort((a, b) => b[1] - a[1])[0];
  if (jBest && (jk.size === 1 || jBest[1] > [...jk.values()].sort((a, b) => b - a)[1])) out.push({ ic: 'star', tm: byId.get(jBest[0]), title: tg('statJokerT'), text: tng('statJokerX', jBest[1], { name: byId.get(jBest[0]).name }) });
  // Winning streak
  let run = 0, runTm = null, best = { n: 0, tm: null };
  plays.forEach(p => { const w = soleWinner(p.e); if (w && w === runTm) run++; else { run = w ? 1 : 0; runTm = w; } if (run > best.n) best = { n: run, tm: runTm }; });
  if (best.n >= 3) out.push({ ic: 'fire', tm: best.tm, title: tg('statStreakT'), text: tg('statStreakX', { name: best.tm.name, n: best.n }) });
  // Category expert
  let cat = null;
  quiz.categories.forEach((c, ci) => {
    const counts = new Map(); let total = 0;
    c.items.forEach(it => { const e = game.played[it.id]; if (!e) return; total++; const w = soleWinner(e); if (w) counts.set(w.id, (counts.get(w.id) || 0) + 1); });
    counts.forEach((n, tid) => { if (n >= 3 && n / c.items.length > 0.5 && (!cat || n / c.items.length > cat.share)) cat = { tm: byId.get(tid), n, total: c.items.length, ci, share: n / c.items.length }; });
  });
  if (cat) out.push({ ic: 'target', tm: cat.tm, title: tg('statCatT'), text: tg(cat.n === cat.total ? 'statCatAllX' : 'statCatX', { name: cat.tm.name, n: cat.n, total: cat.total, cat: catLabel(cat.ci) }) });
  // Points "stolen" on another team's turn
  const steal = new Map(); plays.forEach(p => { if (!p.e.turn) return; game.teams.forEach(tm => { if (tm.id !== p.e.turn && allocOf(p.e, tm.id) > 0) steal.set(tm.id, (steal.get(tm.id) || 0) + 1); }); });
  const sBest = [...steal.entries()].sort((a, b) => b[1] - a[1])[0];
  if (sBest && sBest[1] >= 2) out.push({ ic: 'swap', tm: byId.get(sBest[0]), title: tg('statStealT'), text: tng('statStealX', sBest[1], { name: byId.get(sBest[0]).name }) });
  // Comeback and lead changes (replaying the awarded points in order)
  const run2 = new Map(game.teams.map(tm => [tm.id, 0])); let leader = null, changes = 0, deficit = 0;
  plays.forEach(p => {
    game.teams.forEach(tm => run2.set(tm.id, run2.get(tm.id) + allocOf(p.e, tm.id)));
    const vals = [...run2.entries()].sort((a, b) => b[1] - a[1]);
    if (vals[0][1] > vals[1][1] && vals[0][0] !== leader) { if (leader) changes++; leader = vals[0][0]; }
    if (winnerTeam) deficit = Math.max(deficit, vals[0][1] - run2.get(winnerTeam.id));
  });
  if (winnerTeam && deficit >= Math.max(...quiz.points)) out.push({ ic: 'up', tm: winnerTeam, title: tg('statComebackT'), text: tg('statComebackX', { name: winnerTeam.name, n: deficit }) });
  if (changes >= 3) out.push({ ic: 'bolt', tm: null, title: tg('statLeadT'), text: tg('statLeadX', { n: changes }) });
  // Spread the glory: prefer facts about teams that have not been mentioned yet.
  const pick = [], seen = new Set();
  shuffle(out).forEach(x => { if (pick.length < 3 && (!x.tm || !seen.has(x.tm.id))) { pick.push(x); if (x.tm) seen.add(x.tm.id); } });
  out.forEach(x => { if (pick.length < 3 && !pick.includes(x)) pick.push(x); });
  // Playing time as a calm fallback
  const times = plays.map(p => p.e.at).filter(Boolean);
  if (pick.length < 3 && times.length >= 3) { const min = Math.max(1, Math.round((Math.max(...times) - Math.min(...times)) / 60000)); pick.push({ ic: 'clock', tm: null, title: tg('statTimeT'), text: tg('statTimeX', { n: plays.length, m: min }) }); }
  return pick;
}
function hideResults() { podiumTimers.forEach(clearTimeout); podiumTimers = []; $('resultsOverlay').classList.remove('visible'); $('resultsConfetti').replaceChildren(); }

// ------------------------------------------------------------ game flow
// "Spiel zurücksetzen": back to the start screen.
async function newGameFlow() {
  if (!(await uiConfirm(t('newGameConfirm'), { title: t('startNewGame'), ok: t('newGameOk') }))) return;
  hideSnack(); clearFollowUps(); stopRoll();
  resetGame(game); ensureJokers(quiz, game); markGame(); flush();
  hideResults(); closeQuestion(); drawer.close(); shownScores.clear(); lastLeaderId = null; renderAll();
}
// "Spiel starten": the board comes to life and the starting team is drawn.
function startGame() {
  if (game.started) return;
  game.started = true;
  if (!game.turnSet) game.turn = randomTeam(game);
  game.turnSet = false; markGame(); flush();
  Sound.play('open');
  const go = () => { renderBoard(true); renderTeams(); if (turnsActive()) rollTimers.push(setTimeout(rollStart, 450)); else toast(tg('newGameStarted')); };
  const panel = $('board').querySelector('.startcard');
  if (panel && panel.animate && !reducedMotion()) panel.animate([{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(.92)' }], { duration: 240, easing: 'ease-in', fill: 'forwards' }).onfinish = go;
  else go();
}
function openScoreEditor() {
  const list = h('div', { class: 'score-edit-list' });
  game.teams.forEach(tm => list.append(h('label', { class: 'score-edit-row' }, h('span', null, tm.name),
    h('input', { class: 'inp', type: 'number', step: '1', 'data-team': tm.id, value: String(teamScore(tm)), 'aria-label': t('newTotalFor', { name: tm.name }) }))));
  modal({
    title: t('editScores'), text: t('scoreHelp'), body: list, dismiss: false, select: true,
    actions: [{ label: t('cancel'), value: false }, { label: t('save'), kind: 'primary', value: true, onClick: () => {
      const inputs = [...list.querySelectorAll('input')]; const vals = inputs.map(x => Number(x.value));
      if (inputs.some((x, i) => x.value.trim() === '' || !Number.isSafeInteger(vals[i]))) { toast(t('wholeNumbers')); return false; }
      inputs.forEach((x, i) => { const tm = game.teams.find(z => z.id === x.dataset.team); if (tm) tm.adjust = vals[i] - awardedTo(tm.id); });
      markGame(); flush(); renderTeams(); resetLead(); toast(t('scoresSaved'));
    } }]
  });
}
function isFullscreen() { return !!(document.fullscreenElement || document.webkitFullscreenElement); }
function updateFullIcon() { $('fullIcon').innerHTML = '<svg viewBox="0 0 24 24">' + ICONS[isFullscreen() ? 'shrink' : 'expand'] + '</svg>'; }
function toggleFullscreen() {
  const d = document, el = d.documentElement;
  if (isFullscreen()) { const ex = d.exitFullscreen || d.webkitExitFullscreen; if (ex) ex.call(d); return; }
  const req = el.requestFullscreen || el.webkitRequestFullscreen;
  const fail = () => uiAlert(t('fullscreenUnavailable'));
  if (!req) { fail(); return; }
  try { const p = req.call(el); if (p && p.catch) p.catch(fail); } catch (e) { fail(); }
}
function openCountdownPicker() {
  const seg = h('div', { class: 'seg wrap' });
  TIMER_STEPS.forEach(s => seg.append(h('button', { class: 'segbtn' + (settings.timer === s ? ' active' : ''), onclick: () => { settings.timer = s; markMeta(); modalCancel(); drawer.refresh(); } }, s ? t('seconds', { n: s }) : t('off'))));
  modal({ title: t('countdown'), text: t('countdownHint'), body: seg, actions: [{ label: t('close'), value: null }], dismiss: null });
}

// ------------------------------------------------------------ teacher key
// Teacher key: the same entries on screen and on paper. Print uses lines and text colour only (little ink).
function keyEntry(it, r) {
  const tags = [];
  if (it.type === 'mc') tags.push(t('typeMC')); else if (it.type === 'tf') tags.push(t('typeTF'));
  if (isJoker(it.id)) tags.push('★ ' + t('jokerTag', { factor: JOKER_FACTOR }));
  if (game.played[it.id]) tags.push('✓ ' + t('played'));
  const sol = h('div', { class: 'k-sol' }, h('div', { class: 'k-sol-label' }, icon('check'), t('answerLabel')));
  if (it.type === 'mc') {
    const opts = mcOptions(it);
    sol.append(h('ol', { class: 'k-opts' }, opts.map((o, i) => h('li', { class: o.ok ? 'ok' : '' }, h('span', { class: 'k-letter' }, 'ABCD'[i]), h('span', null, o.t)))));
    if (!opts.some(o => o.ok)) sol.append(h('div', { class: 'k-ans' }, '—'));
    if (it.a.trim()) sol.append(h('div', { class: 'k-note' }, it.a));
  } else if (it.type === 'tf') {
    sol.append(h('div', { class: 'k-ans' }, it.tf === null ? '—' : t(it.tf ? 'trueWord' : 'falseWord')));
    if (it.a.trim()) sol.append(h('div', { class: 'k-note' }, it.a));
  } else sol.append(h('div', { class: 'k-ans' }, it.a.trim() || '—'));
  if (it.aimg) sol.append(h('img', { src: it.aimg, alt: '' }));
  return h('article', { class: 'k-q' + (game.played[it.id] ? ' played' : '') },
    h('div', { class: 'k-pts' }, String(quiz.points[r])),
    h('div', { class: 'k-body' },
      tags.length ? h('div', { class: 'k-tags' }, tags.join(' · ')) : null,
      h('p', { class: 'k-question' + (it.q.trim() ? '' : ' empty') }, it.q.trim() || '—'),
      it.img ? h('img', { src: it.img, alt: '' }) : null,
      sol));
}
function buildKeys() {
  const kl = $('keylist'), pr = $('printable'); kl.replaceChildren(); pr.replaceChildren();
  const jokerTxt = settings.jokers && game.jokers.length ? tn('jokerKeyInfo', game.jokers.length, { factor: JOKER_FACTOR }) : t('noJokers');
  const date = new Date().toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
  pr.append(h('header', { class: 'k-head' },
    h('div', { class: 'k-brand' }, APP_NAME + ' · ' + t('teacherTitle')),
    h('h1', null, quiz.topic.trim() || t('untitledTopic')),
    h('div', { class: 'k-meta' }, [tn('catsN', quiz.categories.length), tn('questionsN', itemIndex.size), jokerTxt, LANG_NAMES_DE[gameLang()], date].join('  ·  '))));
  quiz.categories.forEach((c, ci) => {
    const head = () => h('h2', { class: 'k-cat' }, h('span', { class: 'k-catno' }, String(ci + 1)), h('span', null, c.name.trim() || '—'));
    const screen = h('section', { class: 'k-section' }, head()), paper = h('section', { class: 'k-section' }, head());
    c.items.forEach((it, r) => { screen.append(keyEntry(it, r)); paper.append(keyEntry(it, r)); });
    kl.append(screen); pr.append(paper);
  });
}

// ------------------------------------------------------- quiz library ops
function activate(id) {
  flush();
  store.activeId = id; quiz = quizzes[id];
  if (!games[id]) games[id] = newGame(quiz);
  game = games[id]; ensureTurn(game); reindex(); ensureJokers(quiz, game);
  hideSnack(); clearFollowUps(); stopRoll();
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
  if (store.activeId === id || !quizzes[store.activeId]) activate(store.order[0]); else markMeta();
  drawer.refresh(); toast(t('quizDeleted'));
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
function isIOS() { return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }
function exportQuiz(q) {
  const data = { app: 'classroom-quiz', format: 2, exported: new Date().toISOString(), quiz: { topic: q.topic, lang: q.lang, points: q.points, categories: q.categories.map(c => ({ name: c.name, items: c.items.map(it => ({ q: it.q, a: it.a, img: it.img || undefined, aimg: it.aimg || undefined, type: it.type !== 'open' ? it.type : undefined, opts: it.type === 'mc' ? it.opts : undefined, tf: it.type === 'tf' ? it.tf : undefined })) })) } };
  const json = JSON.stringify(data, null, 1);
  const name = safeFileName('Klassenquiz - ' + quizName(q)) + '.json';
  const blob = new Blob([json], { type: 'application/json' });
  if (isIOS() && navigator.canShare && navigator.share && typeof File === 'function') {
    try {
      const file = new File([blob], name, { type: 'application/json' });
      if (navigator.canShare({ files: [file] })) { navigator.share({ files: [file] }).catch(() => {}); return; }
    } catch (e) {}
  }
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: name, style: 'display:none' }); document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  toast(t('exported', { name }), 4000);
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
function parseMarkdown(text) {
  const rows = [];
  text.split(/\r?\n/).forEach(line => {
    let l = line.trim(); if (!l || l.indexOf('|') < 0) return;
    l = l.replace(/\\\|/g, '\u0001');
    if (l[0] === '|') l = l.slice(1);
    if (l[l.length - 1] === '|') l = l.slice(0, -1);
    const cells = l.split('|').map(c => c.replace(/\u0001/g, '|').trim());
    if (cells.every(c => /^:?-{2,}:?$/.test(c) || c === '')) return;
    rows.push(cells.map(c => c.replace(/<br\s*\/?>/gi, '\n').replace(/^\*\*([\s\S]*)\*\*$/, '$1').replace(/^__([\s\S]*)__$/, '$1')));
  });
  return rows;
}
const HEADER_WORDS = {
  cat: ['kategorie', 'category', 'catégorie', 'categorie', 'categoría', 'categoria', 'thema', 'topic', 'thème', 'tema', 'rubrik'],
  pts: ['punkte', 'punktzahl', 'punktwert', 'wert', 'points', 'point', 'pts', 'value', 'score', 'puntos', 'puntuación', 'puntuacion', 'valor', 'valeur'],
  q: ['frage', 'fragen', 'question', 'questions', 'pregunta', 'preguntas', 'aufgabe'],
  a: ['antwort', 'antworten', 'musterantwort', 'lösung', 'loesung', 'answer', 'answers', 'solution', 'réponse', 'reponse', 'respuesta', 'solución', 'solucion'],
  type: ['typ', 'type', 'tipo', 'fragetyp', 'art']
};
const TYPE_WORDS = {
  open: ['offen', 'open', 'ouverte', 'ouvert', 'abierta', 'abierto', 'frei', 'text'],
  mc: ['mc', 'multiple choice', 'multiple-choice', 'multiplechoice', 'auswahl', 'qcm', 'choix multiple', 'opción múltiple', 'opcion multiple', 'om'],
  tf: ['wf', 'tf', 'vf', 'rf', 'w/f', 't/f', 'v/f', 'r/f', 'wahr/falsch', 'wahr-falsch', 'richtig/falsch', 'true/false', 'true-false', 'vrai/faux', 'vrai-faux', 'verdadero/falso', 'verdadero-falso']
};
function normType(tok) { const x = String(tok || '').trim().toLowerCase(); for (const k in TYPE_WORDS) if (TYPE_WORDS[k].includes(x)) return k; return null; }
function parseAnswer(tok, q, a) {
  let type = normType(tok);
  const parts = a.split(/\s*;\s*/).filter(Boolean), marked = parts.some(p => /^\*/.test(p));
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
  let map = { cat: 0, pts: 1, q: 2, a: 3, type: -1 }, start = 0;
  const head = rows[0].map(c => String(c).trim().toLowerCase().replace(/[*_:]/g, ''));
  const found = {};
  Object.keys(HEADER_WORDS).forEach(k => { const i = head.findIndex(c => HEADER_WORDS[k].includes(c)); if (i >= 0) found[k] = i; });
  if (Object.keys(found).length >= 2) { map = Object.assign(map, found); start = 1; }
  else {
    const typed = rows.filter(r => r.length >= 5 && normType(r[2])).length;
    if (typed >= Math.max(1, rows.length * 0.5)) map = { cat: 0, pts: 1, type: 2, q: 3, a: 4 };
  }
  const cats = [], catByName = new Map(); let skipped = 0, dupes = 0;
  for (let i = start; i < rows.length; i++) {
    const r = rows[i]; const cat = String(r[map.cat] || '').trim(); const m = String(r[map.pts] || '').replace(/[.\s]/g, '').match(/\d+/);
    const pts = m ? parseInt(m[0], 10) : NaN;
    if (!cat || !Number.isSafeInteger(pts) || pts <= 0 || pts > MAX_POINTS) { skipped++; continue; }
    let c = catByName.get(cat); if (!c) { c = { name: cat.slice(0, 120), byPts: new Map() }; catByName.set(cat, c); cats.push(c); }
    if (c.byPts.has(pts)) dupes++;
    c.byPts.set(pts, parseAnswer(map.type >= 0 ? r[map.type] : '', String(r[map.q] || '').trim(), String(r[map.a] || '').trim()));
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
    return [...table.querySelectorAll('tr')].map(tr => [...tr.querySelectorAll('th,td')].map(td => tsvCell(td.textContent.replace(/ /g, ' ').trim())).join('\t')).join('\n');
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
    mixed: d.mixed !== false, notes: str(d.notes, 400), answer: str(d.answer, 200000) };
}
function saveAiDraft(d) { try { localStorage.setItem(AI_DRAFT_KEY, JSON.stringify(d)); } catch (e) {} }
function aiPointList(s) {
  const nums = (String(s).replace(/(\d)[.'’ ](?=\d{3}\b)/g, '$1').match(/\d+/g) || []).map(Number).filter(n => Number.isSafeInteger(n) && n >= 1 && n <= MAX_POINTS);
  return [...new Set(nums)].sort((x, y) => x - y).slice(0, MAX_ROWS);
}
function aiPrompt(d) {
  return t(d.mixed ? 'aiPromptMixed' : 'aiPrompt', {
    topic: d.topic.trim(), audience: t('aiAudienceLine', { audience: d.audience.trim() }) + '\n', lang: LANG_NAMES_DE[d.lang],
    n: d.cats, points: aiPointList(d.points).join(', '), notes: d.notes.trim() ? t('aiNotesLine', { notes: d.notes.trim().replace(/\s*\n+\s*/g, '; ') }) + '\n' : '' });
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

// ============================================================== DRAWER
const drawer = {
  stack: [],
  open(page, arg) {
    closeQuestion(); hide($('teacherOverlay'));
    this.stack = [{ page: 'home' }]; if (page && page !== 'home') this.stack.push({ page, arg });
    this.render();
    $('drawer').classList.add('open'); $('scrim').classList.add('open'); $('drawer').setAttribute('aria-hidden', 'false');
  },
  push(page, arg) { this.stack.push({ page, arg }); this.render(); },
  back() { if (this.stack.length > 1) { this.stack.pop(); this.render(); } },
  close() {
    if (document.activeElement && $('drawer').contains(document.activeElement)) document.activeElement.blur();
    onFit = null;
    $('drawer').classList.remove('open'); $('scrim').classList.remove('open'); $('drawer').setAttribute('aria-hidden', 'true');
    flush(); renderBoard();
  },
  isOpen() { return $('drawer').classList.contains('open'); },
  current() { return this.stack[this.stack.length - 1]; },
  render(keepScroll) {
    onFit = null;
    const cur = this.current(); const def = PAGES[cur.page](cur.arg || {});
    const body = $('drawerBody'), st = body.scrollTop;
    $('drawerTitle').textContent = def.title;
    $('drawerBack').classList.toggle('hidden', this.stack.length < 2);
    $('drawer').classList.toggle('wide', !!def.wide);
    body.replaceChildren(def.body);
    body.scrollTop = keepScroll ? st : 0;
    if (def.after) def.after();
  },
  refresh() { if (this.isOpen()) this.render(true); }
};

function section(title, note, items) {
  return h('div', { class: 'msec' }, h('div', { class: 'msec-head' }, h('div', { class: 'msec-title' }, title), note ? h('div', { class: 'msec-note' }, note) : null), h('div', { class: 'mlist' }, items));
}
function mitem(ic, label, detail, onClick, opts) {
  opts = opts || {};
  return h('button', { class: 'mitem', onclick: onClick }, icon(ic), h('span', { class: 'mlabel' }, label), detail != null && detail !== '' ? h('span', { class: 'mdetail' }, detail) : null, opts.trail || (opts.chevron === false ? null : icon('right', 'chev')));
}
function counter(el, max) {
  const c = h('small', { class: 'cnt' });
  const upd = () => { const n = el.value.length; c.textContent = n + ' / ' + max; c.classList.toggle('near', n >= max * 0.85 && n <= max); c.classList.toggle('over', n > max); };
  el.addEventListener('input', upd); upd(); return c;
}
function fieldC(label, el, max, hint) { return h('label', { class: 'field' }, h('span', { class: 'field-head' }, h('span', null, label), counter(el, max)), el, hint || null); }
function field(label, el, extra) { return h('label', { class: 'field' }, h('span', null, label), el, extra || null); }
function addButton(label, disabled, onClick) { return h('button', { class: 'addbtn', disabled, onclick: onClick }, icon('plus'), label); }
function nextButton(label, onClick) { return h('button', { class: 'nextbtn', onclick: onClick }, h('span', null, label), icon('next')); }

const PAGES = {
  home() {
    const body = h('div');
    if (Store.mode === 'memory') body.append(h('div', { class: 'warn' }, t('noStorage')));
    body.append(section(t('secQuiz'), quizName(quiz), [
      mitem('edit', t('editQuiz'), filledCount(quiz) + '/' + itemIndex.size, () => drawer.push('edit')),
      mitem('folder', t('myQuizzes'), String(store.order.length), () => drawer.push('quizzes'))
    ]));
    body.append(section(t('secGame'), null, [
      mitem('users', t('teamsScores'), String(game.teams.length), () => drawer.push('teams')),
      mitem('timer', t('countdown'), settings.timer ? t('seconds', { n: settings.timer }) : t('off'), openCountdownPicker),
      mitem('star', t('jokersMenu'), settings.jokers ? t('on') : t('off'), () => drawer.push('jokers'))
    ]));
    const sw = h('span', { class: 'switch' + (settings.sound ? ' on' : ''), role: 'switch', 'aria-checked': settings.sound ? 'true' : 'false' });
    body.append(section(t('secExtras'), null, [
      mitem('book', t('teacherKey'), null, () => { drawer.close(); buildKeys(); show($('teacherOverlay')); }),
      mitem('volume', t('sounds'), null, () => { settings.sound = !settings.sound; markMeta(); drawer.refresh(); if (settings.sound) Sound.play('soft'); }, { trail: sw })
    ]));
    body.append(h('button', { class: 'newgame-btn', onclick: newGameFlow }, icon('refresh'), t('startNewGame')));
    body.append(h('p', { class: 'foot-note' }, t('autosave')));
    return { title: t('menu'), body };
  },

  // Everything about the current quiz on one page: topic, language, categories with their questions, point values.
  edit(arg) {
    const wrap = h('div');
    const topic = h('input', { class: 'inp', value: quiz.topic, maxlength: String(LIMITS.topic), placeholder: t('topicPh'), oninput: e => { quiz.topic = e.target.value; markQuiz(); renderHeader(); } });
    if (arg.fresh) wrap.append(h('p', { class: 'hint' }, h('b', null, t('freshHint'))));
    wrap.append(h('div', { class: 'sublabel' }, h('div', { class: 'msec-title' }, t('topicLabel')), h('div', { class: 'msec-note' }, counter(topic, LIMITS.topic))));
    wrap.append(h('label', { class: 'field' }, topic, h('small', { class: 'field-hint' }, t('topicHint'))));
    wrap.append(h('div', { class: 'sublabel' }, h('div', { class: 'msec-title' }, t('gameLanguage'))));
    wrap.append(h('div', { class: 'field' },
      h('div', { class: 'langrow', role: 'group', 'aria-label': t('gameLanguage') }, LANGS.map(l =>
        h('button', { class: 'langbtn' + (l === quiz.lang ? ' active' : ''), 'aria-pressed': l === quiz.lang ? 'true' : 'false', title: I18N[l].langSelf, onclick: () => setGameLang(l) },
          flagImg(l), h('span', null, I18N[l].langSelf)))),
      h('small', { class: 'field-hint' }, t('gameLanguageHint'))));

    wrap.append(h('div', { class: 'sublabel' }, h('div', { class: 'msec-title' }, t('catsAndQuestions')), h('div', { class: 'msec-note' }, quiz.categories.length + ' / ' + MAX_CATS)));
    wrap.append(h('p', { class: 'hint tight' }, t('mirrorHint')));
    const order = []; quiz.categories.forEach(c => c.items.forEach(it => order.push(it.id)));
    const els = new Map(), counters = new Map(); let openId = null;
    const updateCounter = c => { const el = counters.get(c.id); if (!el) return; const n = c.items.filter(isFilled).length; el.textContent = n + '/' + c.items.length; el.classList.toggle('done', n === c.items.length); };
    function summary(it, r) {
      const txt = it.q.trim() ? it.q.replace(/\s+/g, ' ') : it.img ? t('imageOnly') : t('enterQuestion');
      const flags = h('span', { class: 'qflags' }, it.img || it.aimg ? icon('image') : null, isFilled(it) && !answerReady(it) ? h('span', { class: 'warnflag', title: t('answerMissing') }, icon('alert')) : null);
      return h('button', { class: 'qsum', onclick: () => toggle(it.id), 'aria-expanded': openId === it.id ? 'true' : 'false' },
        h('span', { class: 'qbadge' }, String(quiz.points[r])), it.type !== 'open' ? h('span', { class: 'qtype' }, it.type === 'mc' ? 'MC' : t('tfShort')) : null, h('span', { class: 'qprev' + (it.q.trim() ? '' : ' empty') }, txt), flags);
    }
    function grow(ta) { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight + 2, 420) + 'px'; }
    // Keep the collapsed summary line (type badge, warning flag) in step while editing.
    const sumTimers = new Map();
    function refreshSum(it) {
      clearTimeout(sumTimers.get(it.id));
      sumTimers.set(it.id, setTimeout(() => { const host = els.get(it.id), pos = itemIndex.get(it.id); if (host && pos && host.firstChild && host.firstChild.classList.contains('qsum')) host.firstChild.replaceWith(summary(it, pos.r)); }, 200));
    }
    function editor(it, c) {
      const q = h('textarea', { class: 'inp', rows: 2, maxlength: String(Math.max(LIMITS.q, it.q.length)), placeholder: t('questionPh'), oninput: e => { it.q = e.target.value; grow(e.target); markQuiz(); updateCounter(c); renderBoardSoon(); refreshSum(it); } }); q.value = it.q;
      const a = h('textarea', { class: 'inp', rows: 2, maxlength: String(Math.max(LIMITS.a, it.a.length)), placeholder: it.type === 'open' ? t('answerPh') : t('explanationPh'), oninput: e => { it.a = e.target.value; grow(e.target); markQuiz(); refreshSum(it); } }); a.value = it.a;
      const typeSeg = h('div', { class: 'seg seg-sm typebar', role: 'group', 'aria-label': t('typeLabel') }, [['open', 'typeOpen'], ['mc', 'typeMC'], ['tf', 'typeTF']].map(([k, key]) =>
        h('button', { class: 'segbtn' + (it.type === k ? ' active' : ''), onclick: () => {
          if (it.type === k) return; it.type = k;
          if (k === 'mc') { while (it.opts.length < 4) it.opts.push({ t: '', ok: false }); }
          markQuiz(); rebuild(it.id); renderBoardSoon();
        } }, t(key))));
      // Answer area depends on the question type.
      const ansArea = h('div');
      if (it.type === 'mc') {
        const list = h('div');
        const draw = () => {
          list.replaceChildren();
          it.opts.forEach((o, i) => {
            const inp = h('input', { class: 'inp', value: o.t, maxlength: String(LIMITS.opt), placeholder: t('optionPh', { l: 'ABCD'[i] }), oninput: e => { o.t = e.target.value; markQuiz(); refreshSum(it); } });
            const ok = h('button', { class: 'okbtn' + (o.ok ? ' on' : ''), 'aria-pressed': o.ok ? 'true' : 'false', title: t('markCorrect'), onclick: () => { o.ok = !o.ok; markQuiz(); draw(); refreshSum(it); } }, icon('check'), t('correctShort'));
            list.append(h('div', { class: 'mcopt' }, h('span', { class: 'mckey', style: '--ac:' + ANSWER_COLORS[i] }, 'ABCD'[i]), inp, ok,
              it.opts.length > 2 ? h('button', { class: 'sbtn sm danger', 'aria-label': t('delete'), title: t('delete'), onclick: () => { it.opts.splice(i, 1); markQuiz(); draw(); refreshSum(it); } }, icon('x')) : null));
          });
          if (it.opts.length < 4) list.append(h('button', { class: 'addbtn', style: 'margin:0 0 12px', onclick: () => { it.opts.push({ t: '', ok: false }); markQuiz(); draw(); } }, icon('plus'), t('addOption')));
        };
        draw();
        ansArea.append(h('div', { class: 'field' }, h('span', null, t('whichCorrect')), list), fieldC(t('explanation'), a, LIMITS.a));
      } else if (it.type === 'tf') {
        const seg = h('div', { class: 'seg' });
        const drawTf = () => { seg.replaceChildren(...[true, false].map(v => h('button', { class: 'segbtn' + (it.tf === v ? ' active' : ''), onclick: () => { it.tf = v; markQuiz(); drawTf(); refreshSum(it); } }, t(v ? 'trueWord' : 'falseWord')))); };
        drawTf();
        ansArea.append(h('div', { class: 'field' }, h('span', null, t('whichCorrect')), seg), fieldC(t('explanation'), a, LIMITS.a));
      } else ansArea.append(fieldC(t('answerLabel'), a, LIMITS.a));
      // Pictures for question and answer
      function picker(label, key) {
        const row = h('div', { class: 'imgrow' });
        const file = h('input', { type: 'file', accept: 'image/*', class: 'vh', tabindex: '-1', onchange: async e => {
          const f = e.target.files && e.target.files[0]; if (!f) return;
          try { it[key] = await imageToDataURL(f); markQuiz(); flush(); draw(); renderBoardSoon(); refreshSum(it); } catch (err) { uiAlert(t('imageError')); }
        } });
        const pick = () => { file.value = ''; file.click(); };
        function draw() {
          updateCounter(c);
          row.replaceChildren(h('span', { class: 'lbl' }, label), file);
          if (it[key]) row.append(h('img', { class: 'imgthumb', src: it[key], alt: '' }),
            h('button', { class: 'btn', onclick: pick }, icon('image'), t('replaceImage')),
            h('button', { class: 'btn bad', onclick: () => { it[key] = ''; markQuiz(); draw(); renderBoardSoon(); refreshSum(it); } }, icon('trash'), t('removeImage')));
          else row.append(h('button', { class: 'btn', onclick: pick }, icon('image'), t('addImage')));
        }
        draw(); return row;
      }
      const idx = order.indexOf(it.id);
      const box = h('div', { class: 'qedit' }, typeSeg, fieldC(t('questionLabel'), q, LIMITS.q), picker(t('questionImage'), 'img'), ansArea, picker(t('answerImage'), 'aimg'),
        h('div', { class: 'qedit-actions' },
          h('button', { class: 'btn', onclick: () => toggle(it.id) }, icon('check'), t('done')),
          idx < order.length - 1 ? h('button', { class: 'btn primary', onclick: () => toggle(order[idx + 1], true) }, t('nextQuestion'), icon('right')) : null));
      setTimeout(() => { grow(q); grow(a); }, 0);
      return { box, focus: () => { try { q.focus({ preventScroll: true }); } catch (e) { q.focus(); } } };
    }
    function rebuild(id, focus) {
      const pos = itemIndex.get(id); if (!pos) return; const { item, c, r } = pos;
      const host = els.get(id); host.replaceChildren(summary(item, r)); host.classList.toggle('open', openId === id);
      if (openId === id) { const ed = editor(item, quiz.categories[c]); host.append(ed.box); if (focus) setTimeout(ed.focus, 60); }
    }
    function toggle(id, focus) {
      const prevId = openId; openId = openId === id ? null : id;
      if (prevId) rebuild(prevId);
      if (openId) { rebuild(openId, focus !== false); setTimeout(() => { const el = els.get(openId); if (el) try { el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (e) {} }, 80); }
    }
    const warns = new Map();
    onFit = () => warns.forEach((el, id) => el.classList.toggle('hidden', !catOverflow.has(id)));
    quiz.categories.forEach((c, ci) => {
      const cnt = h('span', { class: 'qcat-count' }); counters.set(c.id, cnt);
      const name = h('input', { class: 'inp catname', value: c.name, maxlength: String(Math.max(LIMITS.cat, c.name.length)), placeholder: t('categoryN', { n: ci + 1 }), 'aria-label': t('categoryName'), oninput: e => { c.name = e.target.value; markQuiz(); renderBoardSoon(); } });
      const warn = h('div', { class: 'catwarn hidden' }, icon('alert'), t('catTooLong')); warns.set(c.id, warn);
      const box = h('div', { class: 'qbox' }, h('div', { class: 'qcat-head2', style: sliceVars(ci, quiz.categories.length) }, h('span', { class: 'catwrap' }, name, counter(name, LIMITS.cat)), cnt,
        h('button', { class: 'sbtn sm', disabled: ci === 0, 'aria-label': t('moveUp'), title: t('moveUp'), onclick: () => moveCat(ci, -1) }, icon('up')),
        h('button', { class: 'sbtn sm', disabled: ci === quiz.categories.length - 1, 'aria-label': t('moveDown'), title: t('moveDown'), onclick: () => moveCat(ci, 1) }, icon('down')),
        h('button', { class: 'sbtn sm danger', disabled: quiz.categories.length <= 1, 'aria-label': t('deleteCategory'), title: t('deleteCategory'), onclick: () => deleteCat(ci) }, icon('trash'))));
      box.append(warn);
      c.items.forEach(it => { const host = h('div', { class: 'qitem' }); els.set(it.id, host); box.append(host); });
      wrap.append(h('section', { class: 'qcat' }, box));
      updateCounter(c);
    });
    if (arg.focus && itemIndex.has(arg.focus)) openId = arg.focus;
    els.forEach((_, id) => rebuild(id));
    wrap.append(addButton(t('addCategory'), quiz.categories.length >= MAX_CATS, addCat));

    // Point values as compact chips
    wrap.append(h('div', { class: 'gap' }), h('div', { class: 'sublabel' }, h('div', { class: 'msec-title' }, t('pointLevels')), h('div', { class: 'msec-note' }, quiz.points.length + ' / ' + MAX_ROWS)));
    const chips = h('div', { class: 'chips' });
    quiz.points.forEach((p, r) => {
      const inp = h('input', { class: 'chip-inp', type: 'number', min: '1', max: String(MAX_POINTS), step: '1', inputmode: 'numeric', value: String(p), 'aria-label': t('pointValue') + ' ' + (r + 1),
        oninput: e => { const v = Number(e.target.value); if (Number.isSafeInteger(v) && v >= 1 && v <= MAX_POINTS) { quiz.points[r] = v; markQuiz(); renderBoardSoon(); } },
        onchange: e => { const v = Number(e.target.value); if (!(Number.isSafeInteger(v) && v >= 1 && v <= MAX_POINTS)) { e.target.value = String(quiz.points[r]); toast(t('pointsInvalid')); } else drawer.refresh(); } });
      chips.append(h('div', { class: 'chip' }, inp, quiz.points.length > 1 ? h('button', { class: 'chip-x', 'aria-label': t('deletePointLevel'), title: t('deletePointLevel'), onclick: () => deleteRow(r) }, icon('x')) : null));
    });
    if (quiz.points.length < MAX_ROWS) chips.append(h('button', { class: 'chip chip-add', 'aria-label': t('addPointLevel'), title: t('addPointLevel'), onclick: addRow }, icon('plus')));
    wrap.append(chips, h('p', { class: 'hint', style: 'margin-top:8px' }, t('pointsHint')));

    return {
      title: t('editQuiz'), body: wrap, wide: true,
      after() {
        if (onFit) onFit();
        if (arg.fresh) setTimeout(() => { try { topic.focus({ preventScroll: true }); } catch (e) { topic.focus(); } }, 320);
        else if (openId) setTimeout(() => { const el = els.get(openId); if (el) el.scrollIntoView({ block: 'center' }); }, 300);
      }
    };
  },

  teams() {
    const list = h('div', { class: 'card' });
    game.teams.forEach((tm, i) => {
      const sc = h('input', { class: 'inp score-inp', type: 'number', step: '1', value: String(teamScore(tm)), 'aria-label': t('newTotalFor', { name: tm.name }),
        onchange: e => {
          const v = Number(e.target.value);
          if (e.target.value.trim() === '' || !Number.isSafeInteger(v)) { e.target.value = String(teamScore(tm)); toast(t('wholeNumbers')); return; }
          tm.adjust = v - awardedTo(tm.id); markGame(); renderTeams();
        } });
      list.append(h('div', { class: 'rowedit' },
        h('input', { class: 'inp team-inp', style: teamVars(tm), value: tm.name, maxlength: String(Math.max(LIMITS.team, tm.name.length)), 'aria-label': t('teamName'), oninput: e => { tm.name = e.target.value.slice(0, 35) || tg('teamN', { n: i + 1 }); markGame(); renderTeams(); } }),
        sc,
        h('button', { class: 'sbtn danger', disabled: game.teams.length <= 1, 'aria-label': t('deleteTeam'), title: t('deleteTeam'), onclick: () => deleteTeam(tm) }, icon('trash'))));
    });
    const body = h('div', null,
      h('div', { class: 'colheads' }, h('span', null, t('teamName')), h('span', null, t('pointsWord'))),
      list,
      addButton(t('addTeam'), game.teams.length >= MAX_TEAMS, () => { game.teams.push({ id: uid('t'), name: tg('teamN', { n: game.teams.length + 1 }), adjust: 0 }); ensureTurn(game); markGame(); renderTeams(); drawer.refresh(); }),
      h('p', { class: 'hint', style: 'margin-top:16px' }, t('turnHint')),
      h('p', { class: 'hint' }, t('teamsHint')));
    return { title: t('teamsScores'), body };
  },

  quizzes() {
    const list = h('div', { class: 'qzlist' });
    store.order.forEach(id => {
      const q = quizzes[id], active = id === quiz.id, cells = q.categories.length * q.points.length;
      // Game language as a small flag corner in the top left of the card.
      const ql = LANGS.includes(q.lang) ? q.lang : 'de';
      list.append(h('div', { class: 'qz' + (active ? ' active' : '') },
        h('span', { class: 'qz-lang', role: 'img', title: t('gameLanguage') + ': ' + LANG_NAMES_DE[ql], 'aria-label': t('gameLanguage') + ': ' + LANG_NAMES_DE[ql], style: 'background-image:url("data:image/svg+xml;charset=utf-8,' + encodeURIComponent(CORNER_FLAGS[ql]) + '")' }),
        h('button', { class: 'qz-main', onclick: () => { if (!active) { activate(id); drawer.refresh(); toast(t('quizOpened', { title: quizName(q) })); } } },
          h('div', { class: 'qz-title' + (q.topic.trim() ? '' : ' untitled') }, quizName(q)),
          h('div', { class: 'qz-meta' }, (active ? '● ' + t('active') + ' · ' : '') + t('quizMeta', { cats: q.categories.length, rows: q.points.length, filled: filledCount(q), total: cells }))),
        h('button', { class: 'sbtn', title: t('exportQuiz'), 'aria-label': t('exportQuiz'), onclick: () => exportQuiz(q) }, icon('download')),
        h('button', { class: 'sbtn', title: t('duplicate'), 'aria-label': t('duplicate'), onclick: () => duplicateQuiz(id) }, icon('copy')),
        h('button', { class: 'sbtn danger', title: t('deleteQuiz'), 'aria-label': t('deleteQuiz'), onclick: () => deleteQuiz(id) }, icon('trash'))));
    });
    const body = h('div', null, list,
      h('div', { class: 'btngrid' },
        h('button', { class: 'tilebtn', onclick: () => { addQuiz(makeQuiz('')); drawer.stack = [{ page: 'home' }, { page: 'edit', arg: { fresh: true } }]; drawer.render(); } }, icon('plus'), h('span', null, t('newQuiz'))),
        h('button', { class: 'tilebtn', onclick: () => drawer.push('ai') }, icon('sparkle'), h('span', null, t('aiNewQuiz'))),
        h('button', { class: 'tilebtn', onclick: openImport }, icon('upload'), h('span', null, t('openFile')))),
      h('p', { class: 'hint', style: 'margin-top:14px' }, t('quizzesHint')));
    return { title: t('myQuizzes'), body };
  },

  ai() {
    const d = loadAiDraft();
    const save = () => saveAiDraft(d);
    const step = (n, label) => h('div', { class: 'sublabel' }, h('div', { class: 'msec-title' }, h('span', { class: 'stepno' }, String(n)), label));
    const topic = h('input', { class: 'inp', value: d.topic, maxlength: String(LIMITS.topic), placeholder: t('aiTopicPh'), enterkeyhint: 'next' });
    const audience = h('input', { class: 'inp', value: d.audience, maxlength: '80', placeholder: t('aiAudiencePh'), enterkeyhint: 'next' });
    const points = h('input', { class: 'inp', value: d.points, maxlength: '80', inputmode: 'numeric', placeholder: AI_POINTS });
    const notes = h('textarea', { class: 'inp', rows: 2, maxlength: '400', placeholder: t('aiNotesPh') }); notes.value = d.notes;
    const langrow = h('div', { class: 'langrow', role: 'group', 'aria-label': t('gameLanguage') });
    const drawLangs = () => langrow.replaceChildren(...LANGS.map(l => h('button', { class: 'langbtn' + (l === d.lang ? ' active' : ''), 'aria-pressed': l === d.lang ? 'true' : 'false', title: I18N[l].langSelf,
      onclick: () => { d.lang = l; save(); drawLangs(); } }, flagImg(l), h('span', null, I18N[l].langSelf))));
    drawLangs();
    const catVal = h('div', { class: 'stepper-val', 'aria-live': 'polite' }, String(d.cats));
    const catMinus = h('button', { class: 'sbtn big', 'aria-label': t('fewer'), onclick: () => setCats(d.cats - 1) }, icon('minus'));
    const catPlus = h('button', { class: 'sbtn big', 'aria-label': t('more'), onclick: () => setCats(d.cats + 1) }, icon('plus'));
    function setCats(n) { d.cats = clamp(n, 1, MAX_CATS); catVal.textContent = String(d.cats); catMinus.disabled = d.cats <= 1; catPlus.disabled = d.cats >= MAX_CATS; save(); }
    setCats(d.cats);
    const bMixed = h('button', { class: 'segbtn', onclick: () => setMixed(true) }, t('aiTypesMixed'));
    const bOpen = h('button', { class: 'segbtn', onclick: () => setMixed(false) }, t('aiTypesOpen'));
    function setMixed(m) { d.mixed = m; bMixed.classList.toggle('active', m); bOpen.classList.toggle('active', !m); save(); }
    setMixed(d.mixed);

    const copyBtn = h('button', { class: 'btn primary wide', onclick: () => { if (ready()) copyWithFeedback(aiPrompt(d), t('promptCopied')); } }, icon('copy'), t('aiCopy'));
    const copyHint = h('p', { class: 'field-hint ai-hint' });
    const ready = () => !!(d.topic.trim() && d.audience.trim() && aiPointList(d.points).length);
    function check() {
      const ok = ready(); copyBtn.disabled = !ok;
      copyHint.textContent = ok ? t('aiCopyHint') : !aiPointList(d.points).length && d.topic.trim() && d.audience.trim() ? t('aiNeedPoints') : t('aiNeedData');
    }
    topic.addEventListener('input', () => { d.topic = topic.value; save(); check(); });
    audience.addEventListener('input', () => { d.audience = audience.value; save(); check(); });
    points.addEventListener('input', () => { d.points = points.value; save(); check(); });
    points.addEventListener('change', () => { const l = aiPointList(points.value); if (l.length) { points.value = d.points = l.join(', '); save(); } });
    notes.addEventListener('input', () => { d.notes = notes.value; save(); });
    topic.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); audience.focus(); } });
    audience.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); audience.blur(); } });
    check();

    let parsed = null;
    const ta = h('textarea', { class: 'inp mono ai-paste', rows: 7, placeholder: t('aiPastePh'), spellcheck: 'false', autocapitalize: 'off', autocorrect: 'off', 'aria-label': t('aiStep3') });
    ta.value = d.answer;
    const status = h('div', { class: 'parse-status', 'aria-live': 'polite' });
    const create = h('button', { class: 'btn primary wide', disabled: true, onclick: () => {
      if (!parsed || !parsed.count) return;
      createFromTable(parsed, { topic: d.topic, lang: d.lang });
      // Class, language and format stay for next time; topic, notes and answer are done.
      d.topic = ''; d.notes = ''; d.answer = ''; save();
    } }, icon('check'), t('aiCreate'));
    function update() {
      d.answer = ta.value; save();
      parsed = parseTable(ta.value); status.replaceChildren();
      if (!ta.value.trim()) { create.disabled = true; return; }
      if (!parsed || !parsed.count) { status.append(h('span', { class: 'bad' }, t('parseNothing'))); create.disabled = true; return; }
      status.append(h('span', { class: 'ok' }, '✓ ' + t('parseOk', { cats: parsed.cats.length, rows: parsed.points.length, n: parsed.count })));
      const notesList = [];
      if (parsed.empty) notesList.push(t('parseEmpty', { n: parsed.empty }));
      if (parsed.skipped) notesList.push(t('parseSkipped', { n: parsed.skipped }));
      if (parsed.dupes) notesList.push(t('parseDupes', { n: parsed.dupes }));
      if (parsed.truncCats) notesList.push(t('parseTruncCats', { max: MAX_CATS }));
      if (parsed.truncRows) notesList.push(t('parseTruncRows', { max: MAX_ROWS }));
      if (notesList.length) status.append(h('ul', null, notesList.map(n => h('li', null, n))));
      create.disabled = false;
    }
    ta.addEventListener('input', update);
    ta.addEventListener('paste', e => {
      const html = e.clipboardData && e.clipboardData.getData('text/html');
      if (html && /<table/i.test(html)) {
        const tsv = htmlTableToTsv(html);
        if (tsv) { e.preventDefault(); const s0 = ta.selectionStart, s1 = ta.selectionEnd; ta.value = ta.value.slice(0, s0) + tsv + ta.value.slice(s1); update(); }
      }
    });
    if (d.answer.trim()) update();

    const body = h('div', null,
      h('p', { class: 'hint' }, t('aiIntro')),
      step(1, t('aiStep1')),
      field(t('aiTopic'), topic),
      field(t('aiAudience'), audience),
      h('div', { class: 'field' }, h('span', null, t('gameLanguage')), langrow),
      h('div', { class: 'two-col' },
        h('div', { class: 'field' }, h('span', null, t('aiCats')), h('div', { class: 'stepper-row' }, catMinus, catVal, catPlus)),
        field(t('aiPoints'), points, h('small', { class: 'field-hint' }, t('aiPointsHint')))),
      h('div', { class: 'field' }, h('span', null, t('aiTypes')), h('div', { class: 'seg' }, bMixed, bOpen)),
      field(t('aiNotes'), notes),
      h('div', { class: 'gap' }),
      step(2, t('aiStep2')),
      copyBtn, copyHint,
      h('div', { class: 'gap' }),
      step(3, t('aiStep3')),
      ta, status, create);
    return { title: t('aiNewQuiz'), body, wide: true };
  },

  // Jokers and (later) power-ups: one compact row each, in their game colour, with a switch.
  jokers() {
    const on = settings.jokers, n = Math.min(jokerCount(itemIndex.size), itemIndex.size);
    const sw = h('span', { class: 'switch' + (on ? ' on' : ''), role: 'switch', 'aria-checked': on ? 'true' : 'false' });
    const star = h('span', { class: 'pu-ico pu-gold', 'aria-hidden': 'true' }); star.innerHTML = '<svg viewBox="0 0 24 24"><path d="' + STAR_PATH + '"/></svg>';
    const list = h('div', { class: 'mlist' },
      h('button', { class: 'mitem pu', onclick: () => setJokers(!settings.jokers) }, star,
        h('span', { class: 'mlabel' }, h('span', { class: 'pu-name' }, t('jokers')),
          h('span', { class: 'pu-desc' }, h('b', { class: 'pu-x' }, '×' + JOKER_FACTOR), ' ' + t('jokerDesc', { n }))), sw),
      h('div', { class: 'mitem pu soon' }, icon('bolt', 'pu-ico'),
        h('span', { class: 'mlabel' }, h('span', { class: 'pu-name' }, t('morePowerUps'))), h('span', { class: 'soon-pill' }, t('comingSoon'))));
    return { title: t('jokersMenu'), body: h('div', null, list) };
  }
};

// Global joker switch: adds jokers to the open fields of the current game or takes them away. Other games follow when opened.
function setJokers(on) {
  settings.jokers = !!on; markMeta();
  ensureJokers(quiz, game, true); markGame(); flush();
  renderBoard(); drawer.refresh();
  toast(on ? tn('jokersAdded', game.jokers.filter(id => !game.played[id]).length) : t('jokersRemoved'));
}

function openImport() { $('importInput').value = ''; $('importInput').click(); }
function moveCat(ci, d) { const j = ci + d; if (j < 0 || j >= quiz.categories.length) return; const a = quiz.categories; [a[ci], a[j]] = [a[j], a[ci]]; afterStructureChange(); }
async function deleteCat(ci) {
  const c = quiz.categories[ci]; const n = c.items.filter(hasContent).length;
  if (n && !(await uiConfirm(tn('deleteCatConfirm', n, { name: c.name || t('categoryN', { n: ci + 1 }) }), { title: t('deleteCategory'), ok: t('delete'), danger: true }))) return;
  quiz.categories.splice(ci, 1); afterStructureChange();
}
function addCat() {
  if (quiz.categories.length >= MAX_CATS) return;
  quiz.categories.push({ id: uid('c'), name: t('categoryN', { n: quiz.categories.length + 1 }), items: quiz.points.map(blankItem) });
  afterStructureChange();
  setTimeout(() => { const inputs = $('drawerBody').querySelectorAll('.catname'); const last = inputs[inputs.length - 1]; if (last) { try { last.focus({ preventScroll: true }); } catch (e) { last.focus(); } last.select(); last.scrollIntoView({ block: 'center', behavior: 'smooth' }); } }, 60);
}
function addRow() {
  if (quiz.points.length >= MAX_ROWS) return;
  const p = quiz.points, last = p[p.length - 1], step = p.length > 1 ? last - p[p.length - 2] : last;
  p.push(clamp(last + (step > 0 ? step : last || 100), 1, MAX_POINTS));
  quiz.categories.forEach(c => c.items.push(blankItem()));
  afterStructureChange();
}
async function deleteRow(r) {
  const n = quiz.categories.filter(c => hasContent(c.items[r])).length;
  if (n && !(await uiConfirm(tn('deleteRowConfirm', n, { points: quiz.points[r] }), { title: t('deletePointLevel'), ok: t('delete'), danger: true }))) return;
  quiz.points.splice(r, 1); quiz.categories.forEach(c => c.items.splice(r, 1)); afterStructureChange();
}
async function deleteTeam(tm) {
  if (game.teams.length <= 1) return;
  const sc = teamScore(tm);
  if (sc !== 0 && !(await uiConfirm(t('deleteTeamConfirm', { name: tm.name, score: sc }), { title: t('deleteTeam'), ok: t('delete'), danger: true }))) return;
  game.teams = game.teams.filter(x => x !== tm); ensureTurn(game); markGame(); renderTeams(); renderBoard(); drawer.refresh();
}
// Changing a quiz's language also renames teams that still carry a default name ("Team 2" -> "Equipo 2").
function setGameLang(l) {
  if (!LANGS.includes(l) || quiz.lang === l) return;
  quiz.lang = l; markQuiz();
  const words = LANGS.map(x => I18N[x].teamN.replace('{n}', '').trim());
  game.teams.forEach(tm => { const m = tm.name.match(/^(.+) (\d+)$/); if (m && words.includes(m[1])) tm.name = tr(l, 'teamN', { n: m[2] }); });
  markGame(); renderAll(); drawer.refresh();
}

// ============================================================== BOOT
function bindStatic() {
  $('menuBtn').onclick = () => drawer.open();
  $('drawerClose').onclick = () => drawer.close();
  $('drawerBack').onclick = () => drawer.back();
  $('scrim').onclick = () => drawer.close();
  $('resultsBtn').onclick = () => showResults();
  $('fullBtn').onclick = toggleFullscreen;
  ['fullscreenchange', 'webkitfullscreenchange'].forEach(ev => document.addEventListener(ev, updateFullIcon));
  $('revealBtn').onclick = () => flipCard(true);
  $('flipBackBtn').onclick = () => flipCard(false);
  $('closeQuestion').onclick = closeQuestion;
  $('editQuestionBtn').onclick = () => { const id = activeItem; drawer.open('edit', { focus: id }); };
  ['questionImage', 'answerImage'].forEach(k => { $(k).onclick = () => { $('lightboxImg').src = $(k).src; show($('lightbox')); }; });
  $('lightbox').onclick = () => hide($('lightbox'));
  $('closeTeacher').onclick = () => hide($('teacherOverlay'));
  $('printBtn').onclick = () => window.print();
  $('jokerReveal').addEventListener('click', finishJokerReveal);
  $('resultsBack').onclick = hideResults;
  $('resultsNewGame').onclick = newGameFlow;
  $('resultsEnd').onclick = endGame;
  $('snackUndo').onclick = undo;
  $('importInput').addEventListener('change', e => { const f = e.target.files && e.target.files[0]; importFile(f); });
  [$('quizOverlay'), $('teacherOverlay')].forEach(el => el.addEventListener('click', e => { if (e.target === el) { if (el === $('quizOverlay')) closeQuestion(); else hide(el); } }));
  $('resultsOverlay').addEventListener('click', e => { if (e.target === $('resultsOverlay')) hideResults(); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      if (modalClose) { modalCancel(); return; }
      if ($('lightbox').classList.contains('active')) { hide($('lightbox')); return; }
      if ($('jokerReveal').classList.contains('visible')) { finishJokerReveal(); return; }
      if ($('resultsOverlay').classList.contains('visible')) { hideResults(); return; }
      if ($('quizOverlay').classList.contains('active')) { closeQuestion(); return; }
      if ($('teacherOverlay').classList.contains('active')) { hide($('teacherOverlay')); return; }
      if (drawer.isOpen()) { if (drawer.stack.length > 1) drawer.back(); else drawer.close(); }
      return;
    }
    if ((e.key === ' ' || e.key === 'Enter') && activeItem && !modalClose && !drawer.isOpen() && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && !(e.key === 'Enter' && $('quizOverlay').contains(e.target))) { e.preventDefault(); flipCard(); }
  });
}
function detectInversion() {
  try {
    const f = [document.documentElement, document.body].map(el => getComputedStyle(el).filter || '').find(x => /invert/i.test(x));
    document.body.classList.toggle('host-inverted', !!f);
    if (f) document.body.style.setProperty('--counter-filter', f);
  } catch (e) {}
}
async function boot() {
  try { await Store.init(); } catch (e) {}
  let all = {};
  try { all = await Store.getAll(); } catch (e) {}
  const meta = all.meta && typeof all.meta === 'object' ? all.meta : {};
  // First start: German, 30-second countdown.
  settings.sound = typeof meta.sound === 'boolean' ? meta.sound : true;
  settings.timer = TIMER_STEPS.includes(meta.timer) ? meta.timer : 30;
  settings.jokers = typeof meta.jokers === 'boolean' ? meta.jokers : true;
  (Array.isArray(meta.order) ? meta.order : []).forEach(id => {
    if (quizzes[id]) return;
    const q = sanitizeQuiz(all['quiz:' + id]);
    if (q && q.id === id) { quizzes[id] = q; store.order.push(id); games[id] = sanitizeGame(all['game:' + id], q); }
  });
  // Default quizzes: all of them on a new device; on an existing one only those it does not have yet (matched by title), once.
  const seeded = Number.isInteger(meta.seed) ? meta.seed : 0;
  if (seeded < SEED_VERSION || !store.order.length) {
    const have = new Set(Object.values(quizzes).map(q => q.topic.trim().toLowerCase()));
    defaultQuizzes().forEach(q => {
      if (have.has(q.topic.trim().toLowerCase())) return;
      quizzes[q.id] = q; games[q.id] = newGame(q); store.order.push(q.id); markQuiz(q.id); markGame(q.id);
    });
  }
  store.activeId = quizzes[meta.activeId] ? meta.activeId : store.order[0];
  quiz = quizzes[store.activeId]; game = games[quiz.id]; ensureTurn(game); reindex(); ensureJokers(quiz, game);
  markMeta(); markGame();
  bindStatic(); renderAll(); renderBoard(true); resetLead(); updateFullIcon();
  document.body.classList.add('ready');
  detectInversion(); setTimeout(detectInversion, 1200);
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch (e) {}
  window.__cq = { get quiz() { return quiz; }, get game() { return game; }, get settings() { return settings; }, parseTable, ensureJokers, jokerCount, flush, store, quizzes, games, teamScore, isComplete, startGame, get mode() { return Store.mode; } };
}
boot();
})();
