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
const settings = { sound: true, timer: 0, jokers: true, allAnswer: false, powerUps: true };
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
      if (k === 'meta') v = { order: store.order, activeId: store.activeId, sound: settings.sound, timer: settings.timer, jokers: settings.jokers, allAnswer: settings.allAnswer, powerUps: settings.powerUps, seed: SEED_VERSION };
      else { const i = k.indexOf(':'); const type = k.slice(0, i), id = k.slice(i + 1); v = type === 'quiz' ? quizzes[id] : games[id]; }
      try { if (v === undefined) await Store.del(k); else await Store.put(k, v); }
      catch (e) { if (!storageWarned) { storageWarned = true; toast(t('storageFull'), 6000); setTimeout(() => { storageWarned = false; }, 20000); } }
    }
  });
  return saving;
}
window.addEventListener('pagehide', flush);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });

