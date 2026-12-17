// @ts-check
// ------------------------------------------------------------ rules (D5)
// The game rules as plain functions: they get the quiz, the game and the settings as a RuleState
// { quiz, game, settings, index } and never touch the screen (Etappe 3, Dec 2026). 04d-rules-bind.js binds them to the
// open quiz for the rest of the app; tests/rules/*.test.js load these files in Node and play thousands of games in a second.
// Here: board, jokers, values, scores, turns, rounds, "decided" and booking an answer. Power-ups: 04c-rules-powerups.js.

// Jokers are a global setting: always double points, count follows the board size.
const JOKER_FACTOR = 2;
/** Position of every question: id → { item, c (category), r (row) }. @param {Quiz} q @returns {Map<string, Cell>} */
function indexQuiz(q) {
  const m = new Map(); q.categories.forEach((c, ci) => c.items.forEach((it, ri) => m.set(it.id, { item: it, c: ci, r: ri }))); return m;
}
// Empty fields (no question text, no picture) cannot be opened in the game (Tim, 17.12.2026), so they are not part of the
// game: no joker, no place in the Endspurt, not needed for the end of the game. A field played before (older versions let
// empty fields be opened) stays in, its points count. Filling a field in the editor brings it in.
/** @param {Item} it */
function filledItem(it) { return !!(it.q.trim() || it.img); }
/** @param {RuleState} st @param {string} id */
function inPlayAt(st, id) { const p = st.index.get(id); return !!p && (!!st.game.played[id] || filledItem(p.item)); }
/** Number of fields in the game (see filledItem). @param {RuleState} st */
function boardSize(st) { let n = 0; st.index.forEach((p, id) => { if (inPlayAt(st, id)) n++; }); return n; }
/** The fields in the game (filled or played before). @param {Quiz} q @param {Game} g @returns {{ id: string, c: number, r: number }[]} */
function cellsOf(q, g) { /** @type {{ id: string, c: number, r: number }[]} */ const out = []; q.categories.forEach((c, ci) => c.items.forEach((it, ri) => { if (filledItem(it) || g.played[it.id]) out.push({ id: it.id, c: ci, r: ri }); })); return out; }
// About every sixth field hides a joker: 25 fields → 4, 30 → 5, 64 → 10.
/** @param {number} cells */
function jokerCount(cells) { return clamp(Math.round(cells / 6), 0, 10); }

// Hidden jokers: spread evenly over all point values. Every row gets the same number (5 jokers on 5 rows: one each; 4 on
// 5 rows: one row without, chosen at random), the rows with the fewest jokers are filled first, ties at random. At most one
// per category (when there are no more jokers than categories). Tim, Dec 2026: teams often start with the highest values,
// so jokers missing on 400/500 meant no jokers early and one every turn at the end. Before that they leaned towards low
// values (weights rows + 2 − index): no joker on 400 and 500 in about 13 % of the games, none on 500 in half of them.
// Played jokers stay as they were and count for their row.
// Before the first answer the full number is dealt. Once questions have been played, jokers are only added on
// request (switching them on, changing the board: deal) and only in proportion to the open fields: switching on with
// 5 of 30 fields left adds 1 joker, not 5. A plain reload never adds any.
/** @param {Quiz} q @param {Game} g @param {boolean} on jokers switched on @param {boolean} [deal] */
function dealJokers(q, g, on, deal) {
  const cells = cellsOf(q, g); const byId = new Map(cells.map(x => [x.id, x]));
  let keep = g.jokers.filter((id, i, arr) => byId.has(id) && arr.indexOf(id) === i);
  // Switched off: open jokers disappear, played ones stay on record (their points are already booked).
  if (!on) { g.jokers = keep.filter(id => g.played[id]); return; }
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
    const capC = Math.ceil(want / cols);
    // One pass: always a random open field in a row with the fewest jokers, skipping full categories.
    /** @param {number} relax */
    const deal1 = relax => {
      const rc = new Array(rows).fill(0), cc = new Array(cols).fill(0);
      keep.forEach(id => { const p = /** @type {{ c: number, r: number }} */ (byId.get(id)); rc[p.r]++; cc[p.c]++; });
      /** @type {string[]} */ const picks = [];
      const pool = shuffle(cand.slice());
      while (picks.length < need && pool.length) {
        let best = -1;
        pool.forEach((x, i) => { if (cc[x.c] < capC + relax && (best < 0 || rc[x.r] < rc[pool[best].r])) best = i; });
        if (best < 0) break;
        const x = pool.splice(best, 1)[0];
        picks.push(x.id); rc[x.r]++; cc[x.c]++;
      }
      return picks;
    };
    /** @type {string[] | null} */ let chosen = null;
    for (let relax = 0; relax < 12 && !chosen; relax++) {
      for (let attempt = 0; attempt < 20 && !chosen; attempt++) {
        const picks = deal1(relax);
        if (picks.length === Math.min(need, cand.length)) chosen = picks;
      }
    }
    keep = keep.concat(chosen || deal1(cand.length));
  }
  g.jokers = keep;
}

