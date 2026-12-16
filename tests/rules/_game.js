// Helpers for the rule tests: a quiz and a game in the saved format, and a whole game played by the rules alone.
'use strict';
const assert = require('node:assert/strict');

/** A quiz with filled questions. cats × points, ids c0…, q0_0 (category_row). */
function makeQuiz(cats, points) {
  points = points || [100, 200, 300, 400, 500];
  const categories = [];
  for (let c = 0; c < cats; c++) categories.push({ id: 'c' + c, name: 'Kat ' + c, items: points.map((_, r) => ({ id: 'q' + c + '_' + r, q: 'Frage ' + c + '/' + r, a: 'Antwort', img: '', aimg: '', type: 'open', opts: [], tf: null })) });
  return { id: 'quiz1', topic: 'Test', lang: 'de', points, categories, updated: 1 };
}
/** A started game with n teams T0…, team T0 on turn, no jokers. */
function makeGame(R, n) {
  const g = { teams: Array.from({ length: n }, (_, i) => ({ id: 'T' + i, name: 'Team ' + (i + 1), adjust: 0 })), played: {}, jokers: [],
    finishedShown: false, decidedShown: false, ended: false, started: true, turnSet: false, turn: 'T0' };
  R.clearPowerUps(g); g.pass = null;
  return g;
}
function settings(o) { return Object.assign({ sound: false, timer: 0, jokers: true, allAnswer: false, powerUps: true, finale: false }, o || {}); }
function state(R, q, g, s) { return { quiz: q, game: g, settings: s, index: R.indexQuiz(q) }; }

// Checks that must hold at any moment of any game.
function invariants(R, st, label) {
  const g = st.game;
  for (const tm of g.teams) {
    let sum = tm.adjust || 0; for (const id in g.played) sum += R.allocOf(g.played[id], tm.id);
    assert.equal(R.scoreOf(g, tm), sum, label + ': score = correction + all points');
  }
  const ids = new Set(g.teams.map(tm => tm.id)), holders = new Map();
  const hold = (t, what) => { assert.ok(ids.has(t), label + ': power-up of an unknown team'); assert.ok(!holders.has(t), label + ': two power-ups for ' + t + ' (' + holders.get(t) + ', ' + what + ')'); holders.set(t, what); };
  Object.keys(g.pu).forEach(t => hold(t, 'held ' + g.pu[t]));
  Object.keys(g.pu).forEach(t => assert.ok(R.modeOf(st.settings).puKinds.includes(g.pu[t]), label + ': held kind not in this mode: ' + g.pu[t]));
  g.turbo.forEach(t => hold(t, 'turbo on'));
  if (g.extra) hold(g.extra, 'extra on');
  for (const id in g.played) {
    const e = g.played[id];
    assert.ok(!(e.jk && e.tb && e.tb.length), label + ': turbo on a joker question ' + id);
    if (e.base) assert.ok(e.sw, label + ': swapped value without the swapped question');
    if (e.rd) assert.ok(e.jk, label + ': joker radar on a question without a joker');
    if (e.fn) assert.ok(st.settings.finale, label + ': Endspurt while it is off');
  }
  assert.ok(g.jokers.every(id => st.index.has(id)), label + ': joker on a field that does not exist');
  assert.equal(new Set(g.jokers).size, g.jokers.length, label + ': joker twice on one field');
}

/**
 * Plays a whole game by the rules, the way the app does it: the team on turn uses a held power-up at the first chance
 * (turbo/extra on the board, swap/second on the card), picks a question (lower values a bit earlier), answers with its
 * strength (40–85 %), with o.steal another team steals now and then; with "all answer" every team answers. Every answer goes
 * through settleAnswer, like in the app. Returns { st, gifts: [[answer, kind, team index, behind]], answers, decided (team or null) }.
 * o: { teams, cats, all, jokers, powerUps, finale, steal, pass: pass on and tap options (passPlay), mc: some questions with options,
 *   check: run invariants after every step, rand }
 */
