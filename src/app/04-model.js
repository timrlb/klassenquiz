// @ts-check
// ---------------------------------------------------------------- model
/** @returns {Item} */
function blankItem() { return { id: uid('i'), q: '', a: '', ex: '', img: '', aimg: '', type: 'open', opts: [], tf: null }; }
const isImgData = x => (typeof x === 'string' && /^data:image\/(png|jpe?g|gif|webp);base64,/i.test(x) ? x : '');
function sanitizeItem(it, fresh) {
  it = it && typeof it === 'object' ? it : {};
  const type = ['open', 'mc', 'tf'].includes(it.type) ? it.type : 'open';
  const opts = Array.isArray(it.opts) ? it.opts.slice(0, 4).map(o => ({ t: str(o && o.t, 240), ok: !!(o && o.ok) })) : [];
  return { id: fresh(it.id, 'i'), q: str(it.q), a: str(it.a), ex: str(it.ex), img: isImgData(it.img), aimg: isImgData(it.aimg), type, opts, tf: typeof it.tf === 'boolean' ? it.tf : null };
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
/** Reads a saved game of quiz q, also old formats; unknown or broken fields are dropped. @param {any} raw @param {Quiz} q @returns {Game} */
function sanitizeGame(raw, q) {
  const g = blankGame([]);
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
      /** @type {Played} */ const e = { alloc };
      if (Number.isSafeInteger(v.at) && v.at > 0) e.at = v.at;
      if (Number.isSafeInteger(v.rt) && v.rt >= 0) e.rt = v.rt;
      if (v.jk === true) e.jk = true;
      if (typeof v.turn === 'string') e.turn = v.turn;
      if (v.all === true) e.all = true;
      // Power-ups on this question: turbo teams (doubled), swapped-in question (counts the chosen question's value), second chance, extra turn.
      if (Array.isArray(v.tb)) { const tb = v.tb.filter(x => typeof x === 'string'); if (tb.length) e.tb = tb; }
      if (Number.isSafeInteger(v.base) && v.base > 0) e.base = v.base;
      if (typeof v.sw === 'string') e.sw = v.sw;
      if (typeof v.sc === 'string') e.sc = v.sc;
      if (v.xt === true) e.xt = true;
      if (typeof v.rd === 'string') e.rd = v.rd;   // joker radar (Dec 2026)
      if (v.fn === true) e.fn = true;              // played in the Endspurt: counts double (Dec 2026)
      // passed on to these teams (Etappe 7)
      if (Array.isArray(v.ps)) { const ps = v.ps.filter((x, i, a) => typeof x === 'string' && a.indexOf(x) === i); if (ps.length) e.ps = ps; }
      g.played[k] = e;
    }
  }
  if (raw && Array.isArray(raw.jokers)) g.jokers = raw.jokers.filter(x => typeof x === 'string');
  readPowerUps(raw, g);
  readPass(raw, g);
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
/** @param {string} [topic] @param {string} [lang] @returns {Quiz} */
function makeQuiz(topic, lang) {
  const points = [100, 200, 300, 400, 500];
  /** @type {Quiz} */
  const q = { id: uid('q'), topic: topic || '', lang: /** @type {Lang} */ (lang && LANGS.includes(lang) ? lang : 'de'), points, categories: [], updated: Date.now() };
  for (let i = 0; i < 5; i++) q.categories.push({ id: uid('c'), name: t('categoryN', { n: i + 1 }), items: points.map(blankItem) });
  return q;
}
// Bump SEED_VERSION when DEFAULT_QUIZZES gains new quizzes: existing installations then get the missing ones once.
const SEED_VERSION = 3;
// Former titles of default quizzes, so a device with the old title never gets the quiz a second time.
const SEED_OLD_TOPICS = { 'wortarten, satzglieder & kommata (deutsch 6)': ['wortarten, satzglieder & kommas (deutsch 6)'] };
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
/** @param {Quiz} q @param {Team[]} [teams] @returns {Game} */
function newGame(q, teams) { const g = blankGame(teams || defaultTeams(q && q.lang)); g.turn = randomTeam(g); ensureJokers(q, g); return g; }
/** An empty game with these teams: nothing played, no jokers, no power-ups, not started. @param {Team[]} teams @returns {Game} */
function blankGame(teams) {
  return { teams, played: {}, jokers: [], pu: {}, puDone: 0, puLast: 0, turbo: [], extra: null, seen: [], swap: null, second: null, radar: null, pass: null,
    started: false, turn: null, finishedShown: false, decidedShown: false, ended: false };
}
// Open jokers of the game in which they were just switched off (not saved): switching on again restores them.
/** @type {{ game: Game, ids: string[] } | null} */ let parkedJokers = null;
// Same game object, fresh round: scores, flags and jokers reset; a random team starts.
function resetGame(g) { g.played = {}; g.teams.forEach(tm => { tm.adjust = 0; }); g.finishedShown = false; g.decidedShown = false; g.ended = false; g.started = false; g.turnSet = false; g.jokers = []; clearPowerUps(g); g.pass = null; g.turn = randomTeam(g); if (parkedJokers && parkedJokers.game === g) parkedJokers = null; }
function hasContent(it) { return !!(it.q.trim() || it.a.trim() || it.ex.trim() || it.img || it.aimg || it.opts.some(o => o.t.trim())); }
// The explanation ("Warum?", Etappe 6): open questions keep it in `ex` next to their solution `a`; multiple choice and
// true/false have always used `a` for it, so their saved data stays as it was (also readable by older versions).
/** @param {Item} it */
function itemExpl(it) { return it.type === 'open' ? it.ex : it.a; }
function mcOptions(it) { return it.opts.filter(o => o.t.trim()); }
function answerReady(it) {
  if (it.type === 'mc') { const o = mcOptions(it); return o.length >= 2 && o.some(x => x.ok); }
  if (it.type === 'tf') return it.tf !== null;
  return !!(it.a.trim() || it.aimg);
}
function isFilled(it) { return !!(it.q.trim() || it.img); }
function filledCount(q) { let n = 0; q.categories.forEach(c => c.items.forEach(it => { if (isFilled(it)) n++; })); return n; }
function quizName(q) { return (q.topic || '').trim() || t('untitledTopic'); }

