// @ts-check
// ------------------------------------------------------ rules: catch-up power-ups (D5)
// A team that falls clearly behind gets a power-up now and then (Tim, Dec 2026). Checked at the end of a round (every team was
// on turn once), at the earliest 2 rounds after the start or the last power-up (4–6 teams: every round); when the teams are
// too close, the next round end is checked, and so on. Only while at least one more round of questions is open; never with
// one team. The teams are checked from the last one upwards: the first team without a power-up that trails the leader by at
// least one average question gets one, a strong one from 2.5 questions behind. With 4–6 teams and one team on turn, the next
// team up gets one as well if it trails by at least 2 questions. Turns a team has had less than the leader are taken off its
// deficit; within a strength the other kind comes before one that already came up. At most one per team (held or switched on).
// Simulated typical games (tests/rules/pu_sim.test.js): about 3.5–5.5 per 30-question game, 4–9 answers apart.
// Game state: pu {teamId: kind} (held), puDone (round of the last check), puLast (round of the last power-up given),
// turbo [teamIds] and extra teamId (switched on, not used yet), seen [itemIds] (swapped away, open and known),
// swap {from, to, base, team} (the swapped-in question, until it is played), second {id, team} (until the next answer).
// Pure rules only; the big moment, badges and buttons are in 08b-powerups.js.
/** @type {Record<PuKind, PuInfo>} */
const PU = {
  swap: { strong: false, name: 'puSwap', short: 'puSwapShort', desc: 'puSwapDesc', when: 'puWhenCard' },
  second: { strong: false, name: 'puSecond', short: 'puSecondShort', desc: 'puSecondDesc', when: 'puWhenCard' },
  turbo: { strong: true, name: 'puTurbo', short: 'puTurbo', desc: 'puTurboDesc', when: 'puWhenBoard' },
  extra: { strong: true, name: 'puExtra', short: 'puExtraShort', desc: 'puExtraDesc', when: 'puWhenBoard' },
  // Joker radar (Tim, 16.12.2026): on the board in the team's own turn, it finds one of the hidden jokers and the team takes
  // that question at once. Only while a joker is open; one team on turn only (when all answer, everybody would get the double).
  radar: { strong: true, name: 'puRadar', short: 'puRadarShort', desc: 'puRadarDesc', when: 'puWhenBoard' }
};
const PU_KINDS = /** @type {PuKind[]} */ (Object.keys(PU)), TURBO_FACTOR = 2;
const PU_LIGHT = 1, PU_STRONG = 2.5, PU_SECOND = 2; // deficit to the leader, in average question values (PU_SECOND: a 2nd one at the same round end)

/** @param {Game} g */
function clearPowerUps(g) { g.pu = {}; g.puDone = 0; g.puLast = 0; g.turbo = []; g.extra = null; g.seen = []; g.swap = null; g.second = null; g.radar = []; }
// Saved games without power-ups (older versions) simply start without any.
/** @param {any} raw saved game @param {Game} g */
function readPowerUps(raw, g) {
  clearPowerUps(g);
  if (!raw) return;
  if (raw.pu && typeof raw.pu === 'object') for (const k of Object.keys(raw.pu)) if (PU_KINDS.includes(raw.pu[k])) g.pu[k] = raw.pu[k];
  if (Number.isSafeInteger(raw.puDone) && raw.puDone > 0) g.puDone = raw.puDone;
  if (Number.isSafeInteger(raw.puLast) && raw.puLast > 0) g.puLast = raw.puLast;
  if (Array.isArray(raw.turbo)) g.turbo = raw.turbo.filter(/** @param {any} x */ x => typeof x === 'string');
  if (typeof raw.extra === 'string') g.extra = raw.extra;
  if (Array.isArray(raw.seen)) g.seen = raw.seen.filter(/** @param {any} x */ x => typeof x === 'string');
  const sw = raw.swap;
  if (sw && typeof sw.from === 'string' && typeof sw.to === 'string' && Number.isSafeInteger(sw.base) && sw.base > 0) g.swap = { from: sw.from, to: sw.to, base: sw.base, team: typeof sw.team === 'string' ? sw.team : null };
  // second chance used on a question that is not answered yet (saved in the game since Dec 2026, before only in memory)
  const sc = raw.second;
  if (sc && typeof sc.id === 'string' && typeof sc.team === 'string') g.second = { id: sc.id, team: sc.team };
  // jokers found by the radar, shown on the board until their question is answered (Dec 2026; a single object until 16.12.2026)
  const rd = Array.isArray(raw.radar) ? raw.radar : raw.radar ? [raw.radar] : [];
  g.radar = rd.filter(/** @param {any} x */ x => x && typeof x.id === 'string' && typeof x.team === 'string')
    .map(/** @param {any} x */ x => ({ id: x.id, team: x.team })).filter((x, i, a) => a.findIndex(y => y.id === x.id) === i);
  cleanPowerUps(g);
}
// Power-ups of teams that no longer exist are dropped.
/** @param {Game} g */
function cleanPowerUps(g) {
  const ids = new Set(g.teams.map(tm => tm.id));
  for (const k of Object.keys(g.pu)) if (!ids.has(k)) delete g.pu[k];
  g.turbo = g.turbo.filter((x, i, a) => ids.has(x) && a.indexOf(x) === i);
  if (g.extra && !ids.has(g.extra)) g.extra = null;
  if (g.second && !ids.has(g.second.team)) g.second = null;
  g.radar = g.radar.filter(x => ids.has(x.team));
}
/** Text key of what a power-up does in the current mode (the turbo with all teams answering counts for its team only). @param {Settings} s @param {PuKind} kind */
function puDescFor(s, kind) { return modeOf(s).puDesc[kind] || PU[kind].desc; }

