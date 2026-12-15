// Settling an answer (D8): the events the screen shows after points were given, in their order.
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { load } = require('./_load.js'), { makeQuiz, makeGame, settings, state } = require('./_game.js');
const R = load(7);
const fresh = (teams, o, cats) => { const q = makeQuiz(cats || 5), g = makeGame(R, teams || 2); return state(R, q, g, settings(o)); };
let clock = 1000;
const settle = (st, id, alloc, leader) => R.settleAnswer(st, id, alloc, { at: clock++, timing: null, leader: leader === undefined ? null : leader });
const types = r => r.events.map(ev => ev.type);

test('points come first: deltas per team, correction only the difference, double for joker or turbo', () => {
  const st = fresh(3), g = st.game; g.jokers = ['q0_1'];
  let r = settle(st, 'q0_0', { T0: 100 });
  assert.equal(types(r)[0], 'points');
  assert.deepEqual(r.events[0].deltas.map(x => [x.tm.id, x.d]), [['T0', 100]]);
  assert.equal(r.events[0].double, false);
  assert.equal(r.prev, null);
  r = settle(st, 'q0_0', { T0: 0, T2: 50 }, 'T0');
  assert.ok(r.prev, 'a correction returns the earlier entry');
  assert.deepEqual(r.events[0].deltas.map(x => [x.tm.id, x.d]), [['T0', -100], ['T2', 50]], 'a correction shows only the difference');
  r = settle(st, 'q0_1', { T1: 400 }, r.leader);
  assert.equal(r.events[0].double, true, 'joker answered right: doubled');
  const st2 = fresh(2); st2.game.turbo = ['T0'];
  r = settle(st2, 'q1_0', { T0: 200 });
  assert.equal(r.events[0].double, true, 'turbo answered right: doubled');
  const st3 = fresh(2); st3.game.jokers = ['q0_0'];
  r = settle(st3, 'q0_0', {});
  assert.equal(r.events[0].double, false, 'nobody scored on the joker: nothing doubled to show');
  assert.deepEqual(r.events[0].deltas, []);
});

test('lead: announced once per new team alone in front, again after a tie, last leader kept while nobody has points', () => {
  const st = fresh(2);
  let r = settle(st, 'q0_0', {});
  assert.ok(!types(r).includes('lead'), 'no points, no leader');
  assert.equal(r.leader, null);
  r = settle(st, 'q0_1', { T1: 200 }, r.leader);
  assert.deepEqual(types(r), ['points', 'lead']); assert.equal(r.events[1].tm.id, 'T1'); assert.equal(r.leader, 'T1');
  r = settle(st, 'q1_1', { T0: 100 }, r.leader);
  assert.ok(!types(r).includes('lead'), 'same leader: no message'); assert.equal(r.leader, 'T1');
  r = settle(st, 'q2_0', { T0: 100 }, r.leader);
  assert.ok(!types(r).includes('lead'), 'all level is no new leader'); assert.equal(r.leader, 'T1', 'all level: nobody leads, the last one stays');
  r = settle(st, 'q2_1', { T1: 200 }, r.leader);
  assert.ok(!types(r).includes('lead'), 'the same team in front again: no message');
  // three teams: two share the lead, then one is alone in front again
  const t = fresh(3);
  r = settle(t, 'q0_0', { T0: 100 }); assert.equal(r.leader, 'T0');
  r = settle(t, 'q0_1', { T1: 100 }, r.leader);
  assert.ok(!types(r).includes('lead'), 'a shared lead is no new leader'); assert.equal(r.leader, null);
  r = settle(t, 'q1_0', { T0: 100 }, r.leader);
  assert.ok(types(r).includes('lead'), 'alone in front again after sharing the lead: announced again'); assert.equal(r.leader, 'T0');
  const z = fresh(2); r = settle(z, 'q0_0', {}, 'T0');
  assert.equal(r.leader, 'T0', 'nobody has points: the last leader stays');
});

test('extra turn: the team stays on turn and the event says so; a correction never brings one', () => {
  const st = fresh(3), g = st.game; g.extra = 'T0';
  let r = settle(st, 'q0_0', { T0: 100 });
  assert.equal(g.turn, 'T0');
  const ev = R.answerEvent(r, 'extra'); assert.ok(ev); assert.equal(ev.tm.id, 'T0');
  assert.ok(types(r).indexOf('lead') < types(r).indexOf('extra'), 'lead before extra turn');
  r = settle(st, 'q0_0', { T1: 100 }, r.leader);
  assert.equal(R.answerEvent(r, 'extra'), null);
});

test('power-ups only after new answers, at a round end, as the last message before the end of the game', () => {
  const st = fresh(2, {}, 6), g = st.game;
  // two rounds, T1 far behind
  let r, leader = null;
  ['q0_4', 'q0_0', 'q1_4', 'q1_0'].forEach((id, i) => { r = settle(st, id, i % 2 ? {} : { T0: 500 }, leader); leader = r.leader; });
  const pu = R.answerEvent(r, 'powerUps');
  assert.ok(pu, 'a power-up at the end of round 2'); assert.equal(pu.gifts[0].tm.id, 'T1');
  assert.equal(types(r)[types(r).length - 1], 'powerUps');
  assert.ok(g.pu.T1, 'already stored in the game');
  const before = JSON.stringify(g.pu);
  r = settle(st, 'q1_0', { T1: 0 }, leader);
  assert.equal(R.answerEvent(r, 'powerUps'), null, 'a correction never gives one');
  assert.equal(JSON.stringify(g.pu), before);
});

test('finished on the last question (once), not decided then', () => {
  const q = makeQuiz(1, [100, 200]), g = makeGame(R, 2), st = state(R, q, g, settings({ powerUps: false }));
  let r = settle(st, 'q0_0', { T0: 100 });
  assert.deepEqual(types(r), ['points', 'lead'], '100 ahead with 200 open: nothing else');
  r = settle(st, 'q0_1', { T1: 200 }, r.leader);
  assert.ok(R.answerEvent(r, 'finished'), 'last question: finished');
  assert.equal(types(r)[types(r).length - 1], 'finished');
  assert.equal(R.answerEvent(r, 'decided'), null, 'finished, not decided');
  assert.equal(g.finishedShown, true);
  r = settle(st, 'q0_1', { T1: 0 }, r.leader);
  assert.equal(R.answerEvent(r, 'finished'), null, 'a correction after the end does not finish again');
});

test('decided: event with the winner, power-ups not checked then; decidedShown is left to the screen', () => {
  const q = makeQuiz(1, [100, 200, 300, 400]), g = makeGame(R, 2), st = state(R, q, g, settings());
  let r = settle(st, 'q0_3', { T0: 400 });
  assert.equal(R.answerEvent(r, 'decided'), null, '400 ahead, 600 open: not yet');
  r = settle(st, 'q0_2', { T0: 300 }, r.leader);
  const ev = R.answerEvent(r, 'decided');
  assert.ok(ev, '700 ahead, 300 open: decided');
  assert.equal(ev.tm.id, 'T0');
  assert.equal(R.answerEvent(r, 'powerUps'), null);
  assert.equal(g.decidedShown, false, 'the screen marks it when it really shows the message');
  g.decidedShown = true;
  r = settle(st, 'q0_0', {}, r.leader);
  assert.equal(R.answerEvent(r, 'decided'), null, 'shown once');
  g.decidedShown = false; g.ended = true;
  r = settle(st, 'q0_0', { T1: 0 }, r.leader);
  assert.equal(R.answerEvent(r, 'decided'), null, 'not after the game was ended by hand');
});