/** Is there a joker on this question? Played: as recorded. Open: only while jokers are switched on. @param {RuleState} st @param {string} id */
function jokerAt(st, id) { const g = st.game, e = g.played[id]; return e ? !!e.jk || g.jokers.includes(id) : st.settings.jokers && g.jokers.includes(id); }
/** A swapped-in question counts the value of the question that was chosen first. @param {RuleState} st @param {string} id */
function baseValueAt(st, id) {
  const g = st.game, e = g.played[id]; if (e && e.base) return e.base;
  if (!e && g.swap && g.swap.to === id) return g.swap.base;
  const p = st.index.get(id); return p ? st.quiz.points[p.r] : 0;
}
// Endspurt (Tim, 16.12.2026: once the 400s and 500s were gone, a lead could hardly be caught up): when only the last third of
// the questions is open (30 → the last 10), every question counts double, for every team and in both modes. A switch on the game
// mode page, on by default; boards with fewer than 6 questions have none. Played questions keep it as recorded (fn), so a later
// correction, an undo or switching it off keep the points right. With a joker or a turbo at most ×4 (a turbo never doubles a joker).
const FINALE_FACTOR = 2;
/** How many questions the Endspurt has: a third of the board, none below 6 questions. @param {RuleState} st */
function finaleSize(st) { const n = boardSize(st); return n >= 6 ? Math.round(n / 3) : 0; }
/** Is the game in its Endspurt now (the open questions count double)? @param {RuleState} st */
function inFinale(st) {
  if (!st.settings.finale) return false;
  const k = finaleSize(st), open = boardSize(st) - playedIn(st);
  return k > 0 && open > 0 && open <= k;
}
/** Does this question count double for the Endspurt? Played: as recorded; open: while the game is in its Endspurt. @param {RuleState} st @param {string} id */
function finaleAt(st, id) { const e = st.game.played[id]; return e ? !!e.fn : inFinale(st); }
/** Value of the question with its joker and the Endspurt (not the turbo: see valueForTeam). @param {RuleState} st @param {string} id */
function valueAt(st, id) { return baseValueAt(st, id) * (jokerAt(st, id) ? JOKER_FACTOR : 1) * (finaleAt(st, id) ? FINALE_FACTOR : 1); }
// Countdown per question (Tim, 16.12.2026: one switch instead of a choice of seconds, the time follows the question):
// true/false 15 s, multiple choice 20 s, open 30 s; the two highest point values (only the highest with fewer than four
// values) get half as much again, rounded to 5 s: 25, 30, 45 s. A swapped-in question goes by the value it counts.
const TIMER_BASE = { tf: 15, mc: 20, open: 30 }, TIMER_HARD = 1.5;
/** Seconds for this question (0 for an unknown id). @param {RuleState} st @param {string} id */
function timerSecondsAt(st, id) {
  const p = st.index.get(id); if (!p) return 0;
  const base = TIMER_BASE[p.item.type] || TIMER_BASE.open;
  const pts = [...new Set(st.quiz.points)].sort((a, b) => b - a);
  const hard = pts.length >= 2 && baseValueAt(st, id) >= pts[pts.length >= 4 ? 1 : 0];
  return hard ? Math.round(base * TIMER_HARD / 5) * 5 : base;
}
/** @param {Played | null | undefined} entry @param {string} tid */
function allocOf(entry, tid) { return entry && entry.alloc && Number.isSafeInteger(entry.alloc[tid]) ? entry.alloc[tid] : 0; }
/** Points a team got from questions (all recorded answers). @param {Game} g @param {string} tid */
function awardedIn(g, tid) { let s = 0; for (const k in g.played) s += allocOf(g.played[k], tid); return s; }
/** A team's total: its correction (`adjust`) plus all points it got. The turbo is already inside the points. @param {Game} g @param {Team} tm */
function scoreOf(g, tm) { return (tm.adjust || 0) + awardedIn(g, tm.id); }
/** Teams in the lead (several on a tie), none while nobody has points or all are level. @param {Game} g */
function leadersIn(g) {
  const scores = g.teams.map(tm => scoreOf(g, tm)), max = Math.max(...scores);
  return max > 0 && scores.some(v => v !== max) ? g.teams.filter((tm, i) => scores[i] === max) : [];
}
/** Played questions of the board (answers on removed questions do not count). @param {RuleState} st */
function playedIn(st) { let n = 0; st.index.forEach((v, id) => { if (st.game.played[id]) n++; }); return n; }
/** @param {RuleState} st */
function completeIn(st) { const n = boardSize(st); return n > 0 && playedIn(st) === n; }

