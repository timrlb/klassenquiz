// How many catch-up power-ups come up in typical games (replaces tests/pu_sim.py, Etappe 3, Dec 2026). Plays N games per mode,
// board size and team count with the real rules (seeded, so every run plays the same games) and checks the targets Tim set:
// with 30 questions about 4–6 per game ("not every 2–3 turns, but only 2–3 per game would be boring"), at least 4 answers
// between two power-up moments. PU_SIM=1 node --test tests/rules/pu_sim.test.js prints the table (PU_SIM=2000 for more games).
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { load, seeded } = require('./_load.js'), { playGame } = require('./_game.js');
const N = Number(process.env.PU_SIM) > 1 ? Number(process.env.PU_SIM) : 300;

function simulate(all, cats, teams) {
  const R = load(1000 * cats + 10 * teams + (all ? 1 : 0)), rand = seeded(7 * cats + teams + (all ? 100 : 0));
  const cnt = [], gap = []; let moments = 0;
  for (let i = 0; i < N; i++) {
    const { gifts } = playGame(R, { teams, cats, all, rand });
    const at = [...new Set(gifts.map(x => x[0]))];
    cnt.push(gifts.length); moments += at.length;
    for (let j = 1; j < at.length; j++) gap.push(at[j] - at[j - 1]);
  }
  cnt.sort((a, b) => a - b);
  return { mean: cnt.reduce((a, b) => a + b, 0) / N, p10: cnt[Math.floor(N * 0.1)], p90: cnt[Math.floor(N * 0.9)], max: cnt[N - 1],
    none: cnt.filter(x => !x).length / N, moments: moments / N, gapMean: gap.length ? gap.reduce((a, b) => a + b, 0) / gap.length : null, gapMin: gap.length ? Math.min(...gap) : null };
}
const table = [];
for (const all of [false, true]) for (const cats of [6, 4, 2]) for (const teams of [2, 3, 4, 5, 6]) {
  test((all ? 'all answer' : 'one team') + ', ' + cats * 5 + ' questions, ' + teams + ' teams', () => {
    const r = simulate(all, cats, teams);
    table.push([all ? 'all answer' : 'one team  ', String(cats * 5).padStart(2) + ' questions', teams + ' teams', 'per game ' + r.mean.toFixed(1) + ' (' + r.p10 + '-' + r.p90 + ', max ' + r.max + ', none ' + Math.round(r.none * 100) + ' %)',
      'moments ' + r.moments.toFixed(1), 'answers between ' + (r.gapMean == null ? '-' : r.gapMean.toFixed(1) + ' (min ' + r.gapMin + ')')].join('  '));
    if (r.gapMin != null) assert.ok(r.gapMin >= 4, 'at least 4 answers between two power-up moments, got ' + r.gapMin);
    if (cats === 6) assert.ok(r.mean >= 3 && r.mean <= 6.5, '30 questions: about 4–6 per game, got ' + r.mean.toFixed(2));
    if (cats === 4) assert.ok(r.mean >= 1.2 && r.mean <= 4.5, '20 questions: about 1.5–3.6 per game, got ' + r.mean.toFixed(2));
    if (cats === 2) assert.ok(r.mean <= 1.5, '10 questions: at most about one per game, got ' + r.mean.toFixed(2));
  });
}
test.after(() => { if (process.env.PU_SIM) console.log('\n' + table.join('\n')); });