/** The power-up a team has: held (ready to use) or already switched on (turbo, extra turn). None while power-ups are off.
 *  @param {RuleState} st @param {Team | null | undefined} tm @returns {{ kind: PuKind, armed: boolean } | null} */
function puHeld(st, tm) {
  const g = st.game;
  if (!st.settings.powerUps || !tm) return null;
  if (g.pu[tm.id]) return { kind: g.pu[tm.id], armed: false };
  if (g.turbo.includes(tm.id)) return { kind: 'turbo', armed: true };
  if (g.extra === tm.id) return { kind: 'extra', armed: true };
  return null;
}
/** Teams whose turbo is used on this question (recorded as tb). A turbo never doubles a joker: it stays for later.
 *  @param {RuleState} st @param {string} id @returns {string[]} */
function turboTeamsAt(st, id) {
  const g = st.game, e = g.played[id];
  if (e) return e.tb || [];
  if (!st.settings.powerUps || jokerAt(st, id)) return [];
  return modeOf(st.settings).turboAnyTurn ? g.turbo.slice() : g.turbo.filter(x => x === g.turn);
}
// Does a turbo double this question for the team? One team on turn: for every team that answers it, the stealing ones too, like a
// joker (Tim, Dec 2026: "it is a risk to use it on a question that is too hard"). All teams answer: only for the turbo's team.
/** @param {RuleState} st @param {string} id @param {string} tid */
function turboDoublesFor(st, id, tid) {
  const tb = turboTeamsAt(st, id); if (!tb.length) return false;
  return entryMode(st.game.played[id], st.settings).turboForAll ? true : tb.includes(tid);
}
/** Points a team gets for answering this question: value with joker, doubled by a turbo that counts for it. @param {RuleState} st @param {string} id @param {string} tid */
function valueForTeam(st, id, tid) { return valueAt(st, id) * (turboDoublesFor(st, id, tid) ? TURBO_FACTOR : 1); }
/** The value on the question card: doubled when the turbo counts for everyone. @param {RuleState} st @param {string} id */
function cardValueAt(st, id) { return valueAt(st, id) * (entryMode(st.game.played[id], st.settings).turboForAll && turboTeamsAt(st, id).length ? TURBO_FACTOR : 1); }

