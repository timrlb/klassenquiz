// Award ceremony for every team (C3, Etappe 8): the points race and exactly one award per team.
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { load } = require('./_load.js'), { makeQuiz, makeGame, settings, state } = require('./_game.js');
const R = load(5);
const fresh = (teams, o) => state(R, makeQuiz(6), makeGame(R, teams), settings(o));
let clock = 1000;
const settle = (st, id, alloc) => R.settleAnswer(st, id, alloc, { at: clock++, timing: { open: clock - 9000, flip: clock - 1 }, leader: null });
const ids = st => [...st.index.keys()];

test('race: scores after each answer in order, corrections by hand at the end', () => {
  const st = fresh(2);
  settle(st, 'q0_4', { T0: 500 }); settle(st, 'q1_0', { T1: 100 }); settle(st, 'q0_0', { T0: 100, T1: -100 });
  st.game.teams[1].adjust = 50;
  assert.deepEqual(R.raceIn(st), [{ T0: 0, T1: 0 }, { T0: 500, T1: 0 }, { T0: 500, T1: 100 }, { T0: 600, T1: 0 }, { T0: 600, T1: 50 }]);
  assert.deepEqual(R.raceIn(st).pop(), Object.fromEntries(st.game.teams.map(tm => [tm.id, R.scoreOf(st.game, tm)])), 'last step = final score');
});

test('race marks: joker for each team that scored on it, every power-up used, at its step', () => {
  const st = fresh(2);
  settle(st, 'q0_4', { T0: 500 });
  st.game.jokers = ['q1_0']; settle(st, 'q1_0', { T1: 200, T0: 0 });
  settle(st, 'q2_0', { T0: 0 }); Object.assign(st.game.played.q2_0, { tb: ['T0', 'T1'], sc: 'T0', xt: true, turn: 'T1' });
  st.game.played.q0_4.rd = 'T0'; st.game.played.q0_4.sw = 'q0_3'; st.game.played.q0_4.turn = 'T0';
  const marks = R.raceMarksIn(st).map(m => m.i + m.t + m.kind).sort();
  assert.deepEqual(marks, ['1T0radar', '1T0swap', '2T1joker', '3T0second', '3T0turbo', '3T1extra', '3T1turbo']);
  st.game.played.q2_0.sc = 'gone';
  assert.ok(!R.raceMarksIn(st).some(m => m.t === 'gone'), 'removed teams are left out');
});

// Random whole games: every team exactly one award, no kind twice (except the fallbacks), the facts are true.
test('one award per team in thousands of random games, both modes, 1–6 teams', () => {
  for (let n = 0; n < 1500; n++) {
    const teams = 1 + (n % 6), all = n % 3 === 0, st = fresh(teams, { allAnswer: all });
    const list = R.shuffle(ids(st)).slice(0, 6 + (n % 25));
    list.forEach(id => {
      const g = st.game, alloc = {};
      if (all) g.teams.forEach(tm => { if (Math.random() < 0.5) alloc[tm.id] = 100; });
      else { const r = Math.random(); if (r < 0.55) alloc[g.turn] = 200; else if (r < 0.75) alloc[g.teams[Math.floor(Math.random() * teams)].id] = 300; }
      if (Math.random() < 0.15) g.jokers.push(id);
      settle(st, id, alloc);
    });
    const aw = R.awardsIn(st), label = 'game ' + n;
    assert.equal(aw.length, teams, label);
    assert.deepEqual(aw.map(a => a.tm.id), st.game.teams.map(tm => tm.id), label + ': in team order');
    const kinds = aw.map(a => a.kind).filter(k => k !== 'moment' && k !== 'spirit');
    assert.equal(new Set(kinds).size, kinds.length, label + ': no kind twice ' + kinds);
    aw.forEach(a => {
      if (a.kind === 'spirit') assert.ok(!Object.values(st.game.played).some(e => R.allocOf(e, a.tm.id) > 0), label + ': team spirit only without points');
      if (a.kind === 'streak') assert.ok(a.n >= R.STREAK_MIN);
      if (a.kind === 'big' || a.kind === 'moment') assert.ok(Object.values(st.game.played).some(e => R.allocOf(e, a.tm.id) === a.n), label + ': the catch happened');
    });
  }
});

test('titles: the clear best team gets its title; a team without any fact gets its best moment', () => {
  const st = fresh(3), g = st.game;
  // T0: right three times in its own turn (streak), T1 steals twice, T2 rescues nothing, gets one 100 on its own turn
  settle(st, 'q0_0', { T0: 100 }); settle(st, 'q0_1', { T0: 100 }); settle(st, 'q0_2', { T2: 100 });
  settle(st, 'q1_0', { T0: 100 }); settle(st, 'q1_1', {}); settle(st, 'q1_2', { T1: 100 });
  settle(st, 'q2_0', { T0: 100 }); settle(st, 'q2_1', {}); settle(st, 'q2_2', { T1: 100 });
  const aw = R.awardsIn(st), by = Object.fromEntries(aw.map(a => [a.tm.id, a]));
  assert.ok(['streak', 'accurate', 'cat'].includes(by.T0.kind), 'T0: ' + by.T0.kind);
  assert.equal(by.T1.kind, 'steal'); assert.equal(by.T1.n, 2);
  assert.notEqual(by.T2.kind, 'spirit', 'T2 scored once: a fact, not team spirit');
  assert.equal(g.teams.length, 3);
});

test('comeback: a team that closed a big gap, also when it did not win', () => {
  const st = fresh(2);
  settle(st, 'q0_4', {}); settle(st, 'q1_4', { T1: 500 }); settle(st, 'q2_4', {}); settle(st, 'q3_4', { T1: 500 });
  settle(st, 'q4_4', { T0: 500 }); settle(st, 'q5_3', {}); settle(st, 'q0_3', { T0: 400 }); settle(st, 'q1_3', {});
  const f = R.awardFacts(st);
  assert.ok(f.comeback.T0, 'T0 was 1000 behind and ended 100 behind'); assert.equal(f.comeback.T0.n, 900); assert.equal(f.comeback.T0.x.won, 0);
});
