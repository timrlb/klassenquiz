// Catch-up power-ups: when they are given, to whom, which kind, swap, use, mode change, old saved games.
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { load } = require('./_load.js'), { makeQuiz, makeGame, settings, state } = require('./_game.js');
const R = load(3);
let clock = 1;
const book = (st, id, alloc) => R.bookAnswer(st, id, alloc, { at: clock++, timing: null });
/** 2 teams, T1 far behind after `answers` answers (T0 wins everything). */
function behindGame(teams, answers, o) {
  const st = state(R, makeQuiz(6), makeGame(R, teams), settings(o)), ids = [...st.index.keys()];
  for (let i = 0; i < answers; i++) { const t = st.game.turn; book(st, ids[i], t === 'T0' ? { T0: 500 } : {}); }
  return st;
}
const ui = { busy: false, board: true, question: null };

test('given only at a round end, 2 rounds apart with 2–3 teams, every round with 4–6', () => {
  let st = behindGame(2, 3); assert.equal(R.givePowerUps(st), null, 'not in the middle of a round');
  st = behindGame(2, 2); assert.equal(R.givePowerUps(st), null, 'not after the first round (2 teams)');
  st = behindGame(2, 4); const r = R.givePowerUps(st);
  assert.equal(r.length, 1); assert.equal(r[0].tm.id, 'T1'); assert.equal(st.game.pu.T1, r[0].kind);
  assert.equal(st.game.puLast, 2); assert.equal(st.game.puDone, 2);
  assert.equal(R.givePowerUps(st), null, 'the same round end is not checked twice');
  st = behindGame(4, 4); assert.ok(R.givePowerUps(st), '4 teams: after the first round');
});

test('strong ones from 2.5 average questions behind, light ones from 1, nothing closer', () => {
  // average question 300: 4 answers, T0 gets 2 × 500 = 1000 → 3.3 behind → strong
  let st = behindGame(2, 4); assert.ok(R.PU[R.givePowerUps(st)[0].kind].strong);
  st = state(R, makeQuiz(6), makeGame(R, 2), settings()); const ids = [...st.index.keys()];
  book(st, ids[0], { T0: 400 }); book(st, ids[1], {}); book(st, ids[2], {}); book(st, ids[3], {});
  assert.equal(R.PU[R.givePowerUps(st)[0].kind].strong, false, '400 = 1.3 behind: light');
  st = state(R, makeQuiz(6), makeGame(R, 2), settings());
  book(st, ids[0], { T0: 200 }); book(st, ids[1], {}); book(st, ids[2], {}); book(st, ids[3], {});
  assert.equal(R.givePowerUps(st), null, '200 behind: nothing');
});

test('fair by turns: a team that simply had fewer turns is not behind', () => {
  const st = state(R, makeQuiz(6), makeGame(R, 2), settings()), ids = [...st.index.keys()];
  // T0 gets an extra turn and wins three times, T1 had one turn less
  book(st, ids[0], { T0: 300 }); book(st, ids[1], {}); st.game.extra = 'T0'; book(st, ids[2], { T0: 300 }); book(st, ids[3], { T0: 300 }); book(st, ids[4], {});
  // 900 behind = 3 questions, minus 1 turn less = 2 → light, not strong
  const r = R.givePowerUps(st); assert.ok(r); assert.equal(R.PU[r[0].kind].strong, false);
});

test('never with one team, never for the leader, at most one per team, not in the last round', () => {
  assert.equal(R.givePowerUps(behindGame(1, 4)), null);
  let st = behindGame(2, 4); st.game.pu.T1 = 'swap';
  assert.equal(R.givePowerUps(st), null, 'T1 already holds one');
  st = behindGame(2, 4); st.game.turbo = ['T1']; assert.equal(R.givePowerUps(st), null, 'T1 has one switched on');
  st = behindGame(2, 4); st.settings.powerUps = false; assert.equal(R.givePowerUps(st), null, 'switched off');
  st = behindGame(2, 29); st.game.puDone = 0; st.game.puLast = 0;
  assert.equal(R.givePowerUps(st), null, 'one question left: no round left to use it');
});

