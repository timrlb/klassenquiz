// Loads the rule files of the app (src/app/01-core.js, 04a–04c, 04e–04h) into a fresh JavaScript context, exactly as build.py joins them,
// so the Node tests check the very code that runs in the browser. Math.random can be seeded (only for that code), then every
// run plays the same games.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const APP = path.join(__dirname, '..', '..', 'src', 'app');
const FILES = ['01-core.js', '04a-modes.js', '04b-rules.js', '04c-rules-powerups.js', '04e-rules-answer.js', '04f-rules-pass.js', '04g-rules-live.js', '04h-rules-awards.js'];
const NAMES = ['clone', 'shuffle', 'uid', 'MAX_TEAMS', 'JOKER_FACTOR', 'TURBO_FACTOR', 'PU', 'PU_KINDS', 'PU_LIGHT', 'PU_STRONG', 'PU_SECOND',
  'MODES', 'MODE_IDS', 'modeOf', 'entryMode', 'setModeIn',
  'indexQuiz', 'filledItem', 'inPlayAt', 'boardSize', 'cellsOf', 'jokerCount', 'dealJokers', 'jokerAt', 'baseValueAt', 'valueAt', 'allocOf', 'awardedIn', 'scoreOf', 'leadersIn',
  'timerSecondsAt', 'playedIn', 'completeIn', 'FINALE_FACTOR', 'finaleSize', 'inFinale', 'finaleAt', 'finaleAhead', 'reachableAt', 'turnsOn', 'passTurn', 'roundsIn', 'turnsIn', 'remainingAt', 'decidedIn', 'bookAnswer',
  'clearPowerUps', 'readPowerUps', 'cleanPowerUps', 'puDescFor', 'puHeld', 'turboTeamsAt', 'turboDoublesFor', 'valueForTeam', 'cardValueAt',
  'puGapFor', 'givePowerUps', 'pickKind', 'swapPool', 'radarPool', 'radarToTurbo', 'radarFind', 'radarFoundAt', 'puUsableAt', 'swapIn', 'recordPowerUps', 'keepsTurn', 'fitPowerUps',
  'settleAnswer', 'answerEvent', 'STREAK_MIN', 'streaksIn', 'placesIn', 'overtakeIn', 'playsIn', 'raceIn', 'raceMarksIn', 'AWARD_KINDS', 'awardFacts', 'awardsIn',
  'optionsOk', 'passOf', 'answeringAt', 'triedAt', 'onTurnAt', 'tapsOptionsAt', 'optionsLeftAt', 'canTapAt', 'passPoolAt', 'canPassAt',
  'tapOptionAt', 'noAnswerAt', 'canNoAnswerAt', 'secondLeftAt', 'passOnAt', 'triedYetAt', 'retryAt', 'passSeconds', 'recordPass', 'readPass'];
// Small, fast random numbers with a seed (mulberry32).
function seeded(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** @param {number} [seed] without a seed Math.random stays random */
function load(seed) {
  const code = FILES.map(f => fs.readFileSync(path.join(APP, f), 'utf8')).join('');
  // Same realm as the tests (so assert.deepEqual compares plain objects); a seeded Math only inside the rule code.
  const fn = vm.runInThisContext("(function (__rand) {\n'use strict';\nconst Math = __rand ? Object.assign(Object.create(globalThis.Math), { random: __rand }) : globalThis.Math;\n"
    + code + '\nreturn { ' + NAMES.join(', ') + ' };\n})', { filename: 'src/app (01-core, 04a-04c, 04e–04h)' });
  return fn(seed == null ? null : seeded(seed));
}
module.exports = { load, seeded };
