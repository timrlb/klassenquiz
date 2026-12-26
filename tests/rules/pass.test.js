// Passing a question on and answering by tapping options (Etappe 7): who may get it, how often, the points, power-ups, turns.
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { load } = require('./_load.js'), { makeQuiz, makeGame, settings, state, invariants, playGame } = require('./_game.js');
const R = load(11);
let clock = 1000;
const settle = (st, id, alloc) => R.settleAnswer(st, id, alloc, { at: clock++, timing: null, leader: null });
/** A quiz whose question q0_0 is of the given kind: 'open', 'mc4' (right: B), 'mc3', 'mc2', 'tf' (true). */
function fresh(teams, kind, o) {
  const q = makeQuiz(5), it = q.categories[0].items[0];
  if (kind && kind.startsWith('mc')) { const n = Number(kind.slice(2)); it.type = 'mc'; it.opts = ['A', 'B', 'C', 'D'].slice(0, n).map((t, i) => ({ t, ok: i === 1 })); }
  if (kind === 'tf') { it.type = 'tf'; it.tf = true; }
  return state(R, q, makeGame(R, teams), settings(o));
}

test('open question: passed to every other team once, at random, never back to a team that tried', () => {
  const seen = new Set();
  for (let k = 0; k < 40; k++) {
    const st = fresh(4, 'open');
    assert.equal(R.answeringAt(st, 'q0_0'), 'T0');
    assert.equal(R.canPassAt(st, 'q0_0'), true, 'an open question may be passed right away');
    const got = [];
    for (let i = 0; i < 3; i++) { const to = R.passOnAt(st, 'q0_0'); assert.ok(to && to !== 'T0' && !got.includes(to)); got.push(to); assert.equal(R.answeringAt(st, 'q0_0'), to); }
    seen.add(got[0]);
    assert.equal(R.canPassAt(st, 'q0_0'), false, 'every team has tried');
    assert.equal(R.passOnAt(st, 'q0_0'), null);
    assert.deepEqual(R.triedAt(st, 'q0_0'), ['T0'].concat(got));
  }
  assert.equal(seen.size, 3, 'the first pass goes to any of the other teams');
});

test('no passing with one team, in "all teams answer", on played questions; no tapping there either', () => {
  const one = fresh(1, 'open'); assert.equal(R.canPassAt(one, 'q0_0'), false);
  const all = fresh(3, 'mc4', { allAnswer: true });
  assert.equal(R.canPassAt(all, 'q0_0'), false); assert.equal(R.tapsOptionsAt(all, 'q0_0'), false); assert.equal(R.tapOptionAt(all, 'q0_0', 0), null);
  const st = fresh(3, 'open'); settle(st, 'q0_0', {}); assert.equal(R.canPassAt(st, 'q0_0'), false, 'played');
  const tf1 = fresh(2, 'mc4'); tf1.index.get('q0_0').item.opts.forEach(o => { o.ok = false; });
  assert.equal(R.tapsOptionsAt(tf1, 'q0_0'), false, 'no right option marked: the options are not tapped');
});

test('multiple choice: a wrong tap strikes the option, then it may go on while two options are left (n options: n − 1 teams)', () => {
  const st = fresh(6, 'mc4'), id = 'q0_0';
  assert.equal(R.tapsOptionsAt(st, id), true);
  assert.equal(R.canPassAt(st, id), false, 'options: only after a wrong tap');
  let r = R.tapOptionAt(st, id, 0); assert.deepEqual(r, { right: false, end: false, team: 'T0' });
  assert.equal(R.canTapAt(st, id, 2), false, 'the team has answered: no second tap');
  assert.equal(R.canTapAt(st, id, 0), false);
  const a = R.passOnAt(st, id); assert.ok(a);
  assert.equal(R.canTapAt(st, id, 0), false, 'struck stays struck'); assert.equal(R.canTapAt(st, id, 2), true);
  r = R.tapOptionAt(st, id, 2); assert.equal(r.right, false); assert.equal(r.end, false, 'two options left: one more team');
  const b = R.passOnAt(st, id); assert.ok(b && b !== a);
  r = R.tapOptionAt(st, id, 3); assert.deepEqual(r, { right: false, end: true, team: b }, 'only the right option is left: over');
  assert.equal(R.canPassAt(st, id), false);
  assert.equal(R.triedAt(st, id).length, 3, '4 options: 3 teams at most');
  settle(st, id, {});
  assert.deepEqual(st.game.played[id].ps, [a, b]); assert.equal(st.game.pass, null);
});

