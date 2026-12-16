// @ts-check
// ------------------------------------------------------------ rules: award ceremony for every team (C3, Etappe 8)
// Pure functions on the recorded answers: the points race (scores after every answer) and one award per team.
// The screen (09-results.js) only turns them into bars, cards and texts.

/** Answers of the board in the order they were given. @param {RuleState} st @returns {{ id: string, e: Played, c: number, r: number }[]} */
function playsIn(st) {
  /** @type {{ id: string, e: Played, c: number, r: number }[]} */ const out = [];
  st.index.forEach((p, id) => { const e = st.game.played[id]; if (e) out.push({ id, e, c: p.c, r: p.r }); });
  return out.sort((a, b) => (a.e.at || 0) - (b.e.at || 0));
}
// Points race: the scores after each answer, the corrections typed in by hand (adjust) at the end, so the last step is the final score.
/** @param {RuleState} st @returns {Record<string, number>[]} */
function raceIn(st) {
  const g = st.game; /** @type {Record<string, number>} */ const run = {}; g.teams.forEach(tm => { run[tm.id] = 0; });
  /** @type {Record<string, number>[]} */ const steps = [Object.assign({}, run)];
  playsIn(st).forEach(p => { g.teams.forEach(tm => { run[tm.id] += allocOf(p.e, tm.id); }); steps.push(Object.assign({}, run)); });
  if (g.teams.some(tm => tm.adjust)) { g.teams.forEach(tm => { run[tm.id] += tm.adjust || 0; }); steps.push(Object.assign({}, run)); }
  return steps;
}

// Marks along the race (Tim, 16.12.2026: joker stars showed, used power-ups didn't): `i` = the step of `raceIn` after that
// answer, `t` = team, `kind` = 'joker' (the team won points on a joker) or the power-up the team used on it (turbo, swap,
// second, extra, radar), whatever the outcome.
/** @param {RuleState} st @returns {{ i: number, t: string, kind: string }[]} */
function raceMarksIn(st) {
  const ids = st.game.teams.map(tm => tm.id); /** @type {{ i: number, t: string, kind: string }[]} */ const out = [];
  const add = (/** @type {number} */ i, /** @type {string | undefined} */ t, /** @type {string} */ kind) => { if (t && ids.includes(t)) out.push({ i, t, kind }); };
  playsIn(st).forEach((p, k) => {
    const e = p.e, i = k + 1;
    if (e.jk) ids.forEach(t => { if (allocOf(e, t) > 0) add(i, t, 'joker'); });
    (e.tb || []).forEach(t => add(i, t, 'turbo'));
    if (e.sw) add(i, e.turn, 'swap');
    add(i, e.sc, 'second');
    if (e.xt) add(i, e.turn, 'extra');
    add(i, e.rd, 'radar');
  });
  return out;
}

