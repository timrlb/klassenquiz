// Endspurt (Tim, 16.12.2026): the last third of the questions counts double, for every team and in both modes; at most ×4 with a
// joker or a turbo; recorded with the answer (fn), so corrections, undo and switching it off keep the points; "decided" counts it.
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { load } = require('./_load.js'), { makeQuiz, makeGame, settings, state } = require('./_game.js');
const R = load(5);
let clock = 1;
const book = (st, id, alloc) => R.bookAnswer(st, id, alloc, { at: clock++, timing: null });

test('size: a third of the board, none below 6 questions', () => {
  const size = cats => R.finaleSize(state(R, makeQuiz(cats), makeGame(R, 2), settings({ finale: true })));
  assert.equal(size(6), 10); assert.equal(size(5), 8); assert.equal(size(4), 7); assert.equal(size(2), 3); assert.equal(size(1), 0);
});

test('the last third counts double, recorded with the answer, the event comes once', () => {
  const st = state(R, makeQuiz(6), makeGame(R, 2), settings({ finale: true })), g = st.game, ids = [...st.index.keys()];
  for (let i = 0; i < 19; i++) book(st, ids[i], {});
  assert.equal(R.inFinale(st), false); assert.equal(R.valueAt(st, ids[29]), 500, '11 open: not yet');
  const r = R.settleAnswer(st, ids[19], { [g.turn]: 200 }, { at: clock++, timing: null, leader: null });
  assert.equal(g.played[ids[19]].fn, undefined, 'the answer that starts it does not count double');
  assert.deepEqual(R.answerEvent(r, 'finale'), { type: 'finale', n: 10 });
  assert.equal(R.inFinale(st), true); assert.equal(R.valueAt(st, ids[29]), 1000);
  const t = g.turn, v = R.valueForTeam(st, ids[20], t); assert.equal(v, 2 * st.quiz.points[st.index.get(ids[20]).r]);
  const r2 = R.settleAnswer(st, ids[20], { [t]: v }, { at: clock++, timing: null, leader: null });
  assert.equal(R.answerEvent(r2, 'finale'), null, 'only once');
  assert.equal(g.played[ids[20]].fn, true);
  R.settleAnswer(st, ids[20], { [t]: 0 }, { at: clock++, timing: null, leader: null });
  assert.equal(g.played[ids[20]].fn, true, 'a correction keeps it');
  st.settings.finale = false;
  assert.equal(R.valueAt(st, ids[20]), v, 'switched off: played questions keep their value');
  assert.equal(R.valueAt(st, ids[21]), st.quiz.points[st.index.get(ids[21]).r], '... open ones count single again');
});

test('at most ×4: joker or turbo on top, never both', () => {
  const st = state(R, makeQuiz(2), makeGame(R, 2), settings({ finale: true })), g = st.game, ids = [...st.index.keys()];
  g.jokers = ['q0_4']; g.turbo = ['T0', 'T1'];
  ['q0_0', 'q0_1', 'q0_2', 'q1_0', 'q1_1', 'q1_2', 'q1_3'].forEach(id => { g.played[id] = { alloc: {}, at: clock++ }; });
  assert.equal(R.inFinale(st), true);
  assert.equal(R.valueForTeam(st, 'q0_4', g.turn), 2000, 'joker 500 in the Endspurt: ×4, the turbo stays for later');
  assert.equal(R.valueForTeam(st, 'q1_4', g.turn), 2000, 'turbo 500 in the Endspurt: ×4');
  assert.equal(R.valueForTeam(st, 'q0_3', g.turn), 1600);
  assert.ok(ids.length === 10);
});

test('"decided" reckons with the Endspurt still to come', () => {
  const st = state(R, makeQuiz(2), makeGame(R, 2), settings({ finale: true })), g = st.game;
  // 10 questions, Endspurt = the last 3. 4 played; T0 leads by 2500. Open: 300, 300, 400, 400, 500, 500 = 2400, plus the
  // Endspurt at best 500 + 500 + 400 = 3800: not decided yet. Without the Endspurt it would be.
  ['q0_0', 'q1_0', 'q0_1', 'q1_1'].forEach(id => { g.played[id] = { alloc: {}, at: clock++ }; });
  g.teams[0].adjust = 2500;
  assert.equal(R.reachableAt(st), 2400 + 1400);
  assert.equal(R.decidedIn(st), null);
  st.settings.finale = false; assert.equal(R.decidedIn(st).id, 'T0');
  st.settings.finale = true; g.teams[0].adjust = 3801; assert.equal(R.decidedIn(st).id, 'T0');
});

test('"decided" before the Endspurt: a turbo there doubles the doubled value', () => {
  const st = state(R, makeQuiz(2), makeGame(R, 2), settings({ finale: true, powerUps: true })), g = st.game;
  // As above 3800 to come at best. T1's turbo on a 500 in the Endspurt (then worth 1000) adds another 1000, not 500.
  ['q0_0', 'q1_0', 'q0_1', 'q1_1'].forEach(id => { g.played[id] = { alloc: {}, at: clock++ }; });
  g.pu.T1 = 'turbo';
  assert.equal(R.finaleAhead(st), true); assert.equal(R.reachableAt(st), 3800);
  g.teams[0].adjust = 4800; assert.equal(R.decidedIn(st), null, 'T1 can still draw level');
  g.teams[0].adjust = 4801; assert.equal(R.decidedIn(st).id, 'T0');
});
