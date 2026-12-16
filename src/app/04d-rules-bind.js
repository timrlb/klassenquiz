// @ts-check
// ------------------------------------------------------------ rules bound to the open quiz
// The rest of the app asks the rules about the quiz and game that are open right now (`quiz`, `game`, `settings`, `itemIndex`).
// These short functions only pass that state on to the pure rules in 04a–04c, so the screen code reads as before.
/** @returns {RuleState} */
function ruleState() { return { quiz, game, settings, index: itemIndex }; }
function gameMode() { return modeOf(settings); }
function reindex() { itemIndex = indexQuiz(quiz); }
function ensureJokers(q, g, deal) { dealJokers(q, g, settings.jokers, deal); }
function isJoker(id) { return jokerAt(ruleState(), id); }
function baseValue(id) { return baseValueAt(ruleState(), id); }
function valueOf(id) { return valueAt(ruleState(), id); }
function awardedTo(tid) { return awardedIn(game, tid); }
function teamScore(team) { return scoreOf(game, team); }
function leaders() { return leadersIn(game); }
function playedCount() { return playedIn(ruleState()); }
function isComplete() { return completeIn(ruleState()); }
function turnsActive() { return turnsOn(game); }
function advanceTurn() { passTurn(game); }
function roundsDone(o) { return roundsIn(ruleState(), o); }
function remainingPoints() { return remainingAt(ruleState()); }
function decidedWinner() { return decidedIn(ruleState()); }
function puOf(tm) { return puHeld(ruleState(), tm); }
function puDescKey(kind) { return puDescFor(settings, kind); }
function turboTeams(id) { return turboTeamsAt(ruleState(), id); }
function turboDoubles(id, tid) { return turboDoublesFor(ruleState(), id, tid); }
function valueFor(id, tid) { return valueForTeam(ruleState(), id, tid); }
function timerSeconds(id) { return timerSecondsAt(ruleState(), id); }
function cardValue(id) { return cardValueAt(ruleState(), id); }
function puCheck() { return givePowerUps(ruleState()); }
function swapCandidates(from) { return swapPool(ruleState(), from); }
function puFitMode(g) { return fitPowerUps(g, settings); }
