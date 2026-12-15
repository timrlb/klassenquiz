// Joker distribution on many random boards: count, even spread over the point values, at most one per category,
// only a fair share added in a running game, switching off and on.
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { load } = require('./_load.js'), { makeQuiz, makeGame } = require('./_game.js');
const R = load(7);

test('count: about every sixth field, at most 10', () => {
  assert.deepEqual([6, 25, 30, 36, 64, 3].map(R.jokerCount), [1, 4, 5, 6, 10, 1]);
  assert.equal(R.jokerCount(2), 0);
});

test('dealt evenly over the rows, at most one per category, never twice on a field (2000 boards)', () => {
  for (let i = 0; i < 2000; i++) {
    const cats = 2 + (i % 7), rows = 3 + (i % 6), q = makeQuiz(cats, Array.from({ length: rows }, (_, r) => 100 * (r + 1))), g = makeGame(R, 2);
    R.dealJokers(q, g, true);
    const want = Math.min(R.jokerCount(cats * rows), cats * rows), pos = R.indexQuiz(q);
    assert.equal(g.jokers.length, want, 'full number before the first answer');
    assert.equal(new Set(g.jokers).size, want);
    const perRow = new Array(rows).fill(0), perCat = new Array(cats).fill(0);
    g.jokers.forEach(id => { const p = pos.get(id); perRow[p.r]++; perCat[p.c]++; });
    assert.ok(Math.max(...perRow) - Math.min(...perRow) <= 1, 'rows differ by one joker at most: ' + perRow);
    if (want <= cats) assert.ok(Math.max(...perCat) <= 1, 'one per category: ' + perCat);
  }
});

test('the row without a joker is random (4 jokers on 5 rows)', () => {
  const missing = new Set();
  for (let i = 0; i < 300; i++) {
    const q = makeQuiz(5), g = makeGame(R, 2); q.categories = q.categories.slice(0, 5);
    // 25 fields → 4 jokers
    R.dealJokers(q, g, true);
    const rows = new Set(g.jokers.map(id => R.indexQuiz(q).get(id).r));
    for (let r = 0; r < 5; r++) if (!rows.has(r)) missing.add(r);
  }
  assert.equal(missing.size, 5);
});

test('running game: a reload adds none, switching on adds only a fair share of the open fields', () => {
  const q = makeQuiz(6), g = makeGame(R, 2);   // 30 fields → 5 jokers
  const ids = [...R.indexQuiz(q).keys()];
  ids.slice(0, 25).forEach(id => { g.played[id] = { alloc: {} }; });
  R.dealJokers(q, g, true);
  assert.equal(g.jokers.length, 0, 'reload never adds jokers');
  R.dealJokers(q, g, true, true);
  assert.equal(g.jokers.length, 1, '25 of 30 played: 1 joker');
  assert.ok(!g.played[g.jokers[0]], 'on an open field');
  const q2 = makeQuiz(2), g2 = makeGame(R, 2);   // 10 fields → 2 jokers
  [...R.indexQuiz(q2).keys()].slice(0, 8).forEach(id => { g2.played[id] = { alloc: {} }; });
  R.dealJokers(q2, g2, true, true);
  assert.equal(g2.jokers.length, 0, '2 × 2/10 = 0.4 → none');
});

test('switched off: open jokers go, played ones stay on record', () => {
  const q = makeQuiz(6), g = makeGame(R, 2);
  R.dealJokers(q, g, true);
  const played = g.jokers[0]; g.played[played] = { alloc: { T0: 200 }, jk: true };
  R.dealJokers(q, g, false);
  assert.deepEqual(g.jokers, [played]);
  const st = { quiz: q, game: g, settings: { sound: false, timer: 0, jokers: false, allAnswer: false, powerUps: true }, index: R.indexQuiz(q) };
  assert.equal(R.jokerAt(st, played), true);
});

test('board made smaller: jokers on removed fields go, too many open ones are trimmed', () => {
  const q = makeQuiz(6), g = makeGame(R, 2);
  R.dealJokers(q, g, true);
  q.categories = q.categories.slice(0, 2);   // 10 fields → 2 jokers
  R.dealJokers(q, g, true, true);
  const pos = R.indexQuiz(q);
  assert.ok(g.jokers.every(id => pos.has(id)));
  assert.equal(g.jokers.length, 2);
});
