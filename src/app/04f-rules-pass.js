// @ts-check
// ------------------------------------------------------------ rules: passing a question on (Etappe 7)
// Only where the mode says so (MODES passOn: "one team on turn", Tim, 14.12.2026). A team answers wrong: the question goes
// to a team drawn at random among those that have not tried it yet, each team at most once. Multiple choice and true/false
// are answered by tapping the option the team names: right gives the points at once, wrong strikes the option out; then it
// may be passed on as long as at least two options are left, so with n options at most n − 1 teams try (true/false and two
// options: never). The team that gets it answers for the full value with joker and turbo (the turbo of the team on turn
// counts for every team that answers, as with stealing) and half the time (at least 10 s). Whose turn it is does not change:
// afterwards the team after the one on turn is up, a pass counts as nobody's turn (power-up rounds, fair by turns).
// Second chance: only before the first pass; with options it needs a wrong tap first and at least two options left, so the
// struck option counts as a try. Swap: only before the first try.
// Game state: pass { id, teams (passed to, in order), struck (option indexes), miss (the team holding it answered wrong) }
// until the next answer; the answer records the teams as ps.

const PASS_MIN_SECONDS = 10;
/** The options shown on the card, right or wrong: multiple choice (filled options) or true/false. @param {Item} it @returns {boolean[]} */
function optionsOk(it) {
  if (it.type === 'tf') return it.tf === null ? [] : [it.tf === true, it.tf === false];
  if (it.type === 'mc') return it.opts.filter(o => o.t.trim()).map(o => o.ok);
  return [];
}
/** Pass state of this question (null: nothing happened on it yet). @param {RuleState} st @param {string} id @returns {Pass | null} */
function passOf(st, id) { const p = st.game.pass; return p && p.id === id ? p : null; }
/** The team that has the question now: the last one it was passed to, else the team on turn (one team: that team). @param {RuleState} st @param {string} id */
function answeringAt(st, id) {
  const p = passOf(st, id);
  return p && p.teams.length ? p.teams[p.teams.length - 1] : onTurnAt(st);
}
/** Teams that have tried this question: the team on turn, then those it was passed to. @param {RuleState} st @param {string} id */
function triedAt(st, id) { const p = passOf(st, id), first = onTurnAt(st); return (first ? [first] : []).concat(p ? p.teams : []); }
/** The team on turn (one team: that team). @param {RuleState} st */
function onTurnAt(st) { const g = st.game; return g.teams.some(tm => tm.id === g.turn) ? g.turn : g.teams[0] ? g.teams[0].id : null; }
/** Are the options answered by tapping them? Not with "all teams answer" (every team names another one). @param {RuleState} st @param {string} id */
function tapsOptionsAt(st, id) {
  const pos = st.index.get(id); if (!pos || st.game.played[id] || !modeOf(st.settings).passOn || !st.game.teams.length) return false;
  const ok = optionsOk(pos.item); return ok.length >= 2 && ok.some(Boolean);
}
/** Options still to choose from (not struck). @param {RuleState} st @param {string} id */
function optionsLeftAt(st, id) {
  const pos = st.index.get(id); if (!pos) return 0;
  const p = passOf(st, id), n = optionsOk(pos.item).length;
  return n - (p ? p.struck.filter(i => i < n).length : 0);
}
/** Can this option be tapped now? @param {RuleState} st @param {string} id @param {number} i */
function canTapAt(st, id, i) {
  if (!tapsOptionsAt(st, id)) return false;
  const p = passOf(st, id), n = optionsOk(/** @type {Cell} */ (st.index.get(id)).item).length;
  return i >= 0 && i < n && !(p && (p.miss || p.struck.includes(i)));
}
/** Teams that may still get the question passed to them. @param {RuleState} st @param {string} id */
function passPoolAt(st, id) { const tried = triedAt(st, id); return st.game.teams.filter(tm => !tried.includes(tm.id)).map(tm => tm.id); }
/** Can the question be passed on now? Open question: while a team has not tried it. Options: after a wrong tap, with at least
 *  two options left. @param {RuleState} st @param {string} id */
