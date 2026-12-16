// @ts-check
// ------------------------------------------------------------ rules: live streaks and overtaking (C1, Etappe 8)
// Derived from the recorded answers only (no stored field): a correction, an undo or a reload give the same picture.

// A streak shows on the team card from 3 right answers in a row.
const STREAK_MIN = 3;
// Streak = right answers in a row, in the team's own turn (Etappe 8, Roadmap: stealing and a question passed on to the team do
// not count, a pass means the team on turn was wrong). Questions of other teams leave it as it is. In a mode without turns ("all teams answer") every team answers: right extends, wrong breaks. Answers in board order by time.
/** @param {RuleState} st @returns {Record<string, number>} team id → current streak */
function streaksIn(st) {
  const g = st.game; /** @type {Record<string, number>} */ const n = {}; g.teams.forEach(tm => { n[tm.id] = 0; });
  /** @type {Played[]} */ const list = [];
  st.index.forEach((p, id) => { const e = g.played[id]; if (e) list.push(e); });
  list.sort((a, b) => (a.at || 0) - (b.at || 0)).forEach(e => {
    if (entryMode(e, st.settings).countsTurns && e.turn) { if (e.turn in n) n[e.turn] = allocOf(e, e.turn) > 0 && !(e.ps && e.ps.length) ? n[e.turn] + 1 : 0; }
    else g.teams.forEach(tm => { n[tm.id] = allocOf(e, tm.id) > 0 ? n[tm.id] + 1 : 0; });
  });
  return n;
}
/** Place of every team: 1 + teams with more points (a tie shares the place). @param {Game} g @returns {Record<string, number>} */
function placesIn(g) {
  const s = g.teams.map(tm => scoreOf(g, tm)); /** @type {Record<string, number>} */ const out = {};
  g.teams.forEach((tm, i) => { out[tm.id] = 1 + s.filter(v => v > s[i]).length; });
  return out;
}
// Overtaking: a team that got points is now ahead of a team that was ahead of it before (a tie before or after is no overtaking,
// so the first points of a game do not pass everyone at 0). Of several, the one now furthest up, then the one that passed most.
/** @param {Game} g @param {Record<string, number>} before scores by team id before the answer
 *  @returns {{ tm: Team, passed: Team[], place: number } | null} */
function overtakeIn(g, before) {
  const now = /** @type {Record<string, number>} */ ({}); g.teams.forEach(tm => { now[tm.id] = scoreOf(g, tm); });
  const places = placesIn(g);
  /** @type {{ tm: Team, passed: Team[], place: number } | null} */ let best = null;
  g.teams.forEach(x => {
    if (!(x.id in before) || now[x.id] <= before[x.id]) return;
    const passed = g.teams.filter(y => y !== x && y.id in before && before[x.id] < before[y.id] && now[x.id] > now[y.id])
      .sort((a, b) => now[b.id] - now[a.id]);
    if (!passed.length) return;
    const c = { tm: x, passed, place: places[x.id] };
    if (!best || c.place < best.place || (c.place === best.place && c.passed.length > best.passed.length)) best = c;
  });
  return best;
}
