// @ts-check
// -------------------------------------------------------------- storage
// Saved data must never get lost (D1, Dec 2026). IndexedDB first; Safari sometimes leaves the very first open hanging, so a hang
// is retried with a fresh request before the app falls back. If IndexedDB still does not answer, the session runs on localStorage
// with a visible warning (the real quizzes are not there), remembers every key it wrote (FALLBACK marker) and hands these over to
// IndexedDB at the next start that reaches it. A lost connection during the lesson (iPad back from sleep) is opened again.
const Store = (() => {
  const PREFIX = 'classroom-quiz:', FALLBACK = PREFIX + '__fallback';
  let mode = 'memory', fellBack = false, merged = 0; const mem = {};
  /** @type {IDBDatabase | null} */ let db = null;
  function openIDB() {
    return new Promise((res, rej) => {
      try {
        const r = indexedDB.open('classroom-quiz', 1);
        r.onupgradeneeded = () => { r.result.createObjectStore('kv'); };
        r.onsuccess = () => { const d = r.result; d.onversionchange = () => { try { d.close(); } catch (e) {} if (db === d) db = null; }; res(d); };
        r.onerror = () => rej(r.error || new Error('idb'));
        r.onblocked = () => rej(new Error('blocked'));
      } catch (e) { rej(e); }
    });
  }
  function timeout(p, ms) { return Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]); }
  async function connect() {
    // up to three tries with a fresh request (3 + 4 + 5 s)
    for (let i = 0; i < 3; i++) {
      try { const d = await timeout(openIDB(), 3000 + i * 1000); db = d; await timeout(tx('readwrite', s => s.put(1, '__probe')), 3000); return true; }
      catch (e) { try { if (db) db.close(); } catch (er) {} db = null; }
    }
    return false;
  }
  async function init() {
    if (window.indexedDB) {
      if (await connect()) { mode = 'idb'; return; }
      fellBack = true;
    }
    try { localStorage.setItem(PREFIX + '__probe', '1'); localStorage.removeItem(PREFIX + '__probe'); mode = 'ls'; } catch (e) { mode = 'memory'; }
    if (fellBack && mode === 'ls') note(null);
  }
  function tx(type, fn) {
    return new Promise((res, rej) => {
      if (!db) { rej(new Error('closed')); return; }
      const t = db.transaction('kv', type); const s = t.objectStore('kv'); let out;
      const r = fn(s); if (r) r.onsuccess = () => { out = r.result; };
      t.oncomplete = () => res(out); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error || new Error('abort'));
    });
  }
  // One IndexedDB step; on a lost connection or a hang the database is opened again and the step tried once more.
  async function idb(type, fn) {
    try { if (!db) throw new Error('closed'); return await timeout(tx(type, fn), 8000); }
    catch (e) {
      try { if (db) db.close(); } catch (er) {} db = null;
      db = await timeout(openIDB(), 5000);
      return timeout(tx(type, fn), 8000);
    }
  }
  async function readIDB() {
    let out = {};
    await idb('readonly', s => { out = {}; const c = s.openCursor(); c.onsuccess = () => { const cur = c.result; if (cur) { out[cur.key] = cur.value; cur.continue(); } }; });
    return out;
  }
  function readLS(onlyKeys) {
    const out = {};
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || k.indexOf(PREFIX) !== 0 || k === PREFIX + 'settings' || k.indexOf(PREFIX + '__') === 0) continue;
      const key = k.slice(PREFIX.length);
      if (onlyKeys && !onlyKeys.includes(key)) continue;
      try { out[key] = JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) {}
    }
    return out;
  }
  // Fallback session: which keys were written (and which quizzes were only seeded), so the next start can hand them over.
  function marker() { try { const m = JSON.parse(localStorage.getItem(FALLBACK) || 'null'); if (m && typeof m === 'object' && m.keys && typeof m.keys === 'object') return m; } catch (e) {} return null; }
  function note(key, seeded) {
    try {
      const m = marker() || { since: Date.now(), keys: {}, seeded: {} };
      if (!m.seeded || typeof m.seeded !== 'object') m.seeded = {};
      if (key) m.keys[key] = Date.now();
      if (seeded) Object.assign(m.seeded, seeded);
      localStorage.setItem(FALLBACK, JSON.stringify(m));
    } catch (e) {}
  }
  // Changes from a fallback session go into IndexedDB: quizzes and games written there (a seeded sample quiz only if it was
  // changed or played), new quizzes at the end of the order. Settings and the order of the real quizzes stay as they are.
  async function adopt(all) {
    const m = marker(); if (!m) return;
    const keys = Object.keys(m.keys), ls = readLS(keys), seeded = m.seeded || {}, put = {};
    const order = all.meta && Array.isArray(all.meta.order) ? all.meta.order.slice() : null;
    const used = e => !!(e && e.played && typeof e.played === 'object' && Object.keys(e.played).length);
    keys.forEach(k => {
      const v = ls[k]; if (v == null || k === 'meta') return;
      const i = k.indexOf(':'), type = k.slice(0, i), id = k.slice(i + 1);
      if (type !== 'quiz' && type !== 'game') return;
      const q = type === 'quiz' ? v : ls['quiz:' + id];
      if (id in seeded && !all['quiz:' + id] && (!q || q.updated === seeded[id]) && !used(type === 'game' ? v : ls['game:' + id])) return;
      if (type === 'game' && !all['quiz:' + id] && !put['quiz:' + id] && !ls['quiz:' + id]) return;
      put[k] = v;
      if (type === 'quiz' && order && !order.includes(id)) order.push(id);
    });
    if (order && Object.keys(put).some(k => k.indexOf('quiz:') === 0)) put.meta = Object.assign({}, all.meta, { order });
    const ks = Object.keys(put);
    if (ks.length) await idb('readwrite', s => { ks.forEach(k => s.put(put[k], k)); });
    Object.assign(all, put); merged = ks.filter(k => k.indexOf('quiz:') === 0 || k.indexOf('game:') === 0).length;
    // only after IndexedDB has them: the copies in localStorage would be stale at the next fallback
    try { keys.forEach(k => localStorage.removeItem(PREFIX + k)); localStorage.removeItem(FALLBACK); } catch (e) {}
  }
  async function getAll() {
    if (mode === 'idb') {
      // reading may hang like opening: try again, then fall back (never start with an empty list over the real data)
      for (let i = 0; i < 2; i++) {
        try { const all = await readIDB(); try { await adopt(all); } catch (e) {} return all; } catch (e) {}
      }
      db = null; fellBack = true;
      try { localStorage.setItem(PREFIX + '__probe', '1'); localStorage.removeItem(PREFIX + '__probe'); mode = 'ls'; note(null); } catch (e) { mode = 'memory'; }
    }
    if (mode === 'ls') return readLS();
    return clone(mem);
  }
  async function put(k, v) {
    if (mode === 'idb') return idb('readwrite', s => s.put(v, k));
    if (mode === 'ls') { localStorage.setItem(PREFIX + k, JSON.stringify(v)); if (fellBack) note(k); return; }
    mem[k] = clone(v);
  }
  async function del(k) {
    if (mode === 'idb') return idb('readwrite', s => s.delete(k));
    if (mode === 'ls') { localStorage.removeItem(PREFIX + k); return; }
    delete mem[k];
  }
  // boot: sample quizzes added in a fallback session (handed over later only if they were changed or played)
  function seeded(map) { if (fellBack && mode === 'ls') note(null, map); }
  return { init, getAll, put, del, seeded, get mode() { return mode; }, get fellBack() { return fellBack && mode !== 'idb'; }, get merged() { return merged; } };
})();