test('true/false and two options: a wrong tap ends the question; a right tap names the team holding it', () => {
  for (const kind of ['tf', 'mc2']) {
    const st = fresh(3, kind), right = kind === 'tf' ? 0 : 1, wrong = 1 - right;
    assert.deepEqual(R.tapOptionAt(st, 'q0_0', wrong), { right: false, end: true, team: 'T0' }, kind);
    const st2 = fresh(3, kind);
    assert.deepEqual(R.tapOptionAt(st2, 'q0_0', right), { right: true, end: false, team: 'T0' }, kind);
    assert.equal(st2.game.pass, null, 'a right tap changes nothing: the caller books the points');
  }
});

test('"Keine Antwort" with options: nothing struck, no more taps, then it may go on; with one team it ends', () => {
  const st = fresh(3, 'tf'), id = 'q0_0';
  assert.deepEqual(R.noAnswerAt(st, id), { end: false, team: 'T0' });
  assert.deepEqual(st.game.pass.struck, [], 'nothing struck');
  assert.equal(R.canTapAt(st, id, 0), false, 'the team gave no answer: no tap afterwards');
  assert.equal(R.noAnswerAt(st, id), null, 'only once per team');
  assert.equal(R.canPassAt(st, id), true, 'true/false: both answers still open, so it can go on');
  const a = R.passOnAt(st, id);
  assert.equal(R.canTapAt(st, id, 0), true, 'the next team taps');
  assert.deepEqual(R.tapOptionAt(st, id, 0), { right: true, end: false, team: a });
  const one = fresh(1, 'mc4');
  assert.deepEqual(R.noAnswerAt(one, id), { end: true, team: 'T0' }, 'one team: nobody to pass to, over');
  const open = fresh(3, 'open');
  assert.equal(R.noAnswerAt(open, id), null, 'open questions are passed with the button, as before');
  const all = fresh(3, 'mc4', { allAnswer: true });
  assert.equal(R.noAnswerAt(all, id), null, 'not with "all teams answer"');
});

test('the team that gets it: full value with joker and turbo, whose turn stays, the turn moves on from the team on turn', () => {
  const st = fresh(3, 'open'), g = st.game; g.jokers = ['q0_1'];
  const to = R.passOnAt(st, 'q0_1');
  const v = R.valueForTeam(st, 'q0_1', to); assert.equal(v, 400, 'joker doubles for the team after the pass');
  settle(st, 'q0_1', { [to]: v });
  const e = g.played.q0_1;
  assert.equal(e.turn, 'T0', 'recorded as the turn of the team on turn'); assert.deepEqual(e.ps, [to]); assert.equal(g.turn, 'T1', 'next team after T0');
  assert.equal(R.scoreOf(g, g.teams.find(x => x.id === to)), 400);
  // turbo of the team on turn: counts for the team after the pass as well (as for stealing)
  const t = fresh(3, 'open'); t.game.turbo = ['T0'];
  const to2 = R.passOnAt(t, 'q1_2'); assert.equal(R.valueForTeam(t, 'q1_2', to2), 600);
  settle(t, 'q1_2', { [to2]: 600 }); assert.deepEqual(t.game.played.q1_2.tb, ['T0']); assert.deepEqual(t.game.turbo, [], 'turbo used');
  // extra turn of the team on turn: it stays on turn although another team answered
  const x = fresh(3, 'open'); x.game.extra = 'T0';
  const to3 = R.passOnAt(x, 'q0_0'); const res = settle(x, 'q0_0', { [to3]: 100 });
  assert.equal(res.keepTurn, true); assert.equal(x.game.turn, 'T0'); assert.equal(x.game.played.q0_0.xt, true);
  // a pass counts as nobody's turn
  assert.deepEqual(R.turnsIn(x), { T0: 1, T1: 0, T2: 0 });
});