test('4–6 teams, one on turn: a second one for the next team up if it trails by 2; "all answer" only one', () => {
  const play = all => {
    const st = state(R, makeQuiz(6), makeGame(R, 4), settings({ allAnswer: all })), ids = [...st.index.keys()];
    // T0 1000, T1 900, T2 and T3 nothing → both trail by 3+ average questions
    book(st, ids[0], all ? { T0: 500, T1: 500 } : { T0: 500 }); book(st, ids[1], all ? { T0: 500, T1: 400 } : { T1: 500 });
    book(st, ids[2], all ? {} : { T0: 500 }); book(st, ids[3], all ? {} : { T1: 400 });
    return R.givePowerUps(st);
  };
  const one = play(false); assert.equal(one.length, 2); assert.deepEqual(one.map(x => x.tm.id).sort(), ['T2', 'T3']);
  assert.notEqual(one[0].kind, one[1].kind, 'the second one differs');
  const all = play(true); assert.equal(all.length, 1);
  assert.ok(['swap', 'turbo'].includes(all[0].kind), '"all answer": only swap and turbo');
});

test('variety: a team never gets the same kind again while the other one of the strength is there', () => {
  for (let i = 0; i < 200; i++) {
    const st = state(R, makeQuiz(6), makeGame(R, 2), settings());
    st.game.played.x = { alloc: {}, turn: 'T1', tb: ['T1'] };   // T1 used a turbo before
    assert.equal(R.pickKind(st, ['turbo', 'extra'], st.game.teams[1]), 'extra');
  }
  const st = state(R, makeQuiz(6), makeGame(R, 2), settings()), seen = new Set();
  for (let i = 0; i < 100; i++) seen.add(R.pickKind(st, ['turbo', 'extra'], st.game.teams[1]));
  assert.deepEqual([...seen].sort(), ['extra', 'turbo'], 'a coin toss when both are equal');
});

test('swap: same row first, then cheaper, then dearer; no jokers; seen and empty ones last', () => {
  const st = state(R, makeQuiz(3), makeGame(R, 2), settings()), g = st.game;
  assert.deepEqual(R.swapPool(st, 'q0_2').sort(), ['q1_2', 'q2_2']);
  g.jokers = ['q1_2']; assert.deepEqual(R.swapPool(st, 'q0_2'), ['q2_2'], 'never a joker');
  g.seen = ['q2_2']; assert.deepEqual(R.swapPool(st, 'q0_2').sort(), ['q0_1', 'q1_1', 'q2_1'], 'seen ones skipped: next cheaper row');
  ['q0_0', 'q1_0', 'q2_0', 'q0_1', 'q1_1', 'q2_1'].forEach(id => { g.played[id] = { alloc: {} }; });
  assert.deepEqual(R.swapPool(st, 'q0_2').sort(), ['q0_3', 'q1_3', 'q2_3'], 'no cheaper one left: dearer row');
  const base = R.swapIn(st, g.teams[0], 'q0_2', 'q1_4');
  assert.equal(base, 300); assert.equal(R.valueAt(st, 'q1_4'), 300, 'the drawn question counts the chosen value');
  assert.ok(g.seen.includes('q0_2'), 'the first question stays open and is marked as seen');
  book(st, 'q1_4', { T0: 300 });
  assert.equal(g.played.q1_4.base, 300); assert.equal(g.played.q1_4.sw, 'q0_2'); assert.equal(g.swap, null);
  assert.equal(R.valueAt(st, 'q1_4'), 300, 'stays 300 after the answer');
});