function canPassAt(st, id) {
  const g = st.game, pos = st.index.get(id);
  if (!pos || g.played[id] || !modeOf(st.settings).passOn || g.teams.length < 2 || !passPoolAt(st, id).length) return false;
  if (!tapsOptionsAt(st, id)) return pos.item.type === 'open';
  const p = passOf(st, id);
  return !!(p && p.miss) && optionsLeftAt(st, id) >= 2;
}
/** @param {RuleState} st @param {string} id @returns {Pass} */
function passState(st, id) {
  const g = st.game;
  if (!g.pass || g.pass.id !== id) g.pass = { id, teams: [], struck: [], miss: false };
  return g.pass;
}
/** An option tapped: right (the caller books the points) or wrong (struck out). end: wrong and nothing is left to try (no pass,
 *  no second chance), so the caller books "no points". @param {RuleState} st @param {string} id @param {number} i
 *  @returns {{ right: boolean, end: boolean, team: string | null } | null} null: not possible now */
function tapOptionAt(st, id, i) {
  if (!canTapAt(st, id, i)) return null;
  const team = answeringAt(st, id), ok = optionsOk(/** @type {Cell} */ (st.index.get(id)).item);
  if (ok[i]) return { right: true, end: false, team };
  const p = passState(st, id); p.struck.push(i); p.miss = true;
  return { right: false, end: !canPassAt(st, id) && !secondLeftAt(st, id), team };
}
/** Is "Keine Antwort" offered? Only with more than two options (Tim, 16.12.2026: with true/false every team guesses rather
 *  than give up). @param {RuleState} st @param {string} id */
function canNoAnswerAt(st, id) {
  const p = passOf(st, id);
  return tapsOptionsAt(st, id) && !(p && p.miss) && optionsOk(/** @type {Cell} */ (st.index.get(id)).item).length > 2;
}
/** "Keine Antwort": the team holding a question with options gives no answer. Nothing is struck, but it may not tap any
 *  more; like a wrong tap it can be passed on (or a second chance used), otherwise it ends without points.
 *  @param {RuleState} st @param {string} id @returns {{ end: boolean, team: string | null } | null} */
function noAnswerAt(st, id) {
  if (!canNoAnswerAt(st, id)) return null;
  const team = answeringAt(st, id), p = passState(st, id); p.miss = true;
  return { end: !canPassAt(st, id) && !secondLeftAt(st, id), team };
}
/** May the team holding the question still use a held second chance on it? @param {RuleState} st @param {string} id */
function secondLeftAt(st, id) {
  const tm = st.game.teams.find(x => x.id === answeringAt(st, id)), p = puHeld(st, tm);
  return !!(tm && p && !p.armed && p.kind === 'second' && puUsableAt(st, tm, 'second', { busy: false, board: false, question: id }).ok);
}
/** Passes the question to a team drawn at random among those that have not tried it. Returns its id, or null. @param {RuleState} st @param {string} id */
function passOnAt(st, id) {
  if (!canPassAt(st, id)) return null;
  const pool = passPoolAt(st, id), to = pool[Math.floor(Math.random() * pool.length)];
  const p = passState(st, id); p.teams.push(to); p.miss = false;
  return to;
}
/** Has anybody tried this question yet (a wrong tap or a pass)? @param {RuleState} st @param {string} id */
function triedYetAt(st, id) { const p = passOf(st, id); return !!(p && (p.teams.length || p.struck.length || p.miss)); }
/** A second chance lets the team on turn try again (the struck options stay). @param {RuleState} st @param {string} id */
function retryAt(st, id) { const p = passOf(st, id); if (p) p.miss = false; }
/** Countdown after a pass: half the time of the question, rounded up, at least 10 s. @param {number} secs */
function passSeconds(secs) { return secs ? Math.max(PASS_MIN_SECONDS, Math.ceil(secs / 2)) : 0; }
/** Recorded with the answer: the teams it was passed to. Ends the pass state, whichever question was answered. @param {RuleState} st @param {string} id @param {Played} e */
function recordPass(st, id, e) { const p = passOf(st, id); if (p && p.teams.length) e.ps = p.teams.slice(); st.game.pass = null; }
/** Saved pass state (since Etappe 7; older games have none). @param {any} raw saved game @param {Game} g */
function readPass(raw, g) {
  g.pass = null;
  const p = raw && raw.pass, ids = new Set(g.teams.map(tm => tm.id));
  if (!p || typeof p.id !== 'string') return;
  const teams = Array.isArray(p.teams) ? p.teams.filter(/** @param {any} x @param {number} i @param {any[]} a */ (x, i, a) => typeof x === 'string' && ids.has(x) && a.indexOf(x) === i) : [];
  const struck = Array.isArray(p.struck) ? p.struck.filter(/** @param {any} x @param {number} i @param {any[]} a */ (x, i, a) => Number.isSafeInteger(x) && x >= 0 && x < 6 && a.indexOf(x) === i) : [];
  g.pass = { id: p.id, teams, struck, miss: p.miss === true };
}