test('second chance: only before the first pass; with options after a wrong tap and with two options left', () => {
  const ui = id => ({ busy: false, board: false, question: id });
  const st = fresh(3, 'open'), g = st.game, T0 = g.teams[0]; g.pu.T0 = 'second';
  assert.equal(R.puUsableAt(st, T0, 'second', ui('q0_0')).ok, true);
  R.passOnAt(st, 'q0_0');
  assert.deepEqual(R.puUsableAt(st, T0, 'second', ui('q0_0')), { ok: false, why: 'puWhyPassed' });
  // multiple choice with 4 options: wrong, second chance, wrong again: one pass left
  const m = fresh(3, 'mc4'), M0 = m.game.teams[0]; m.game.pu.T0 = 'second';
  assert.deepEqual(R.puUsableAt(m, M0, 'second', ui('q0_0')), { ok: false, why: 'puWhyMiss' }, 'first the wrong answer');
  assert.equal(R.tapOptionAt(m, 'q0_0', 0).end, false);
  assert.equal(R.puUsableAt(m, M0, 'second', ui('q0_0')).ok, true);
  delete m.game.pu.T0; m.game.second = { id: 'q0_0', team: 'T0' }; R.retryAt(m, 'q0_0');
  assert.equal(R.canTapAt(m, 'q0_0', 2), true, 'the team taps again'); assert.equal(R.canPassAt(m, 'q0_0'), false, 'not while it tries again');
  assert.equal(R.tapOptionAt(m, 'q0_0', 2).end, false);
  const to = R.passOnAt(m, 'q0_0'); assert.ok(to);
  assert.equal(R.tapOptionAt(m, 'q0_0', 3).end, true, '4 options + second chance = one pass');
  // three options: the second chance after one wrong tap (two left), a wrong tap that leaves one option ends it unless a second chance is held
  const three = fresh(2, 'mc3'), H = three.game.teams[0]; three.game.pu.T0 = 'second';
  const r = R.tapOptionAt(three, 'q0_0', 0); assert.equal(r.end, false, 'a held second chance keeps it open');
  assert.equal(R.secondLeftAt(three, 'q0_0'), true);
  assert.equal(R.puUsableAt(three, H, 'second', ui('q0_0')).ok, true);
  const two = fresh(1, 'mc3'); assert.equal(R.tapOptionAt(two, 'q0_0', 0).end, true, 'one team, no second chance: over');
  // true/false: never
  const tf = fresh(2, 'tf'), F = tf.game.teams[0]; tf.game.pu.T0 = 'second';
  assert.equal(R.tapOptionAt(tf, 'q0_0', 1).end, true);
  assert.equal(R.puUsableAt(tf, F, 'second', ui('q0_0')).ok, false);
});

