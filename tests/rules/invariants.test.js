// Thousands of random games by the rules: after every step the score is the correction plus all points given, a turbo never
// sits on a joker, no team holds two power-ups, the leader never gets one, every game ends with all questions played.
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { load, seeded } = require('./_load.js'), { playGame } = require('./_game.js');

for (const all of [false, true]) {
  test((all ? '"all answer"' : 'one team on turn') + ': 1500 random games keep every rule', () => {
    const R = load(all ? 11 : 12), rand = seeded(all ? 21 : 22);
    for (let i = 0; i < 1500; i++) {
      const teams = 1 + (i % 6), cats = 2 + (i % 5);
      const { st, answers, decided } = playGame(R, { teams, cats, all, steal: i % 2 === 0, jokers: i % 7 !== 0, powerUps: i % 9 !== 0, finale: i % 3 !== 0, check: true, rand });
      const fn = Object.values(st.game.played).filter(e => e.fn).length;
      assert.equal(fn, st.settings.finale ? R.finaleSize(st) : 0, 'Endspurt: exactly the last third counts double');
      if (decided) {
        const s = st.game.teams.map(tm => R.scoreOf(st.game, tm)), top = R.scoreOf(st.game, decided);
        assert.ok(s.filter(v => v >= top).length === 1, '"decided" was right: that team wins alone');
      }
      assert.equal(answers, cats * 5, 'every question answered once');
      assert.ok(R.completeIn(st));
      assert.equal(st.game.swap, null); assert.equal(st.game.second, null); assert.deepEqual(st.game.radar, []);
      if (!st.settings.powerUps) assert.deepEqual(st.game.pu, {}, 'power-ups off: none given');
    }
  });
}
