// Points, values, turns and "decided": the scoring rules without a browser.
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { load } = require('./_load.js'), { makeQuiz, makeGame, settings, state } = require('./_game.js');
const R = load(42);
const fresh = (teams, o) => { const q = makeQuiz(5), g = makeGame(R, teams || 2); return state(R, q, g, settings(o)); };
const book = (st, id, alloc, at) => R.bookAnswer(st, id, alloc, { at: at || Date.now(), timing: null });

test('value: row value, joker doubles, joker switched off only for open fields', () => {
  const st = fresh(); st.game.jokers = ['q0_2'];
  assert.equal(R.valueAt(st, 'q1_0'), 100);
  assert.equal(R.valueAt(st, 'q0_2'), 600);
  st.settings.jokers = false;
  assert.equal(R.valueAt(st, 'q0_2'), 300, 'open joker gone while jokers are off');
  st.settings.jokers = true; book(st, 'q0_2', { T0: 600 });
  st.settings.jokers = false;
  assert.equal(R.valueAt(st, 'q0_2'), 600, 'a played joker keeps its value');
  assert.equal(R.valueAt(st, 'nope'), 0);
});

test('score = correction + every point given, corrections replace only the points', () => {
  const st = fresh(3), g = st.game;
  book(st, 'q0_0', { T0: 100, T1: 0, T2: 0 }, 1);
  book(st, 'q0_1', { T0: 0, T1: 200, T2: 0 }, 2);
  g.teams[2].adjust = -50;
  assert.deepEqual(g.teams.map(tm => R.scoreOf(g, tm)), [100, 200, -50]);
  const e = clone(g.played.q0_0);
  const r = book(st, 'q0_0', { T0: 0, T1: 0, T2: 70 }, 99);
  assert.deepEqual(r.prev, e, 'correction returns the earlier entry');
  assert.equal(g.played.q0_0.at, 1, 'correction keeps the time of the first answer');
  assert.equal(g.played.q0_0.turn, 'T0', 'correction keeps whose turn it was');
  assert.deepEqual(g.teams.map(tm => R.scoreOf(g, tm)), [0, 200, 20]);
  assert.equal(R.allocOf(g.played.q0_0, 'T9'), 0);
  assert.equal(R.allocOf({ alloc: { T0: 1.5 } }, 'T0'), 0, 'only whole numbers count');
});
function clone(x) { return JSON.parse(JSON.stringify(x)); }

test('booking: joker, turn, time to answer, mode flag, next team on turn', () => {
  const st = fresh(3), g = st.game; g.jokers = ['q1_1'];
  R.bookAnswer(st, 'q1_1', { T0: 400 }, { at: 5000, timing: { open: 1000, flip: 4000 } });
  assert.deepEqual(g.played.q1_1, { alloc: { T0: 400 }, at: 5000, rt: 3000, jk: true, turn: 'T0' });
  assert.equal(g.turn, 'T1');
  st.settings.allAnswer = true;
  book(st, 'q2_0', { T0: 100, T1: 100 });
  assert.equal(g.played.q2_0.all, true, '"all answer" marks the answer');
  assert.equal(g.turn, 'T2', 'the turn moves on in both modes');
  book(st, 'q2_1', {});
  assert.equal(g.turn, 'T0', 'after the last team the first one again');
  const one = fresh(1);
  book(one, 'q0_0', { T0: 100 });
  assert.equal(one.game.played.q0_0.turn, undefined, 'one team: no turns');
});

test('rounds end when every team was on turn, extra turns do not count twice', () => {
  const st = fresh(2), g = st.game, o = {};
  book(st, 'q0_0', {}, 1); assert.equal(R.roundsIn(st, o), 0); assert.equal(o.ended, false);
  book(st, 'q0_1', {}, 2); assert.equal(R.roundsIn(st, o), 1); assert.equal(o.ended, true);
  g.extra = 'T0'; book(st, 'q0_2', {}, 3);
  assert.equal(g.played.q0_2.xt, true); assert.equal(g.turn, 'T0', 'extra turn: same team again');
  book(st, 'q0_3', {}, 4); assert.equal(R.roundsIn(st, o), 1, 'T0 twice is still the same round'); assert.equal(o.ended, false);
  book(st, 'q0_4', {}, 5); assert.equal(R.roundsIn(st, o), 2); assert.equal(o.ended, true);
  assert.deepEqual(R.turnsIn(st), { T0: 3, T1: 2 });
  st.settings.allAnswer = true; book(st, 'q1_0', {}, 6);
  assert.deepEqual(R.turnsIn(st), { T0: 3, T1: 2 }, '"all answer" questions are not turns');
});

test('leaders: none at the start or on a full tie, several on a shared lead', () => {
  const st = fresh(3), g = st.game;
  assert.deepEqual(R.leadersIn(g), []);
  g.teams[0].adjust = 100; g.teams[1].adjust = 100;
  assert.deepEqual(R.leadersIn(g).map(t => t.id), ['T0', 'T1']);
  g.teams[2].adjust = 100;
  assert.deepEqual(R.leadersIn(g), []);
});