// Every kind of award: the team's value (higher is better) or null when it has not earned it. `top`: only for the best team,
// not as a personal fact (a text like "most points" would be wrong otherwise). Facts beyond the value go in `x`.
/** @typedef {{ v: number, n: number, x?: Record<string, number | string> }} AwardFact */
/** @typedef {{ kind: string, tm: Team, n: number, x: Record<string, number | string>, best: boolean }} Award */
const AWARD_KINDS = ['fast', 'big', 'joker', 'streak', 'cat', 'steal', 'rescue', 'brave', 'accurate', 'comeback', 'finish'];
/** Facts per kind and team. @param {RuleState} st @returns {Record<string, Record<string, AwardFact | null>>} */
function awardFacts(st) {
  const g = st.game, plays = playsIn(st), top = Math.max(...st.quiz.points), ids = g.teams.map(tm => tm.id);
  /** @type {Record<string, Record<string, AwardFact | null>>} */ const f = {};
  AWARD_KINDS.forEach(k => { f[k] = {}; ids.forEach(t => { f[k][t] = null; }); });
  const own = (/** @type {Played} */ e) => !!e.turn && entryMode(e, st.settings).countsTurns;
  const right = (/** @type {Played} */ e, /** @type {string} */ t) => allocOf(e, t) > 0;
  const sole = (/** @type {Played} */ e) => { const w = ids.filter(t => right(e, t)); return w.length === 1 ? w[0] : null; };
  /** @param {string} k @param {string} t @param {AwardFact} fact */
  const put = (k, t, fact) => { const o = f[k][t]; if (!o || fact.v > o.v) f[k][t] = fact; };
  // per answer
  const count = (/** @type {string} */ k, /** @type {string} */ t) => { const o = f[k][t]; f[k][t] = { v: (o ? o.v : 0) + 1, n: (o ? o.n : 0) + 1 }; };
  /** @type {Record<string, { right: number, total: number, streak: number, best: number }>} */ const acc = {};
  ids.forEach(t => { acc[t] = { right: 0, total: 0, streak: 0, best: 0 }; });
  /** @type {Record<string, Record<number, number>>} */ const cats = {}; ids.forEach(t => { cats[t] = {}; });
  plays.forEach(p => {
    const e = p.e, w = sole(e);
    if (own(e) && !(e.ps && e.ps.length) && w === e.turn && e.rt != null && e.rt >= 2000 && e.rt < 600000) put('fast', w, { v: -e.rt, n: Math.round(e.rt / 1000) });
    ids.forEach(t => { const v = allocOf(e, t); if (v >= top) put('big', t, { v, n: v, x: { cat: p.c } }); });
    if (e.jk && w) count('joker', w);
    if (own(e)) {
      const t = /** @type {string} */ (e.turn);
      if (t in acc) {
        const ok = right(e, t) && !(e.ps && e.ps.length);
        acc[t].total++; if (ok) acc[t].right++;
        acc[t].streak = ok ? acc[t].streak + 1 : 0; acc[t].best = Math.max(acc[t].best, acc[t].streak);
        if (baseValueAt(st, p.id) >= top && st.quiz.points.length > 1) count('brave', t);
      }
      ids.forEach(x => { if (x !== t && right(e, x)) count(e.ps && e.ps.includes(x) ? 'rescue' : 'steal', x); });
    } else ids.forEach(t => {
      const ok = right(e, t); acc[t].total++; if (ok) acc[t].right++;
      acc[t].streak = ok ? acc[t].streak + 1 : 0; acc[t].best = Math.max(acc[t].best, acc[t].streak);
    });
    // won questions per category (MODES.winners): every team that was right, or only a sole winner
    (entryMode(e, st.settings).winners === 'all' ? ids.filter(t => right(e, t)) : w ? [w] : []).forEach(t => { cats[t][p.c] = (cats[t][p.c] || 0) + 1; });
  });
  ids.forEach(t => {
    const a = acc[t];
    if (a.best >= STREAK_MIN) f.streak[t] = { v: a.best, n: a.best };
    if (a.total >= 3 && a.right / a.total >= 0.6) f.accurate[t] = { v: a.right / a.total + a.total / 1000, n: a.right, x: { total: a.total } };
    Object.keys(cats[t]).forEach(k => {
      const c = Number(k), n = cats[t][c], total = st.quiz.categories[c].items.length;
      if (n >= 3 || (n >= 2 && n === total)) put('cat', t, { v: n / total + n / 1000, n, x: { total, cat: c } });
    });
  });
  ['brave'].forEach(k => ids.forEach(t => { const o = f[k][t]; if (o && o.n < 2) f[k][t] = null; }));
  // comeback: the biggest gap to the front that the team closed by the end (at least the dearest question)
  const race = raceIn(st), last = race[race.length - 1], front = Math.max(...ids.map(t => last[t]));
  ids.forEach(t => {
    let gap = 0; race.forEach(s => { gap = Math.max(gap, Math.max(...ids.map(x => s[x])) - s[t]); });
    const closed = gap - (front - last[t]);
    if (closed >= top && gap >= top) f.comeback[t] = { v: closed, n: closed, x: { gap, won: last[t] === front ? 1 : 0 } };
  });
  // strong finish: points in the last third of the answers
  const from = plays.length - Math.max(1, Math.round(plays.length / 3));
  ids.forEach(t => { let s = 0; plays.slice(from).forEach(p => { s += allocOf(p.e, t); }); if (s > 0 && plays.length >= 6) f.finish[t] = { v: s, n: s }; });
  return f;
}
// One award per team (C3, Etappe 8: "jedes Team eine Auszeichnung, auch der letzte Platz"): first the titles a team holds alone
// (best of all teams in that kind), matched so that as many teams as possible get one; then for the others the kind in which
// they come out best among the kinds left (a true fact about the team); then their best moment (biggest single catch) and
// finally "team spirit". Every kind once, except the last two. Ties between equal choices at random.
/** @param {RuleState} st @returns {Award[]} in the order of the teams */
function awardsIn(st) {
  const g = st.game, f = awardFacts(st), ids = g.teams.map(tm => tm.id), byId = new Map(g.teams.map(tm => [tm.id, tm]));
  /** @type {Record<string, string[]>} titles each team holds alone */ const titles = {}; ids.forEach(t => { titles[t] = []; });
  AWARD_KINDS.forEach(k => {
    const has = ids.filter(t => f[k][t]); if (!has.length) return;
    const max = Math.max(...has.map(t => /** @type {AwardFact} */ (f[k][t]).v)), best = has.filter(t => /** @type {AwardFact} */ (f[k][t]).v === max);
    if (best.length === 1) titles[best[0]].push(k);
  });
  // matching teams ↔ titles (augmenting paths; small enough to try every team)
  /** @type {Record<string, string>} kind → team */ const owner = {};
  /** @param {string} t @param {Set<string>} seen @returns {boolean} */
  const tryTeam = (t, seen) => {
    for (const k of shuffle(titles[t].slice())) {
      if (seen.has(k)) continue; seen.add(k);
      if (!owner[k] || tryTeam(owner[k], seen)) { owner[k] = t; return true; }
    }
    return false;
  };
  shuffle(ids.slice()).forEach(t => tryTeam(t, new Set()));
  /** @type {Record<string, Award>} */ const out = {};
  Object.keys(owner).forEach(k => { const t = owner[k], fact = /** @type {AwardFact} */ (f[k][t]); out[t] = { kind: k, tm: /** @type {Team} */ (byId.get(t)), n: fact.n, x: fact.x || {}, best: true }; });
  const used = new Set(Object.keys(owner));
  // place of the team within a kind (1 = best), for the personal facts
  /** @param {string} k @param {string} t */
  const placeIn = (k, t) => { const v = /** @type {AwardFact} */ (f[k][t]).v; return 1 + ids.filter(x => f[k][x] && /** @type {AwardFact} */ (f[k][x]).v > v).length; };
  const scores = raceIn(st).pop() || {};
  ids.filter(t => !out[t]).sort((a, b) => scores[a] - scores[b]).forEach(t => {
    const ks = shuffle(AWARD_KINDS.filter(k => !used.has(k) && f[k][t])).sort((a, b) => placeIn(a, t) - placeIn(b, t));
    if (!ks.length) return;
    const k = ks[0], fact = /** @type {AwardFact} */ (f[k][t]); used.add(k);
    out[t] = { kind: k, tm: /** @type {Team} */ (byId.get(t)), n: fact.n, x: fact.x || {}, best: placeIn(k, t) === 1 };
  });
  // fallbacks: the biggest single catch, otherwise team spirit
  const plays = playsIn(st);
  ids.filter(t => !out[t]).forEach(t => {
    let bestV = 0, cat = 0; plays.forEach(p => { const v = allocOf(p.e, t); if (v > bestV) { bestV = v; cat = p.c; } });
    out[t] = bestV > 0 ? { kind: 'moment', tm: /** @type {Team} */ (byId.get(t)), n: bestV, x: { cat }, best: false }
      : { kind: 'spirit', tm: /** @type {Team} */ (byId.get(t)), n: 0, x: {}, best: false };
  });
  return ids.map(t => out[t]);
}