/** "Whose turn is it?" is always on as soon as there are two teams. @param {Game} g */
function turnsOn(g) { return g.teams.length > 1; }
/** The next team in the list is on turn. @param {Game} g */
function passTurn(g) { const i = g.teams.findIndex(tm => tm.id === g.turn); g.turn = g.teams[(i + 1) % g.teams.length].id; }
// Rounds since the game started: a round ends when every team has been on turn once since the last round ended
// (in answer order), so extra turns, a turn set by hand and a team added later do not throw the count off.
// o.ended: the latest answer closed a round.
/** @param {RuleState} st @param {{ ended?: boolean }} [o] */
function roundsIn(st, o) {
  const g = st.game, ids = new Set(g.teams.map(tm => tm.id)), seen = new Set();
  /** @type {Played[]} */ const list = [];
  st.index.forEach((p, id) => { const e = g.played[id]; if (e && e.turn && ids.has(e.turn)) list.push(e); });
  let n = 0;
  list.sort((a, b) => (a.at || 0) - (b.at || 0)).forEach(e => { seen.add(e.turn); if (seen.size === ids.size) { n++; seen.clear(); } });
  if (o) o.ended = list.length > 0 && seen.size === 0;
  return n;
}
/** How often each team was on turn (questions of a mode without turns, "all answer", do not count). @param {RuleState} st @returns {Record<string, number>} */
function turnsIn(st) {
  const g = st.game; /** @type {Record<string, number>} */ const n = {}; g.teams.forEach(tm => { n[tm.id] = 0; });
  Object.keys(g.played).forEach(id => { const e = g.played[id]; if (e && entryMode(e, st.settings).countsTurns && e.turn && e.turn in n) n[e.turn]++; });
  return n;
}