test('decided: only when no team can catch up, a turbo counts the dearest open question once more', () => {
  const st = fresh(2), g = st.game, q = st.quiz;
  q.categories = q.categories.slice(0, 1); st.index = R.indexQuiz(q);   // 100…500, 1500 in all
  book(st, 'q0_4', { T0: 500 }); book(st, 'q0_3', { T0: 400 });
  assert.equal(R.remainingAt(st), 600);
  assert.equal(R.decidedIn(st), g.teams[0], '900 ahead, 600 open');
  g.pu.T1 = 'turbo';
  assert.equal(R.decidedIn(st), null, 'the turbo could double the 300');
  g.pu = { T0: 'turbo' };
  assert.equal(R.decidedIn(st), null, 'one team on turn: the leader\'s turbo doubles for stealing too');
  st.settings.allAnswer = true;
  assert.equal(R.decidedIn(st)?.id, 'T0', '"all answer": only the chasers\' turbo counts');
  st.settings.powerUps = false; st.settings.allAnswer = false;
  assert.equal(R.decidedIn(st)?.id, 'T0', 'power-ups off: held ones do not count');
});

test('turbo: doubles like a joker for everyone, in "all answer" only for its team, never on a joker', () => {
  const st = fresh(3), g = st.game; g.jokers = ['q0_1'];
  g.turbo = ['T0'];
  assert.deepEqual(R.turboTeamsAt(st, 'q0_0'), ['T0']);
  assert.deepEqual(['T0', 'T1', 'T2'].map(t => R.valueForTeam(st, 'q0_0', t)), [200, 200, 200]);
  assert.equal(R.cardValueAt(st, 'q0_0'), 200);
  assert.deepEqual(R.turboTeamsAt(st, 'q0_1'), [], 'never on a joker');
  assert.equal(R.valueForTeam(st, 'q0_1', 'T0'), 400);
  g.turn = 'T1';
  assert.deepEqual(R.turboTeamsAt(st, 'q0_0'), [], 'one team on turn: only in its own turn');
  st.settings.allAnswer = true;
  assert.deepEqual(R.turboTeamsAt(st, 'q0_0'), [], '"all answer": also only in its own turn (Tim, 16.12.2026)');
  g.turn = 'T0';
  assert.deepEqual(['T0', 'T1', 'T2'].map(t => R.valueForTeam(st, 'q0_0', t)), [200, 100, 100], '"all answer": only its team');
  assert.equal(R.cardValueAt(st, 'q0_0'), 100);
  book(st, 'q0_0', { T0: 200, T1: 100 });
  assert.deepEqual(g.played.q0_0.tb, ['T0']); assert.deepEqual(g.turbo, [], 'used up');
  st.settings.allAnswer = false;
  assert.equal(R.valueForTeam(st, 'q0_0', 'T1'), 100, 'a played question keeps the mode it was played in');
  g.turbo = ['T1']; st.settings.powerUps = false;
  assert.deepEqual(R.turboTeamsAt(st, 'q0_2'), [], 'power-ups off: no turbo');
});

test('jokers held on the turbo team stay for later', () => {
  const st = fresh(2), g = st.game; g.jokers = ['q0_0']; g.turbo = ['T0'];
  book(st, 'q0_0', { T0: 200 });
  assert.equal(g.played.q0_0.tb, undefined); assert.deepEqual(g.turbo, ['T0']);
});

test('countdown: time per question from its type and value (Tim, 16.12.2026)', () => {
  const st = fresh(), q = st.quiz;
  q.categories[1].items.forEach(it => { it.type = 'mc'; });
  q.categories[2].items.forEach(it => { it.type = 'tf'; });
  st.index = R.indexQuiz(q);
  assert.deepEqual([0, 1, 2, 3, 4].map(r => R.timerSecondsAt(st, 'q0_' + r)), [30, 30, 30, 45, 45], 'open: top two values longer');
  assert.deepEqual([0, 3, 4].map(r => R.timerSecondsAt(st, 'q1_' + r)), [20, 30, 30], 'multiple choice');
  assert.deepEqual([0, 3, 4].map(r => R.timerSecondsAt(st, 'q2_' + r)), [15, 25, 25], 'true/false');
  st.game.jokers = ['q0_0'];
  assert.equal(R.timerSecondsAt(st, 'q0_0'), 30, 'a joker does not change the time');
  st.game.swap = { from: 'q0_4', to: 'q0_1', base: 500, team: 'T0' };
  assert.equal(R.timerSecondsAt(st, 'q0_1'), 45, 'a swapped-in question goes by the value it counts');
  q.points = [100, 200, 300]; st.game.swap = null;
  assert.deepEqual([0, 1, 2].map(r => R.timerSecondsAt(st, 'q0_' + r)), [30, 30, 45], 'fewer than four values: only the highest');
  assert.equal(R.timerSecondsAt(st, 'nope'), 0);
});
