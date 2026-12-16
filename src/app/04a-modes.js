// @ts-check
// ------------------------------------------------------------ game modes (D9)
// Everything that differs between "one team on turn" and "all teams answer", in one table (Etappe 3, Dec 2026). Code asks the
// mode for a property instead of checking the switch, so a further mode would mostly be one more entry here.
// Saved as before: the setting `allAnswer` (meta) and `all: true` on an answer played in that mode. Names never change.
/** @type {{ one: Mode, all: Mode }} */
const MODES = {
  one: {
    id: 'one', label: 'modeOne', short: 'modeOneShort', desc: 'modeOneDesc', icon: 'next', standard: true,
    pick: false,             // award: one team gets the points (or steals them); not "tick every team that was right"
    flagAll: false,          // answers are recorded without `all`
    countsTurns: true,       // answers count as turns: power-ups are fair by turns, highlights "fast answer" and "steal" count
    passOn: true,            // a wrong answer may be passed on to a team drawn at random; options are answered by tapping them (Etappe 7)
    turboAnyTurn: false,     // a turbo is switched on in the team's own turn only
    turboForAll: true,       // ... and doubles the question for every team that answers it, stealing ones too (like a joker)
    puKinds: ['swap', 'second', 'turbo', 'extra', 'radar'],
    puSecond: true,          // 4–6 teams: a second power-up at the same round end for the next team up, if it trails far
    puDesc: {},              // texts of the power-ups as in the PU table
    puReplace: {},           // nothing to convert when switching to this mode
    winners: 'sole',         // highlights: a question counts as won by the only team that got points on it
    sharedStreak: true       // highlights: a streak counts even when another team had one just as long
  },
  all: {
    id: 'all', label: 'allAnswer', short: 'modeAllShort', desc: 'modeAllDesc', icon: 'checks', standard: false,
    pick: true, flagAll: true, countsTurns: false,
    passOn: false,           // everybody has answered already; every team names another option
    turboAnyTurn: false,     // own turn only, as in "one team" (Tim, 16.12.2026: at any time, the picking team dodged a turbo with a 100 question)
    turboForAll: false,      // doubles only for its own team (no stealing here; doubling for all would not help catching up)
    // Second chance = two answers on the slate (Tim, 16.12.2026). No swap: everybody answers the new question too, so it did
    // not help the team; no extra turn and no joker radar: everybody answers every question, the double would go to all.
    puKinds: ['second', 'turbo'],
    puSecond: false,         // the gaps grow much faster when everybody answers: one per round end is enough
    puDesc: { turbo: 'puTurboDescAll', second: 'puSecondDescAll' },
    puReplace: { swap: 'second', extra: 'turbo', radar: 'turbo' },   // held kinds this mode does not have become the kind of the same strength
    winners: 'all',          // every team with points answered correctly
    sharedStreak: false      // a streak only counts for a clear front-runner
  }
};
const MODE_IDS = /** @type {ModeId[]} */ (Object.keys(MODES));
/** The mode chosen in the settings. @param {Settings} s */
function modeOf(s) { return s.allAnswer ? MODES.all : MODES.one; }
/** The mode a question was played in (its saved `all`), or the current one while it is open. @param {Played | null | undefined} e @param {Settings} s */
function entryMode(e, s) { return e ? (e.all ? MODES.all : MODES.one) : modeOf(s); }
/** Settings value for a mode (the setting keeps its old name). @param {Settings} s @param {ModeId} id */
function setModeIn(s, id) { s.allAnswer = id === 'all'; }