test('when a power-up can be used, and why not', () => {
  const st = state(R, makeQuiz(3), makeGame(R, 2), settings()), [t0, t1] = st.game.teams;
  assert.deepEqual(R.puUsableAt(st, t0, 'turbo', ui), { ok: true });
  assert.equal(R.puUsableAt(st, t1, 'turbo', ui).why, 'puWhyTurn');
  assert.equal(R.puUsableAt(st, t0, 'extra', { ...ui, busy: true }).why, 'puWhyTurn');
  assert.equal(R.puUsableAt(st, t0, 'swap', ui).why, 'puWhyQuestion', 'swap only on the question card');
  assert.deepEqual(R.puUsableAt(st, t0, 'second', { busy: false, board: false, question: 'q0_0' }), { ok: true });
  st.index.get('q0_0').item.type = 'tf';
  assert.equal(R.puUsableAt(st, t0, 'second', { busy: false, board: false, question: 'q0_0' }).why, 'puWhyTf');
  st.settings.allAnswer = true;
  assert.equal(R.puUsableAt(st, t1, 'turbo', ui).why, 'puWhyTurn', '"all answer": turbo in the own turn only (Tim, 16.12.2026)');
  assert.deepEqual(R.puUsableAt(st, t0, 'turbo', ui), { ok: true });
  assert.deepEqual(R.puUsableAt(st, t0, 'second', { busy: false, board: false, question: 'q0_1' }), { ok: true }, '"all answer": second chance = two answers (Tim, 16.12.2026)');
  assert.equal(R.puUsableAt(st, t0, 'second', ui).why, 'puWhyQuestion');
  assert.equal(R.puUsableAt(st, t0, 'swap', { busy: false, board: false, question: 'q0_1' }).why, 'puWhyMode', 'no swap when all answer');
  assert.equal(R.puUsableAt(st, t0, 'extra', ui).why, 'puWhyMode');
  assert.equal(R.puUsableAt(st, t0, 'radar', ui).why, 'puWhyMode');
});

test('second chance and extra turn are recorded with the answer', () => {
  const st = state(R, makeQuiz(3), makeGame(R, 2), settings()), g = st.game;
  g.second = { id: 'q0_0', team: 'T0' }; book(st, 'q0_0', {});
  assert.equal(g.played.q0_0.sc, 'T0'); assert.equal(g.second, null);
  g.extra = 'T1'; book(st, 'q0_1', { T1: 200 });
  assert.equal(g.played.q0_1.xt, true); assert.equal(g.turn, 'T1'); assert.equal(g.extra, null);
  g.extra = 'T1'; st.settings.powerUps = false; book(st, 'q0_2', {});
  assert.equal(g.turn, 'T0', 'power-ups off: no extra turn'); assert.equal(g.extra, 'T1', '... but it stays');
});

test('switching to "all answer" converts swap, extra turn and joker radar, back nothing changes', () => {
  const g = makeGame(R, 4); g.pu = { T0: 'swap', T1: 'turbo', T3: 'radar' }; g.extra = 'T2';
  assert.deepEqual(R.fitPowerUps(g, settings()), [], 'one team on turn: nothing to convert');
  const out = R.fitPowerUps(g, settings({ allAnswer: true }));
  assert.deepEqual(out.map(x => [x.tm.id, x.from, x.to]), [['T0', 'swap', 'second'], ['T3', 'radar', 'turbo'], ['T2', 'extra', 'turbo']]);
  assert.deepEqual(g.pu, { T0: 'second', T1: 'turbo', T2: 'turbo', T3: 'turbo' }); assert.equal(g.extra, null);
  assert.equal(R.puDescFor(settings({ allAnswer: true }), 'turbo'), 'puTurboDescAll');
  assert.equal(R.puDescFor(settings({ allAnswer: true }), 'second'), 'puSecondDescAll');
  assert.equal(R.puDescFor(settings(), 'turbo'), 'puTurboDesc');
});

test('old and broken saved power-up fields are read safely', () => {
  const g = makeGame(R, 2);
  R.readPowerUps(null, g); assert.deepEqual(g.pu, {}); assert.equal(g.second, null);
  R.readPowerUps({ pu: { T0: 'turbo', T1: 'toString', T9: 'swap' }, puDone: 3, puLast: -1, turbo: ['T1', 'T1', 'T7', 5], extra: 'T7',
    seen: ['a', 1], swap: { from: 'a', to: 'b', base: 0 }, second: { id: 'x', team: 'T1' } }, g);
  assert.deepEqual(g.pu, { T0: 'turbo' }, 'unknown kinds and teams dropped');
  assert.equal(g.puDone, 3); assert.equal(g.puLast, 0);
  assert.deepEqual(g.turbo, ['T1']); assert.equal(g.extra, null); assert.deepEqual(g.seen, ['a']);
  assert.equal(g.swap, null, 'a swap without a value is dropped'); assert.deepEqual(g.second, { id: 'x', team: 'T1' });
});

