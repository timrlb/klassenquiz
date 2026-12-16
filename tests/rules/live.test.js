// Live streaks and overtaking (C1, Etappe 8): derived from the recorded answers, events after an answer.
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { load } = require('./_load.js'), { makeQuiz, makeGame, settings, state } = require('./_game.js');
const R = load(11);
const fresh = (teams, o) => state(R, makeQuiz(6), makeGame(R, teams || 2), settings(o));
let clock = 1000;
const settle = (st, id, alloc, leader) => R.settleAnswer(st, id, alloc, { at: clock++, timing: null, leader: leader === undefined ? null : leader });
const types = r => r.events.map(ev => ev.type);

test('streak: right answers in the own turn in a row; stealing and other teams do not count, a wrong answer breaks it', () => {
  const st = fresh(2);
  settle(st, 'q0_0', { T0: 100 });      // T0 right
  settle(st, 'q0_1', { T0: 200 });      // T1 on turn, T0 steals: no streak for anyone, T1 breaks
  assert.deepEqual(R.streaksIn(st), { T0: 1, T1: 0 }, 'a steal neither extends the stealing team nor keeps the other one');
  settle(st, 'q1_0', { T0: 100 });      // T0 right
  settle(st, 'q1_1', { T1: 200 });      // T1 right
  settle(st, 'q2_0', { T0: 100 });      // T0 right: 3 in a row in its own turns
  assert.deepEqual(R.streaksIn(st), { T0: 3, T1: 1 });
  settle(st, 'q2_1', {});               // T1 nobody
  settle(st, 'q3_0', { T1: 100 });      // T0 on turn, wrong, T1 steals
  assert.deepEqual(R.streaksIn(st), { T0: 0, T1: 0 });
  assert.equal(R.STREAK_MIN, 3);
});

test('streak: a correction and a question passed on are read from the record', () => {
  const st = fresh(3), g = st.game;
  settle(st, 'q0_0', { T0: 100 }); settle(st, 'q0_1', {}); settle(st, 'q0_2', {});
  settle(st, 'q1_0', { T0: 100 }); settle(st, 'q1_1', {}); settle(st, 'q1_2', {});
  settle(st, 'q2_0', { T0: 100 });
  assert.equal(R.streaksIn(st).T0, 3);
  settle(st, 'q1_0', {});               // correction: the middle one was wrong after all
  assert.equal(R.streaksIn(st).T0, 1, 'a correction changes the streak');
  settle(st, 'q1_0', { T0: 100 });
  // passed on: T0 was wrong, the team it went to got the points
  g.played.q2_0.ps = ['T2']; g.played.q2_0.alloc = { T2: 100 };
  assert.deepEqual(R.streaksIn(st), { T0: 0, T1: 0, T2: 0 }, 'a pass breaks the streak of the team on turn and gives none');
});

test('streak with "all teams answer": every team answers every question', () => {
  const st = fresh(3, { allAnswer: true });
  settle(st, 'q0_0', { T0: 100, T1: 100 });
  settle(st, 'q0_1', { T0: 200, T2: 200 });
  settle(st, 'q0_2', { T0: 300, T1: 300, T2: 300 });
  assert.deepEqual(R.streaksIn(st), { T0: 3, T1: 1, T2: 2 });
});

test('overtake: only after this answer, not from a tie, not on a correction, never beside a new leader', () => {
  const st = fresh(4);
  let r = settle(st, 'q0_0', { T0: 300 });
  assert.deepEqual(types(r), ['points', 'lead'], 'first points: the leader, no overtaking of teams at 0');
  r = settle(st, 'q0_1', { T1: 100 }, r.leader);
  assert.ok(!types(r).includes('overtake'), 'from a tie at 0 to ahead is no overtaking');
  r = settle(st, 'q0_2', { T2: 200 }, r.leader);
  let ov = R.answerEvent(r, 'overtake');
  assert.ok(ov, 'T2 passes T1'); assert.equal(ov.tm.id, 'T2'); assert.deepEqual(ov.passed.map(t => t.id), ['T1']); assert.equal(ov.place, 2);
  r = settle(st, 'q0_3', { T3: 250 }, r.leader);
  ov = R.answerEvent(r, 'overtake');
  assert.deepEqual(ov.passed.map(t => t.id), ['T2', 'T1'], 'passed teams, the one now closest above first');
  assert.equal(ov.place, 2);
  r = settle(st, 'q0_1', { T1: 280 }, r.leader);
  assert.ok(!types(r).includes('overtake'), 'a correction brings no overtaking message');
  r = settle(st, 'q1_0', { T3: 100 }, r.leader);
  assert.ok(types(r).includes('lead') && !types(r).includes('overtake'), 'new leader: only that message');
});

test('overtake: of several, the team now furthest up; minus points of another team are no overtaking', () => {
  const st = fresh(4, { allAnswer: true }), g = st.game;
  g.teams[0].adjust = 900; g.teams[1].adjust = 500; g.teams[2].adjust = 400; g.teams[3].adjust = 300;
  let r = settle(st, 'q0_0', { T2: 200, T3: 200 }, 'T0');
  let ov = R.answerEvent(r, 'overtake');
  assert.equal(ov.tm.id, 'T2', 'T2 (600) is now second, T3 (500) shares the third place');
  assert.equal(ov.place, 2);
  r = settle(st, 'q0_1', { T1: -200 }, 'T0');
  assert.ok(!types(r).includes('overtake'), 'a team losing points passes nobody by itself');
  assert.deepEqual(R.placesIn(g), { T0: 1, T1: 4, T2: 2, T3: 3 });
});