function playGame(R, o) {
  const rand = o.rand || Math.random;
  const q = makeQuiz(o.cats || 6), g = makeGame(R, o.teams), s = settings({ allAnswer: !!o.all, jokers: o.jokers !== false, powerUps: o.powerUps !== false, finale: !!o.finale });
  // o.mc: every third question multiple choice (4 options, one right), every fifth true/false
  if (o.mc) q.categories.forEach((c, ci) => c.items.forEach((it, ri) => { const k = ci * 7 + ri;
    if (k % 5 === 0) { it.type = 'tf'; it.tf = k % 2 === 0; } else if (k % 3 === 0) { it.type = 'mc'; it.opts = ['A', 'B', 'C', 'D'].map((t, i) => ({ t, ok: i === k % 4 })); } }));
  const st = state(R, q, g, s);
  R.dealJokers(q, g, s.jokers);
  const skill = g.teams.map(() => 0.4 + rand() * 0.45), gifts = [];
  const order = [...st.index.keys()].map(id => ({ id, k: st.index.get(id).r + (rand() - 0.5) * 3 })).sort((a, b) => a.k - b.k).map(x => x.id);
  const mode = R.modeOf(s), at = { t: 1000 };
  let answers = 0, decided = null;
  while (!R.completeIn(st)) {
    const tm = g.teams.find(x => x.id === g.turn);
    const ti = g.teams.indexOf(tm);
    // power-ups that work on the board: the turbo (any team in "all answer"), the extra turn
    g.teams.forEach(x => { const k = g.pu[x.id]; if (k && (k === 'turbo' || k === 'extra') && R.puUsableAt(st, x, k, { busy: false, board: true, question: null }).ok) { delete g.pu[x.id]; if (k === 'turbo') g.turbo.push(x.id); else g.extra = x.id; } });
    let id = order.find(x => !g.played[x]);
    let boost = null;
    // the joker radar: on the board in the team's own turn; the team then takes the joker it found (it may pick another one)
    if (g.pu[tm.id] === 'radar' && R.puUsableAt(st, tm, 'radar', { busy: false, board: true, question: null }).ok) { delete g.pu[tm.id]; id = R.radarFind(st, tm); boost = 'radar'; }
    const k = g.pu[tm.id];
    if (k === 'swap' || k === 'second') {
      if (R.puUsableAt(st, tm, k, { busy: false, board: false, question: id }).ok) {
        delete g.pu[tm.id]; boost = k;
        if (k === 'swap') { const c = R.swapPool(st, id); const to = c[Math.floor(rand() * c.length)]; R.swapIn(st, tm, id, to); id = to; }
        else g.second = { id, team: tm.id };
      }
    }
    if (o.check) invariants(R, st, 'before answer ' + answers);
    const row = st.index.get(id).r;
    const p = i => { let x = Math.max(0.1, skill[i] - 0.07 * row); if (i === ti && boost === 'second') x += (1 - x) * x * 0.6; if (i === ti && boost === 'swap') x = Math.min(0.95, x + 0.1); return x; };
    let alloc = {};
    if (o.pass && !mode.pick) alloc = passPlay(R, st, id, rand, p);
    else if (mode.pick) g.teams.forEach((x, i) => { alloc[x.id] = rand() < p(i) ? R.valueForTeam(st, id, x.id) : 0; });
    else if (rand() < p(ti)) alloc[tm.id] = R.valueForTeam(st, id, tm.id);
    else if (o.steal && g.teams.length > 1 && rand() < 0.3) { const x = g.teams[(ti + 1 + Math.floor(rand() * (g.teams.length - 1))) % g.teams.length]; alloc[x.id] = R.valueForTeam(st, id, x.id); }
    // the same step as record() in the app: book, then finished? decided (shown once)? otherwise the catch-up check
    const res = R.settleAnswer(st, id, alloc, { at: at.t++, timing: null, leader: null });
    answers++;
    if (o.check) invariants(R, st, 'after answer ' + answers);
    if (R.answerEvent(res, 'finished')) break;
    const dec = R.answerEvent(res, 'decided');
    if (dec) { g.decidedShown = true; decided = dec.tm; continue; }
    const top = Math.max(...g.teams.map(x => R.scoreOf(g, x)));
    const pu = R.answerEvent(res, 'powerUps');
    if (pu) pu.gifts.forEach(x => {
      assert.ok(R.scoreOf(g, x.tm) < top, 'the leader never gets a power-up');
      assert.ok(mode.puKinds.includes(x.kind), 'only kinds of the mode');
      gifts.push([answers, x.kind, g.teams.indexOf(x.tm)]);
    });
    if (o.check) invariants(R, st, 'after check ' + answers);
  }
  return { st, gifts, answers, decided };
}
// One question in "one team on turn" with passing (o.pass): open questions go on now and then after a wrong answer; options are
// tapped (right with the team's strength, else a random option left), struck, passed on, a held second chance is used.
function passPlay(R, st, id, rand, p) {
  const g = st.game, team = () => R.answeringAt(st, id), idx = t => g.teams.findIndex(x => x.id === t);
  for (let guard = 0; guard < 20; guard++) {
    const t = team();
    if (R.tapsOptionsAt(st, id)) {
      const ok = R.optionsOk(st.index.get(id).item), left = ok.map((v, i) => i).filter(i => R.canTapAt(st, id, i));
      const right = left.find(i => ok[i]), wrong = left.filter(i => !ok[i]);
      const i = rand() < p(idx(t)) || !wrong.length ? right : wrong[Math.floor(rand() * wrong.length)];
      const r = R.tapOptionAt(st, id, i);
      assert.ok(r, 'a tappable option');
      if (r.right) return { [t]: R.valueForTeam(st, id, t) };
      if (r.end) return {};
      if (R.secondLeftAt(st, id)) { delete g.pu[t]; g.second = { id, team: t }; R.retryAt(st, id); continue; }
      if (R.canPassAt(st, id) && rand() < 0.8) { const to = R.passOnAt(st, id); assert.ok(to && to !== g.turn); continue; }
      return {};
    }
    if (rand() < p(idx(t))) return { [t]: R.valueForTeam(st, id, t) };
    if (R.canPassAt(st, id) && rand() < 0.6) { const to = R.passOnAt(st, id); assert.ok(to && to !== g.turn); continue; }
    return {};
  }
  throw new Error('passing did not end');
}
module.exports = { makeQuiz, makeGame, settings, state, invariants, playGame };