test('joker radar: given only while a joker is open, finds one, recorded, becomes a turbo when no joker is left', () => {
  const st = state(R, makeQuiz(3), makeGame(R, 2), settings()), g = st.game, [t0, t1] = g.teams;
  assert.deepEqual(R.radarPool(st), [], 'no joker on the board');
  assert.equal(R.puUsableAt(st, t0, 'radar', ui).why, 'puWhyNoJoker');
  g.jokers = ['q1_3', 'q2_4'];
  assert.deepEqual(R.radarPool(st).sort(), ['q1_3', 'q2_4']);
  assert.deepEqual(R.puUsableAt(st, t0, 'radar', ui), { ok: true });
  assert.equal(R.puUsableAt(st, t1, 'radar', ui).why, 'puWhyTurn', 'own turn only');
  assert.equal(R.puUsableAt(st, t0, 'radar', { busy: false, board: false, question: 'q0_0' }).why, 'puWhyTurn', 'on the board only');
  const id = R.radarFind(st, t0); assert.ok(g.jokers.includes(id)); assert.deepEqual(g.radar, [{ id, team: 'T0' }]);
  assert.ok(R.radarFoundAt(st, id), 'shown on the board');
  assert.deepEqual(R.radarPool(st), g.jokers.filter(x => x !== id), 'a found joker is not found again');
  book(st, 'q0_0', { T0: 100 });
  assert.deepEqual(g.radar, [{ id, team: 'T0' }], 'the team chose another question: the found joker stays shown (Tim, 16.12.2026)');
  book(st, id, { T1: R.valueAt(st, id) });
  assert.equal(g.played[id].rd, 'T0'); assert.equal(g.played[id].jk, true); assert.deepEqual(g.radar, []); assert.ok(!R.radarFoundAt(st, id));
  g.pu.T1 = 'radar';
  assert.deepEqual(R.radarToTurbo(st), [], 'one joker still open');
  book(st, g.jokers.find(x => x !== id), {});
  assert.deepEqual(R.radarToTurbo(st).map(tm => tm.id), ['T1']); assert.equal(g.pu.T1, 'turbo');
  st.settings.jokers = false; g.pu.T1 = 'radar';
  assert.deepEqual(R.radarToTurbo(st), [], 'jokers switched off: the radar only waits');
});

test('joker radar: two found jokers stay shown; when every open joker is found, no radar is given and a held one becomes a turbo', () => {
  const st = state(R, makeQuiz(3), makeGame(R, 2), settings()), g = st.game, [t0, t1] = g.teams;
  g.jokers = ['q1_3', 'q2_4'];
  const a = R.radarFind(st, t0), b = R.radarFind(st, t1);
  assert.deepEqual([a, b].sort(), ['q1_3', 'q2_4']); assert.equal(g.radar.length, 2);
  assert.deepEqual(R.radarPool(st), []);
  g.pu.T0 = 'radar'; assert.deepEqual(R.radarToTurbo(st).map(tm => tm.id), ['T0']);
  for (let i = 0; i < 30; i++) { const s2 = behindGame(2, 4); s2.game.jokers = ['q5_4']; s2.game.radar = [{ id: 'q5_4', team: 'T1' }];
    (R.givePowerUps(s2) || []).forEach(x => assert.notEqual(x.kind, 'radar')); }
});

test('joker radar is only given while a joker is open', () => {
  for (let i = 0; i < 40; i++) {
    const st = behindGame(2, 4); st.game.jokers = [];
    const r = R.givePowerUps(st); assert.ok(r);
    r.forEach(x => assert.notEqual(x.kind, 'radar'));
  }
  let seen = false;
  for (let i = 0; i < 60 && !seen; i++) {
    const st = behindGame(2, 4); st.game.jokers = ['q5_4'];
    const r = R.givePowerUps(st); seen = r.some(x => x.kind === 'radar');
  }
  assert.ok(seen, 'with an open joker the radar comes up among the strong ones');
});