/** Points still open on the board, jokers and an Endspurt under way included. @param {RuleState} st */
function remainingAt(st) { let s = 0; st.index.forEach((v, id) => { if (!st.game.played[id] && inPlayAt(st, id)) s += valueAt(st, id); }); return s; }
/** Is an Endspurt still to come (switched on, not started yet)? @param {RuleState} st */
function finaleAhead(st) { return !!st.settings.finale && finaleSize(st) > 0 && !inFinale(st) && playedIn(st) < boardSize(st); }
/** Most points the open questions can still bring: an Endspurt still to come doubles at best the dearest ones. @param {RuleState} st */
function reachableAt(st) {
  let rest = remainingAt(st);
  if (finaleAhead(st)) {
    /** @type {number[]} */ const open = [];
    st.index.forEach((v, id) => { if (!st.game.played[id] && inPlayAt(st, id)) open.push(valueAt(st, id)); });
    open.sort((a, b) => b - a).slice(0, finaleSize(st)).forEach(v => { rest += v * (FINALE_FACTOR - 1); });
  }
  return rest;
}
// The winner is certain once no other team can catch up with the points still on the board.
// A turbo (held or switched on) could double the dearest open question once more: for its own team, and in a mode where it
// counts for every team that answers (one team on turn: stealing counts double too) for any team. Never a joker: there the
// turbo stays for later. An Endspurt still to come doubles the dearest open questions once more (reachableAt).
/** @param {RuleState} st @returns {Team | null} */
function decidedIn(st) {
  const g = st.game; if (g.teams.length < 2) return null;
  const rest = reachableAt(st); if (rest <= 0) return null;
  const ranked = g.teams.map(tm => ({ tm, s: scoreOf(g, tm) })).sort((a, b) => b.s - a.s);
  let maxOpen = 0; st.index.forEach((v, id) => { if (!g.played[id] && inPlayAt(st, id) && !jokerAt(st, id)) maxOpen = Math.max(maxOpen, valueAt(st, id)); });
  if (finaleAhead(st)) maxOpen *= FINALE_FACTOR;
  /** @param {Team} tm */
  const turboOf = tm => { const p = puHeld(st, tm); return !!p && p.kind === 'turbo'; };
  const anyTurbo = modeOf(st.settings).turboForAll && g.teams.some(turboOf);
  /** @param {Team} tm */
  const bonus = tm => anyTurbo || turboOf(tm) ? maxOpen * (TURBO_FACTOR - 1) : 0;
  return ranked.slice(1).every(x => ranked[0].s - x.s > rest + bonus(x.tm)) ? ranked[0].tm : null;
}

// Booking an answer: the points of every team on the question (alloc), plus with a first answer everything that belongs to it:
// time to answer, joker, whose turn it was, the mode, the power-ups used on it; then the next team is on turn (not after an
// extra turn). A correction keeps everything recorded with the first answer and only replaces the points.
// o.at: time of the answer, o.timing: { open, flip } of this question (time to answer = until the answer was shown).
/** @param {RuleState} st @param {string} id @param {Record<string, number>} alloc
 *  @param {{ at: number, timing?: { open: number, flip?: number } | null }} o
 *  @returns {{ prev: Played | null, keepTurn: boolean }} */
function bookAnswer(st, id, alloc, o) {
  const g = st.game, prev = g.played[id] ? clone(g.played[id]) : null;
  let keepTurn = false;
  if (prev) g.played[id] = Object.assign({}, prev, { alloc });
  else {
    /** @type {Played} */ const e = { alloc, at: o.at };
    if (inFinale(st)) e.fn = true;
    if (o.timing) e.rt = Math.max(0, (o.timing.flip || e.at || 0) - o.timing.open);
    if (jokerAt(st, id)) e.jk = true;
    const turns = turnsOn(g);
    if (turns && g.turn) e.turn = g.turn;
    if (modeOf(st.settings).flagAll) e.all = true;
    recordPowerUps(st, id, e);
    recordPass(st, id, e);
    keepTurn = turns && keepsTurn(st, e);
    g.played[id] = e; g.ended = false;
    if (turns && !keepTurn) passTurn(g);
  }
  return { prev, keepTurn };
}