/** Rounds between two power-ups at least: 2 with two or three teams (4 or 6 turns), every round with four to six teams. @param {Game} g */
function puGapFor(g) { return g.teams.length > 3 ? 1 : 2; }
// The check after an answer. Returns the power-ups given ([{ tm, kind }], already stored in the game) or null.
/** @param {RuleState} st @returns {{ tm: Team, kind: PuKind }[] | null} */
function givePowerUps(st) {
  const g = st.game, mode = modeOf(st.settings);
  if (!st.settings.powerUps || g.teams.length < 2) return null;
  /** @type {{ ended?: boolean }} */ const at = {};
  const rounds = roundsIn(st, at);
  if (!at.ended || rounds <= g.puDone) return null;   // only right at the end of a round (not later, e.g. after a skipped one)
  g.puDone = rounds;
  // at least one more round of questions left, so the team can still use it
  if (rounds < g.puLast + puGapFor(g) || st.index.size - playedIn(st) < g.teams.length) return null;
  const avg = st.quiz.points.reduce((s, p) => s + p, 0) / st.quiz.points.length;
  // Fair when one team answers: every turn a team has had less than the leader counts as one average question it may still
  // win, so a team that simply was on turn less often is not "behind" (Tim, Dec 2026).
  const turns = mode.countsTurns ? turnsIn(st) : null;
  // Many teams, one on turn: rounds are long and several teams may trail far, so a second one for the next team up if it is far
  // behind too. Not when all teams answer: the gaps grow much faster there (simulated: about 8 per game instead of 5).
  const max = mode.puSecond && g.teams.length > 3 ? 2 : 1;
  /** @type {{ tm: Team, kind: PuKind }[]} */ const out = [];
  const ranked = shuffle(g.teams.map(tm => ({ tm, s: scoreOf(g, tm) }))).sort((a, b) => a.s - b.s), top = ranked[ranked.length - 1];
  for (const x of ranked) {
    if (x === top || out.length >= max) break;
    const missed = turns ? Math.max(0, turns[top.tm.id] - turns[x.tm.id]) : 0, behind = (top.s - x.s) / avg - missed;
    if (behind < (out.length ? PU_SECOND : PU_LIGHT) || puHeld(st, x.tm)) continue;
    const strong = behind >= PU_STRONG;
    const pool = mode.puKinds.filter(k => PU[k].strong === strong && (k !== 'radar' || radarPool(st).length > 0));
    const kind = pickKind(st, pool, x.tm);   // sees the first one of this round end too, so the second one differs
    g.pu[x.tm.id] = kind; out.push({ tm: x.tm, kind });
  }
  if (!out.length) return null;
  g.puLast = rounds;
  return out;
}
// Variety (Tim, Dec 2026: "a team got the same one twice"; at first 5 times less likely, now never while the other is there):
// within the strength, the kind this team has had less often in this game, then the kind the game has had less often (held,
// switched on or used); a coin toss only when both are equal. "All answer" has one kind per strength, so no choice there.
/** @param {RuleState} st @param {PuKind[]} pool @param {Team | null} tm @returns {PuKind} */
function pickKind(st, pool, tm) {
  const g = st.game;
  /** @type {Record<string, number>} */ const all = {}, own = {};
  PU_KINDS.forEach(k => { all[k] = 0; own[k] = 0; });
  /** @param {string} k @param {string | null | undefined} t */
  const add = (k, t) => { if (k in all) { all[k]++; if (tm && t === tm.id) own[k]++; } };
  Object.keys(g.pu).forEach(t => add(g.pu[t], t));
  g.turbo.forEach(t => add('turbo', t)); if (g.extra) add('extra', g.extra);
  if (g.swap) add('swap', g.swap.team);
  if (g.second) add('second', g.second.team);
  g.radar.forEach(x => add('radar', x.team));
  Object.keys(g.played).forEach(id => {
    const e = g.played[id]; if (!e) return;
    (e.tb || []).forEach(t => add('turbo', t)); if (e.sw) add('swap', e.turn); if (e.sc) add('second', e.sc); if (e.xt) add('extra', e.turn); if (e.rd) add('radar', e.rd);
  });
  /** @param {PuKind} k */
  const key = k => own[k] * 1000 + all[k], best = Math.min(...pool.map(key)), c = pool.filter(k => key(k) === best);
  return c[Math.floor(Math.random() * c.length)];
}
// Open questions with a joker the radar may find: not found before (empty while jokers are off). Empty fields only when
// nothing else is left. Empty: no radar is given out (Tim, 16.12.2026) and a held one becomes a turbo.
/** @param {RuleState} st @returns {string[]} */
function radarPool(st) {
  /** @type {string[]} */ const all = [], filled = [];
  st.index.forEach((p, id) => { if (!st.game.played[id] && jokerAt(st, id) && !radarFoundAt(st, id)) { all.push(id); if (p.item.q.trim() || p.item.img) filled.push(id); } });
  return filled.length ? filled : all;
}
// No joker open any more while jokers are on: a held radar becomes a turbo. Returns the teams whose radar changed.
/** @param {RuleState} st @returns {Team[]} */
function radarToTurbo(st) {
  const g = st.game;
  if (!st.settings.jokers || radarPool(st).length) return [];
  const out = g.teams.filter(tm => g.pu[tm.id] === 'radar');
  out.forEach(tm => { g.pu[tm.id] = 'turbo'; });
  return out;
}
// Open questions the swap may draw: same point row first, then the nearest cheaper row, then the nearest dearer one.
// Questions already seen (swapped away before) and empty fields only when nothing else is left. Never draws a joker (no double bonus).
/** @param {RuleState} st @param {string} from @returns {string[]} */
function swapPool(st, from) {
  const g = st.game, pos = st.index.get(from); if (!pos) return [];
  /** @type {{ id: string, r: number, item: Item }[]} */ const open = [];
  st.index.forEach((p, id) => { if (id !== from && !g.played[id] && !jokerAt(st, id)) open.push({ id, r: p.r, item: p.item }); });
  const rows = [pos.r]; for (let r = pos.r - 1; r >= 0; r--) rows.push(r); for (let r = pos.r + 1; r < st.quiz.points.length; r++) rows.push(r);
  /** @type {((x: { id: string, item: Item }) => boolean)[]} */
  const tiers = [x => !g.seen.includes(x.id) && !!(x.item.q.trim() || x.item.img), x => !!(x.item.q.trim() || x.item.img), () => true];
  for (const ok of tiers) for (const r of rows) { const c = open.filter(x => x.r === r && ok(x)); if (c.length) return c.map(x => x.id); }
  return [];
}
// Can this team use its power-up right now? ui: what the screen shows — busy (drawing who starts, game not started, award
// ceremony), question: the open question while it shows and its answer was not seen yet (null otherwise), board: no question open.
// Returns { ok } or { ok: false, why } with the key of the reason (its text takes { name }).
/** @param {RuleState} st @param {Team} tm @param {PuKind} kind @param {{ busy: boolean, board: boolean, question: string | null }} ui
 *  @returns {{ ok: true } | { ok: false, why: string }} */