// ---------------------------------------------------------------- state
/** @type {{ order: string[], activeId: string | null }} */
const store = { order: [], activeId: null };
/** @type {Record<string, Quiz>} */ const quizzes = {};
/** @type {Record<string, Game>} */ const games = {};
/** @type {Settings} */
const settings = { sound: true, timer: 0, jokers: true, allAnswer: false, powerUps: true, finale: true };
// The joker star as it appears in the game (reveal card); also used on the joker settings page.
const STAR_PATH = 'M12 2.8l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 16.8l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z';
// The open quiz and its game: set by boot() before anything else runs, so the rest of the app treats them as always there.
/** @type {Quiz} */ let quiz = /** @type {any} */ (null);
/** @type {Game} */ let game = /** @type {any} */ (null);
/** @type {Map<string, Cell>} */ let itemIndex = new Map();

/** @type {Set<string>} */ const dirty = new Set();
/** @type {any} */ let saveTimer = null;
/** @type {any} */ let retryTimer = null;
let saving = Promise.resolve(), storageWarned = false, retryDelay = 0;
function markQuiz(id) { const q = quizzes[id || quiz.id]; if (!q) return; q.updated = Date.now(); dirty.add('quiz:' + q.id); schedule(); }
function markGame(id) { dirty.add('game:' + (id || quiz.id)); schedule(); }
function markMeta() { dirty.add('meta'); schedule(); }
function schedule() { clearTimeout(saveTimer); saveTimer = setTimeout(flush, 300); }
function flush() {
  clearTimeout(saveTimer);
  const keys = [...dirty]; dirty.clear();
  if (!keys.length) return saving;
  saving = saving.then(async () => {
    const failed = [];
    for (const k of keys) {
      let v;
      if (k === 'meta') v = { order: store.order, activeId: store.activeId, sound: settings.sound, timer: settings.timer, jokers: settings.jokers, allAnswer: settings.allAnswer, powerUps: settings.powerUps, finale: settings.finale, seed: SEED_VERSION };
      else { const i = k.indexOf(':'); const type = k.slice(0, i), id = k.slice(i + 1); v = type === 'quiz' ? quizzes[id] : games[id]; }
      try { if (v === undefined) await Store.del(k); else await Store.put(k, v); }
      catch (e) { failed.push(k); }
    }
    if (failed.length) {
      // A failed write stays in the queue and is tried again (after 2, 4, 8 … at most 30 s, and with every new change).
      failed.forEach(k => dirty.add(k));
      if (!storageWarned) { storageWarned = true; toast(t('storageFull'), 6000); setTimeout(() => { storageWarned = false; }, 20000); }
      retryDelay = Math.min(retryDelay ? retryDelay * 2 : 2000, 30000);
      clearTimeout(retryTimer); retryTimer = setTimeout(flush, retryDelay);
    } else if (!dirty.size) retryDelay = 0;
  });
  return saving;
}
window.addEventListener('pagehide', flush);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });

