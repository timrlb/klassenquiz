// @ts-check
// ------------------------------------------------------------ rules: settling an answer (D8)
// Everything that follows from giving points for a question, as one pure step (Etappe 4, Dec 2026): book the answer, then
// ask the rules what happened, in the order the screen shows it. record() in 08-question.js calls this and then only shows
// the events (animations, sounds, messages); tests/rules/_game.js plays whole games with the very same step.
// Events, in order: points (who got how much, doubled by joker/turbo?), lead (a new team alone in the lead), extra (the team
// stays on turn), overtake (a team passed others, only without a new leader), powerUps (catch-up power-ups given, already stored), finale (the Endspurt starts), radarGone (held joker radars
// became turbos: no joker left), then finished (last question) or decided (no one can catch up any more; shown once, by the
// screen, which sets decidedShown when it really shows it).

/**
 * @param {RuleState} st
 * @param {string} id the question
 * @param {Record<string, number>} alloc points per team id (a correction replaces the earlier points)
 * @param {{ at: number, timing?: { open: number, flip?: number } | null, leader?: string | null }} o
 *   at: time of the answer, timing: of this question, leader: id of the team last announced as leader (null: none)
 * @returns {AnswerResult}
 */
function settleAnswer(st, id, alloc, o) {
  const g = st.game;
  /** @type {Record<string, number>} */ const before = {}; g.teams.forEach(tm => { before[tm.id] = scoreOf(g, tm); });
  const { prev, keepTurn } = bookAnswer(st, id, alloc, o);
  const completed = completeIn(st) && !g.finishedShown;
  if (completed) g.finishedShown = true;
  const decided = !completed && !g.decidedShown && !g.ended ? decidedIn(st) : null;
  // Catch-up power-ups: checked after new answers only, not while the game is over or decided.
  const gifts = !prev && !completed && !decided && !g.ended ? givePowerUps(st) : null;
  const deltas = g.teams.map(tm => ({ tm, d: (alloc[tm.id] || 0) - allocOf(prev, tm.id) })).filter(x => x.d !== 0);
  const e = g.played[id];
  const double = !prev && (jokerAt(st, id) || !!(e.tb && e.tb.length)) && deltas.some(x => x.d > 0);
  // New leader: one team alone in front that was not announced before. When several, but not all, teams share the lead, nobody
  // is the leader any more, so the next team alone in front is announced again. While all teams are level (or nobody has
  // points) the last leader stays: the same team in front again is no news.
  const lead = leadersIn(g), last = o.leader == null ? null : o.leader;
  const leader = lead.length ? (lead.length === 1 ? lead[0].id : null) : last;
  /** @type {AnswerEvent[]} */ const events = [{ type: 'points', deltas, double }];
  if (lead.length === 1 && lead[0].id !== last) events.push({ type: 'lead', tm: lead[0] });
  // Overtaking (C1, Etappe 8): only when there is no new leader (that message comes first, one banner per answer), not on a correction.
  else if (!prev) { const ov = overtakeIn(g, before); if (ov) events.push(Object.assign({ type: /** @type {'overtake'} */ ('overtake') }, ov)); }
  const keeper = keepTurn ? g.teams.find(tm => tm.id === g.turn) : null;
  if (keeper) events.push({ type: 'extra', tm: keeper });
  if (gifts) events.push({ type: 'powerUps', gifts });
  // The Endspurt starts with this answer: now only its questions are open (shown once, a correction does not repeat it).
  if (!prev && !completed && !decided && !g.ended && inFinale(st) && boardSize(st) - playedIn(st) === finaleSize(st)) events.push({ type: 'finale', n: finaleSize(st) });
  // A held joker radar without any open joker left becomes a turbo (same strength), so the team is not stuck with it.
  const radar = !prev ? radarToTurbo(st) : [];
  if (radar.length) events.push({ type: 'radarGone', teams: radar });
  if (completed) events.push({ type: 'finished' });
  else if (decided) events.push({ type: 'decided', tm: decided });
  return { prev, keepTurn, leader, events };
}
/** The first event of a type, or null. @template {AnswerEvent['type']} T @param {AnswerResult} r @param {T} type
 *  @returns {Extract<AnswerEvent, { type: T }> | null} */
function answerEvent(r, type) { return /** @type {any} */ (r.events.find(ev => ev.type === type) || null); }
