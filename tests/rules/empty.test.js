// Empty fields (Tim, 17.12.2026): they cannot be opened in the game, so they are not part of it. No joker lands on them, the
// Endspurt and the end of the game count only the filled questions, the swap and the joker radar never draw them, and the
// "decided" check does not wait for their points. A field played in an older version stays in with its points.
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { load } = require('./_load.js'), { makeQuiz, makeGame, settings, state } = require('./_game.js');
const R = load(11);
let clock = 1;
const book = (st, id, alloc) => R.bookAnswer(st, id, alloc, { at: clock++, timing: null });
/** 6 × 5 quiz, the fields in `empty` without question. */
function quizWith(empty) {
  const q = makeQuiz(6);
  q.categories.forEach(c => c.items.forEach(it => { if (empty.includes(it.id)) { it.q = ''; it.a = ''; } }));
  return q;
}
const rows = ['q0_', 'q1_', 'q2_', 'q3_', 'q4_', 'q5_'];

test('jokers never land on empty fields and are counted from the filled ones', () => {
  // 18 empty fields: 12 filled → 2 jokers (30 fields would give 5)
  const empty = rows.slice(0, 3).flatMap(p => [0, 1, 2, 3, 4].map(r => p + r)).concat(['q3_0', 'q3_1', 'q3_2']);
  for (let i = 0; i < 50; i++) {
    const st = state(R, quizWith(empty), makeGame(R, 2), settings());
    R.dealJokers(st.quiz, st.game, true, true);
    assert.equal(st.game.jokers.length, R.jokerCount(12));
    assert.ok(st.game.jokers.every(id => !empty.includes(id)), 'no joker on an empty field');
  }
});

test('an old joker on an empty field is dropped', () => {
  const st = state(R, quizWith(['q0_0']), makeGame(R, 2), settings());
  st.game.jokers = ['q0_0'];
  R.dealJokers(st.quiz, st.game, true, false);
  assert.ok(!st.game.jokers.includes('q0_0'));
});

test('the game ends when every filled question is played', () => {
  const empty = ['q0_0', 'q5_4'], st = state(R, quizWith(empty), makeGame(R, 2), settings({ jokers: false }));
  assert.equal(R.boardSize(st), 28);
  const ids = [...st.index.keys()].filter(id => !empty.includes(id));
  ids.slice(0, -1).forEach(id => book(st, id, {}));
  assert.equal(R.completeIn(st), false);
  book(st, ids[ids.length - 1], {});
  assert.equal(R.completeIn(st), true, 'complete without the two empty fields');
  const none = state(R, quizWith([...st.index.keys()]), makeGame(R, 2), settings());
  assert.equal(R.boardSize(none), 0); assert.equal(R.completeIn(none), false, 'an empty quiz is never complete');
});

test('a field played in an older version stays in the game with its points', () => {
  const st = state(R, quizWith(['q0_0']), makeGame(R, 2), settings({ jokers: false }));
  book(st, 'q0_0', { T0: 100 });
  assert.equal(R.boardSize(st), 30); assert.equal(R.playedIn(st), 1); assert.equal(R.scoreOf(st.game, st.game.teams[0]), 100);
});

test('the Endspurt counts the filled questions only', () => {
  const empty = rows.flatMap(p => [p + '3', p + '4']), st = state(R, quizWith(empty), makeGame(R, 2), settings({ jokers: false, finale: true }));
  assert.equal(R.finaleSize(st), 6, '18 filled → a third');
  const ids = [...st.index.keys()].filter(id => !empty.includes(id));
  ids.slice(0, 11).forEach(id => book(st, id, {}));
  assert.equal(R.inFinale(st), false);
  book(st, ids[11], {});
  assert.equal(R.inFinale(st), true, '6 filled questions open: Endspurt');
});

test('"decided" and the points still open leave the empty fields out', () => {
  // only the 100 row is filled: 6 × 100 = 600 open at the start
  const empty = rows.flatMap(p => [1, 2, 3, 4].map(r => p + r)), st = state(R, quizWith(empty), makeGame(R, 2), settings({ jokers: false }));
  assert.equal(R.remainingAt(st), 600);
  st.game.teams[0].adjust = 700;
  assert.equal(R.decidedIn(st), st.game.teams[0], '700 ahead with 600 open: decided');
});

test('swap and joker radar never draw an empty field', () => {
  const st = state(R, quizWith(['q1_2', 'q2_2', 'q0_1', 'q1_1', 'q2_1', 'q3_1', 'q4_1', 'q5_1']), makeGame(R, 2), settings());
  assert.deepEqual(R.swapPool(st, 'q0_2').sort(), ['q3_2', 'q4_2', 'q5_2'], 'same row, filled only');
  ['q3_2', 'q4_2', 'q5_2'].forEach(id => book(st, id, {}));
  assert.deepEqual(R.swapPool(st, 'q0_2').sort(), ['q0_0', 'q1_0', 'q2_0', 'q3_0', 'q4_0', 'q5_0'], 'row left with empty ones only: next cheaper row');
  st.game.jokers = ['q1_2', 'q4_4'];
  assert.deepEqual(R.radarPool(st), ['q4_4'], 'the joker on the empty field is not found');
});
