"""Simulates typical games to see how many catch-up power-ups come up (not a test, run by hand after changing the rules):
python3 tests/pu_sim.py [games per setting]. Uses the real puCheck of the built app. Teams have a random strength (40-85 %
right, less on dearer questions), lower values are picked a bit earlier, jokers count double, a held power-up is used at the
next chance. Prints per mode, number of questions and teams: power-ups per game (mean, 10-90 %), moments with a power-up
and the answers between two moments. Result Dec 2026 (30 questions): 3.3-5.5 per game, at least 4 answers apart."""
import asyncio, functools, http.server, sys, threading
from playwright.async_api import async_playwright
from _common import ROOT, CHROME
N = int(sys.argv[1]) if len(sys.argv) > 1 else 300
SIM = r'''
(() => {
const g = __cq.game, quiz = __cq.quiz, cats = quiz.categories, S = __cq.settings;
const allIds = cats.flatMap(c => c.items.map(i => i.id)), val = {}, row = {};
cats.forEach(c => c.items.forEach((it, r) => { val[it.id] = quiz.points[r]; row[it.id] = r; }));
S.powerUps = true;
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
function game1(nT, nQ, all) {
  const useIds = cats.slice(0, nQ / 5).flatMap(c => c.items.map(i => i.id));
  g.teams = Array.from({ length: nT }, (_, i) => ({ id: 'T' + i, name: 'Team ' + (i + 1), adjust: 0 }));
  g.played = {}; allIds.forEach(id => { if (!useIds.includes(id)) g.played[id] = { alloc: {} }; });
  g.pu = {}; g.puDone = 0; g.puLast = 0; g.turbo = []; g.extra = null; g.seen = []; g.swap = null; g.decidedShown = false; g.ended = false; g.finishedShown = false;
  S.allAnswer = all;
  const skill = g.teams.map(() => 0.4 + Math.random() * 0.45);
  const jokers = shuffle(useIds).slice(0, Math.round(nQ / 6));
  const open = shuffle(useIds).sort((a, b) => row[a] - row[b] + (Math.random() - 0.5) * 3);   // lower values a bit earlier
  let turn = 0, t = 1000, n = 0; const gifts = [];
  while (open.length) {
    const tm = g.teams[turn];
    let turbo = [], extra = false, boost = null;
    // held power-ups are used at the next chance (turbo: any team in "all answer"; others: on own turn)
    g.teams.forEach((x, i) => { const k = g.pu[x.id]; if (k === 'turbo' && (all || i === turn)) { turbo.push(x.id); delete g.pu[x.id]; } });
    const k = g.pu[tm.id]; if (k) { delete g.pu[tm.id]; if (k === 'extra') extra = true; else boost = k; }
    const id = open.shift(), jk = jokers.includes(id), v = val[id] * (jk ? 2 : 1);
    if (jk) turbo.forEach(x => { g.pu[x] = 'turbo'; }), turbo = [];
    const p = i => { let q = Math.max(0.1, skill[i] - 0.07 * row[id]); if (boost === 'second' && i === turn) q = q + (1 - q) * q * 0.6; if (boost === 'swap' && i === turn) q = Math.min(0.95, q + 0.1); return q; };
    const alloc = {};
    if (all) g.teams.forEach((x, i) => { alloc[x.id] = Math.random() < p(i) ? v * (turbo.includes(x.id) ? 2 : 1) : 0; });
    else alloc[tm.id] = Math.random() < p(turn) ? v * (turbo.includes(tm.id) ? 2 : 1) : 0;
    g.played[id] = { alloc, at: t++, turn: tm.id }; n++;
    let skip = false;
    if (!open.length) skip = true;
    else if (!g.decidedShown && __cq.decidedWinner()) { g.decidedShown = true; skip = true; }
    if (!skip) { const r = __cq.puCheck(); if (r) r.forEach(x => gifts.push([n, x.kind, g.teams.indexOf(x.tm)])); }
    if (!extra) turn = (turn + 1) % nT;
  }
  return gifts;
}
const out = {};
for (const all of [false, true]) for (const nQ of [30, 20, 10]) for (const nT of [2, 3, 4, 5, 6]) {
  const N = GAMES, cnt = [], gap = []; let mom = 0;
  for (let i = 0; i < N; i++) {
    const gs = game1(nT, nQ, all), at = [...new Set(gs.map(x => x[0]))];   // moments: answers after which one or two came
    cnt.push(gs.length); mom += at.length; for (let j = 1; j < at.length; j++) gap.push(at[j] - at[j - 1]);
  }
  cnt.sort((a, b) => a - b);
  const mean = cnt.reduce((a, b) => a + b, 0) / N, q = f => cnt[Math.floor(N * f)];
  out[(all ? 'all answer ' : 'one team   ') + String(nQ).padStart(2) + ' questions ' + nT + ' teams'] = 'per game ' + mean.toFixed(1) + ' (' + q(0.1) + '-' + q(0.9) + ', max ' + cnt[N - 1] + ', none ' + (cnt.filter(x => !x).length / N * 100).toFixed(0) +
    '%)  moments ' + (mom / N).toFixed(1) + '  answers between ' + (gap.length ? (gap.reduce((a, b) => a + b, 0) / gap.length).toFixed(1) + ' (min ' + Math.min(...gap) + ')' : '-');
}
return Object.entries(out).map(([k, v]) => k + '  ' + v).join('\n');
})()
'''
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

async def main():
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(ROOT)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        pg = await (await b.new_context(service_workers='block')).new_page()
        await pg.goto('http://127.0.0.1:%d/index.html' % srv.server_address[1])
        await pg.wait_for_function('document.body.classList.contains("ready")'); await pg.wait_for_timeout(600)
        await pg.evaluate('__cq.settings.sound = false')
        print(await pg.evaluate(SIM.replace('GAMES', str(N))))
        await b.close()
    srv.shutdown()
asyncio.run(main())