function puUsableAt(st, tm, kind, ui) {
  const g = st.game, mode = modeOf(st.settings), onTurn = g.turn === tm.id;
  if (!mode.puKinds.includes(kind)) return { ok: false, why: 'puWhyMode' };
  if (kind === 'radar') {
    if (ui.busy || !ui.board || !onTurn) return { ok: false, why: 'puWhyTurn' };
    return radarPool(st).length ? { ok: true } : { ok: false, why: 'puWhyNoJoker' };
  }
  if (kind === 'turbo' || kind === 'extra') {
    if (!ui.busy && ui.board && (onTurn || (kind === 'turbo' && mode.turboAnyTurn))) return { ok: true };
    return kind === 'turbo' && mode.turboAnyTurn ? { ok: false, why: 'puWhyBoard' } : { ok: false, why: 'puWhyTurn' };
  }
  // Swap and second chance: on the question card, while the question shows and before the solution was seen.
  const id = ui.question;
  if (!id || g.played[id] || !onTurn || ui.busy) return { ok: false, why: 'puWhyQuestion' };
  const p = st.index.get(id); if (!p) return { ok: false, why: 'puWhyQuestion' };
  const it = p.item;
  // Passing on (Etappe 7): a second chance only before the first pass; with tapped options only after a wrong tap and with two
  // options left at least (the struck one counts as a try). A swap only before the first try.
  const ps = passOf(st, id);
  if (kind === 'second' && ps && ps.teams.length) return { ok: false, why: 'puWhyPassed' };
  if (kind === 'swap' && triedYetAt(st, id)) return { ok: false, why: 'puWhyTried' };
  if (kind === 'second' && tapsOptionsAt(st, id)) {
    if (!(ps && ps.miss)) return it.type === 'tf' ? { ok: false, why: 'puWhyTf' } : { ok: false, why: 'puWhyMiss' };
    if (optionsLeftAt(st, id) < 2) return { ok: false, why: 'puWhyTf' };
  } else if (kind === 'second' && (it.type === 'tf' || (it.type === 'mc' && it.opts.filter(o => o.t.trim()).length < 3))) return { ok: false, why: 'puWhyTf' };
  // A joker question may be swapped too (Tim, Dec 2026): the team gives up the double, the joker stays on the question left open.
  if (kind === 'swap' && !swapPool(st, id).length) return { ok: false, why: 'puWhyNone' };
  return { ok: true };
}
/** Joker radar: finds one of the hidden jokers (at random); it shows on the board from then on, and the team picks freely
 *  (Tim, 16.12.2026: the category may not suit them, so the question does not open by itself). @param {RuleState} st @param {Team} tm @returns {string | null} */