test('second chance after "Keine Antwort": never with true/false or two options (Tim, 26.12.2026), from three options on yes', () => {
  const ui = { busy: false, board: false, question: 'q0_0' };
  for (const kind of ['tf', 'mc2']) {
    const st = fresh(3, kind), T0 = st.game.teams[0]; st.game.pu.T0 = 'second';
    assert.deepEqual(R.puUsableAt(st, T0, 'second', ui), { ok: false, why: 'puWhyTf' }, kind + ': before');
    assert.deepEqual(R.noAnswerAt(st, 'q0_0'), { end: false, team: 'T0' }, kind + ': it can still be passed on');
    assert.deepEqual(R.puUsableAt(st, T0, 'second', ui), { ok: false, why: 'puWhyTf' }, kind + ': after');
    assert.equal(R.secondLeftAt(st, 'q0_0'), false); assert.equal(R.canPassAt(st, 'q0_0'), true);
    assert.equal(st.game.pu.T0, 'second', 'the team keeps it');
    const one = fresh(1, kind); one.game.pu.T0 = 'second';
    assert.deepEqual(R.noAnswerAt(one, 'q0_0'), { end: true, team: 'T0' }, kind + ', one team: over');
  }
  const m = fresh(1, 'mc3'); m.game.pu.T0 = 'second';
  assert.deepEqual(R.noAnswerAt(m, 'q0_0'), { end: false, team: 'T0' }); assert.equal(R.secondLeftAt(m, 'q0_0'), true);
});

test('swap: only before the first try; with "all teams answer" as before', () => {
  const ui = id => ({ busy: false, board: false, question: id });
  const st = fresh(3, 'mc4'), T0 = st.game.teams[0]; st.game.pu.T0 = 'swap';
  assert.equal(R.puUsableAt(st, T0, 'swap', ui('q0_0')).ok, true);
  R.tapOptionAt(st, 'q0_0', 0);
  assert.deepEqual(R.puUsableAt(st, T0, 'swap', ui('q0_0')), { ok: false, why: 'puWhyTried' });
  const o = fresh(3, 'open'), O = o.game.teams[0]; o.game.pu.T0 = 'swap'; R.passOnAt(o, 'q0_0');
  assert.equal(R.puUsableAt(o, O, 'swap', ui('q0_0')).ok, false);
});

test('pass state ends with any answer; half the time, at least 10 s', () => {
  const st = fresh(3, 'open'); R.passOnAt(st, 'q0_0');
  settle(st, 'q1_0', { T0: 100 });
  assert.equal(st.game.pass, null, 'another question answered: the pass is over');
  assert.equal(st.game.played.q1_0.ps, undefined);
  assert.deepEqual([15, 20, 25, 30, 45, 0].map(R.passSeconds), [10, 10, 13, 15, 23, 0]);
});

test('reading: older games have no pass state, broken values are dropped, teams that are gone too', () => {
  const g = makeGame(R, 3);
  R.readPass({}, g); assert.equal(g.pass, null);
  R.readPass({ pass: { id: 'q0_0', teams: ['T1', 'T1', 'X', 5], struck: [0, 0, -1, 7, 2, 'a'], miss: 'yes' } }, g);
  assert.deepEqual(g.pass, { id: 'q0_0', teams: ['T1'], struck: [0, 2], miss: false });
  R.readPass({ pass: { teams: [] } }, g); assert.equal(g.pass, null);
});

test('thousands of games with passing: invariants hold, at most one team scores, passes never to the team on turn', () => {
  let passed = 0, mcPassed = 0;
  for (let k = 0; k < 300; k++) {
    const teams = 2 + (k % 5);
    const { st } = playGame(R, { teams, cats: 5, steal: false, pass: true, mc: true, check: k < 60 });
    for (const id in st.game.played) {
      const e = st.game.played[id];
      if (!e.ps) continue;
      passed++; if (st.index.get(id).item.type === 'mc') mcPassed++;
      assert.ok(!e.ps.includes(e.turn), 'never back to the team on turn');
      assert.equal(new Set(e.ps).size, e.ps.length, 'each team once');
      assert.ok(e.ps.length <= teams - 1);
      const it = st.index.get(id).item;
      if (it.type === 'mc') assert.ok(e.ps.length + 1 <= it.opts.length - 1, 'n options: n − 1 teams');
      assert.ok(Object.values(e.alloc).filter(v => v > 0).length <= 1, 'one team scores');
    }
    invariants(R, st, 'game ' + k);
  }
  assert.ok(passed > 300 && mcPassed > 50, 'the games really passed questions on (' + passed + ', ' + mcPassed + ' with options)');
});