function radarFind(st, tm) {
  const c = radarPool(st); if (!c.length) return null;
  const id = c[Math.floor(Math.random() * c.length)];
  st.game.radar.push({ id, team: tm.id });
  return id;
}
/** A joker the radar found, still open: shown on the board. @param {RuleState} st @param {string} id */
function radarFoundAt(st, id) { return !st.game.played[id] && jokerAt(st, id) && st.game.radar.some(x => x.id === id); }
/** Swap: the first question stays open and is marked as seen; the drawn one counts the first one's value.
 *  @param {RuleState} st @param {Team} tm @param {string} from @param {string} to */
function swapIn(st, tm, from, to) {
  const g = st.game, base = baseValueAt(st, from);
  if (!g.seen.includes(from)) g.seen.push(from);
  g.swap = { from, to, base, team: tm.id };
  return base;
}
// Fields of a power-up recorded with the answer (called before the turn moves on).
/** @param {RuleState} st @param {string} id @param {Played} e */
function recordPowerUps(st, id, e) {
  const g = st.game, tb = turboTeamsAt(st, id);
  if (tb.length) { e.tb = tb; g.turbo = g.turbo.filter(x => !tb.includes(x)); }
  if (g.swap && g.swap.to === id) { e.base = g.swap.base; e.sw = g.swap.from; }
  g.swap = null; // a swap ends with the next answer, whichever question it was
  g.seen = g.seen.filter(x => x !== id);
  if (g.second && g.second.id === id) e.sc = g.second.team;
  g.second = null;
  const rd = g.radar.find(x => x.id === id); if (rd) e.rd = rd.team;
  g.radar = g.radar.filter(x => x.id !== id);
}
// Extra turn: the team that switched it on stays on turn once.
/** @param {RuleState} st @param {Played} e */
function keepsTurn(st, e) {
  const g = st.game;
  if (!st.settings.powerUps || !g.extra || g.extra !== g.turn) return false;
  g.extra = null; e.xt = true; return true;
}
// A mode without some kinds ("all teams answer": no swap, extra turn or joker radar; Tim, Dec 2026): a team still holding one
// (from the other mode, or from a game of another quiz) gets the kind of the same strength instead, so it is not stuck with one
// it cannot use and that keeps it from getting a new one. An extra turn already switched on becomes a held turbo. Back in
// "one team" nothing changes back: second chance and turbo work there too. Returns [{ tm, from, to }].
/** @param {Game | null | undefined} g @param {Settings} s @returns {{ tm: Team, from: PuKind, to: PuKind }[]} */
function fitPowerUps(g, s) {
  const rep = modeOf(s).puReplace;
  /** @type {{ tm: Team | undefined, from: PuKind, to: PuKind }[]} */ const out = [];
  if (!g || !g.pu || !Object.keys(rep).length) return [];
  /** @param {string} id */
  const team = id => g.teams.find(tm => tm.id === id);
  Object.keys(g.pu).forEach(id => { const k = g.pu[id], to = rep[k]; if (to) { g.pu[id] = to; out.push({ tm: team(id), from: k, to }); } });
  const toX = rep.extra;
  if (g.extra && toX) { const id = g.extra; g.extra = null; if (!g.pu[id] && !g.turbo.includes(id)) g.pu[id] = toX; out.push({ tm: team(id), from: 'extra', to: toX }); }
  return /** @type {{ tm: Team, from: PuKind, to: PuKind }[]} */ (out.filter(x => x.tm));
}
