"""Catch-up power-ups: who gets one when (round ends, gap between power-ups, deficit, order from the last team up, light/strong, mode), and each power-up
in the game: Turbo ×2 (doubles, kept on a joker, undo), extra turn, second chance (not for true/false), swap question (same row,
cheaper row, dearer row at the chosen value, first question stays open and marked), correction, the menu switch and the
"cannot be caught" message with a turbo."""
import asyncio
from playwright.async_api import async_playwright
from _common import URL, SHOTS, CHROME, check
SH = SHOTS + 'powerups_'
errors = []

# Scores via "adjust", played fields without points, the teams on turn one after the other: the check only looks at scores,
# turns (rounds) and how many fields are still open.
SETUP = '''([played, adj, allAnswer]) => { const g = __cq.game, ids = __cq.quiz.categories.flatMap(c => c.items.map(i => i.id));
  g.played = {}; ids.slice(0, played).forEach((id, i) => { g.played[id] = { alloc: {}, at: 1000 + i, turn: g.teams[i % g.teams.length].id }; });
  g.teams.forEach((t, i) => { t.adjust = adj[i] || 0; }); g.pu = {}; g.puDone = 0; g.puLast = 0; g.turbo = []; g.extra = null; g.seen = []; g.swap = null;
  __cq.settings.allAnswer = !!allAnswer; const r = __cq.puCheck(); return r && r[0]; }'''
# One more answer by the next team in turn, then the check: the index of the team that got one (a list when two got one), or null.
# drop: the team uses its power-up at once (so it may get another one later).
STEP = '''(adj, drop) => { const g = __cq.game, ids = __cq.quiz.categories.flatMap(c => c.items.map(i => i.id)), n = Object.keys(g.played).length;
  if (adj) g.teams.forEach((t, i) => { t.adjust = adj[i] || 0; });
  g.played[ids[n]] = { alloc: {}, at: 1000 + n, turn: g.teams[n % g.teams.length].id };
  const r = __cq.puCheck(); if (r && drop) r.forEach(x => { delete g.pu[x.tm.id]; }); const t = r && r.map(x => g.teams.indexOf(x.tm)); return t ? (t.length > 1 ? t : t[0]) : null; }'''
# Answers in a row: parts [[adjust, answers, use at once], ...] -> for every answer the team that got one (or null).
RUN = '''(parts) => { const step = ''' + STEP + ''', out = []; parts.forEach(([adj, n, drop]) => { for (let i = 0; i < n; i++) out.push(step(i ? null : adj, drop)); }); return out; }'''

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 1366, 'height': 1024}, locale='de-DE')
        # every power-up animation that appears is noted (kind + text), so a quick auto-close under load cannot be missed
        await ctx.add_init_script("""document.addEventListener('DOMContentLoaded', () => { window.__rv = []; const el = document.getElementById('puReveal');
          new MutationObserver(() => { if (el.classList.contains('visible')) window.__rv.push([...el.classList].find(c => c.startsWith('pk-')) + '|' + el.textContent); }).observe(el, { attributes: true, attributeFilter: ['class'] }); });""")
        pg = await ctx.new_page()
        pg.on('pageerror', lambda e: errors.append(('pageerror', str(e))))
        pg.on('console', lambda m: errors.append((m.type, m.text)) if m.type == 'error' and '404' not in m.text else None)
        wait = pg.wait_for_timeout
        scores = lambda: pg.evaluate('__cq.game.teams.map(t=>__cq.teamScore(t))')
        await pg.goto(URL); await pg.wait_for_function('document.body.classList.contains("ready")'); await wait(500)
        await pg.evaluate('__cq.settings.timer=0')
        check(errors, 'power-ups on by default', await pg.evaluate('__cq.settings.powerUps') is True)

        # ------------------------------------------------------------ who gets one (2 teams, 30 questions, average value 300)
        async def gift(played, adj, all_answer=False):
            return await pg.evaluate('(a) => { const r = (' + SETUP + ')(a); return r ? [__cq.game.teams.indexOf(r.tm), r.kind] : null; }', [played, adj, all_answer])
        async def run(adj, parts, all_answer=False):
            return await pg.evaluate('([adj, parts, all]) => { (' + SETUP + ')([0, adj, all]); return (' + RUN + ')(parts); }', [adj, parts, all_answer])
        N = None
        check(errors, 'no check before every team was on turn twice (3 answers)', await gift(3, [0, 900]) is None)
        light = await gift(4, [0, 600])
        check(errors, 'after 2 rounds, 600 behind (2 questions): the last team gets a light one', light and light[0] == 0 and light[1] in ('swap', 'second'), light)
        check(errors, 'only once per round end', await pg.evaluate('__cq.puCheck()') is None)
        strong = await gift(4, [0, 750])
        check(errors, '750 behind (2.5 questions): a strong one', strong and strong[0] == 0 and strong[1] in ('turbo', 'extra'), strong)
        check(errors, 'less than one question behind: none', await gift(4, [0, 290]) is None)
        check(errors, 'one round of questions left: still one', await gift(28, [0, 2000]) is not None)
        check(errors, 'less than one round of questions left: none', await gift(30, [0, 2000]) is None)
        check(errors, 'only right at a round end: a round end not checked is not made up in the next round', await gift(5, [0, 900]) is None)
        # rounds (Tim, Dec 2026): at the earliest 2 rounds after the start or the last power-up; too close: the next round end
        seq = await run([0, 600], [[[0, 600], 12, True]])
        check(errors, '2 teams, used at once: power-ups after rounds 2, 4 and 6 (answers 4, 8, 12), never in between', seq == [N, N, N, 0, N, N, N, 0, N, N, N, 0], seq)
        seq = await run([0, 100], [[[0, 100], 4, True], [[0, 600], 4, True]])
        check(errors, 'too close after 2 rounds: none; behind after round 3: one there', seq == [N, N, N, N, N, 0, N, N], seq)
        seq = await run([0, 600], [[[0, 600], 10, False]])
        check(errors, 'still holding one: no second one', seq == [N, N, N, 0, N, N, N, N, N, N], seq)
        r = await pg.evaluate('''(p) => { const g = __cq.game, keep = g.teams.slice(); g.teams = [keep[0]]; const r = (''' + SETUP + ''')([12, [0], false]);
          const s = (''' + RUN + ''')(p); g.teams = keep; return [r, s]; }''', [[[0], 6, True]])
        check(errors, 'one team: never a power-up', r == [None, [N] * 6], r)
        kinds = set()
        for _ in range(40):
            r = await gift(4, [0, 600], True); kinds.add(r[1] if r else None)
            r = await gift(4, [0, 1500], True); kinds.add(r[1] if r else None)
        check(errors, '"all answer" mode: only swap (light) and turbo (strong)', kinds == {'swap', 'turbo'}, kinds)
        kinds = set()
        for _ in range(60): r = await gift(4, [0, 600]); kinds.add(r[1])
        for _ in range(60): r = await gift(4, [0, 900]); kinds.add(r[1])
        check(errors, '"one team" mode: all four kinds come up', kinds == {'swap', 'second', 'turbo', 'extra'}, kinds)
        # fair: turns a team has had less than the leader count as questions it may still win (here the leader had 2 extra turns)
        TURNS = '''([turns, adj]) => { const f = ''' + SETUP + '''; f([turns[0] + turns[1], adj, false]); const g = __cq.game, ids = Object.keys(g.played), seq = [];
          for (let i = 0; i < turns[1] - turns[0]; i++) seq.push(1); for (let i = 0; i < turns[0]; i++) seq.push(1, 0);   // the last answer closes a round
          seq.forEach((t, k) => { g.played[ids[k]].turn = g.teams[t].id; }); g.puDone = 0; g.puLast = 0; g.pu = {};
          const r = __cq.puCheck(); return r ? [g.teams.indexOf(r[0].tm), r[0].kind] : null; }'''
        r = await pg.evaluate(TURNS, [[4, 6], [0, 300]])
        check(errors, 'fair: 300 behind but two turns fewer than the leader: none', r is None, r)
        r = await pg.evaluate(TURNS, [[5, 5], [0, 300]])
        check(errors, 'fair: 300 behind with as many turns: a light one', r and r[0] == 0 and r[1] in ('swap', 'second'), r)
        r = await pg.evaluate(TURNS, [[4, 6], [0, 900]])
        check(errors, 'fair: 900 behind, two turns fewer: counts as 1 question behind, a light one', r and r[0] == 0 and r[1] in ('swap', 'second'), r)
        # variety (Tim: "a team got the same one twice"): within a strength never the same kind again while the other is there
        VAR = '''([adj, mark]) => { const f = ''' + SETUP + '''; const out = {}; for (let i = 0; i < 40; i++) { const r = f([4, adj, false]); const g = __cq.game, ids = Object.keys(g.played);
          if (r) delete g.pu[r.tm.id]; mark.forEach(([k, j]) => { const e = g.played[ids[j]]; if (k === 'tb') e.tb = [e.turn]; else if (k === 'sc') e.sc = e.turn; else e[k] = k === 'sw' ? 'x' : true; });
          g.puDone = 0; g.puLast = 0; const x = __cq.puCheck(); const k = x ? x[0].kind : null; out[k] = (out[k] || 0) + 1; } return out; }'''
        r = await pg.evaluate(VAR, [[0, 600], [['sw', 0]]])
        check(errors, 'variety: team 1 swapped before: always the second chance next', r == {'second': 40}, r)
        r = await pg.evaluate(VAR, [[0, 600], [['sc', 0], ['sw', 1]]])
        check(errors, 'variety: each kind came once, team 1 had the second chance: a swap for team 1', r == {'swap': 40}, r)
        r = await pg.evaluate(VAR, [[0, 900], [['tb', 0]]])
        check(errors, 'variety: after a turbo, the extra turn (strong)', r == {'extra': 40}, r)
        r = await pg.evaluate(VAR, [[0, 900], [['xt', 2]]])
        check(errors, 'variety: after an extra turn, the turbo (strong)', r == {'turbo': 40}, r)
        # three teams: last one already has one -> the next one up, if it is far enough behind
        await pg.evaluate('''() => { const g = __cq.game; g.teams.push({ id: 'tC', name: 'Team 3', adjust: 0 }); __cq.render(); }''')
        r = await pg.evaluate('''() => { const f = ''' + SETUP + '''; f([6, [0, 300, 1200], false]); const g = __cq.game; g.pu = { [g.teams[0].id]: 'swap' }; g.puDone = 0; g.puLast = 0; const x = __cq.puCheck(); return x ? [g.teams.indexOf(x[0].tm), x[0].kind] : null; }''')
        check(errors, 'last team holds one: the second-to-last gets one (strong, 900 behind)', r and r[0] == 1 and r[1] in ('turbo', 'extra'), r)
        r = await pg.evaluate('''() => { const f = ''' + SETUP + '''; f([6, [0, 1000, 1200], false]); const g = __cq.game; g.pu = { [g.teams[0].id]: 'swap' }; g.puDone = 0; g.puLast = 0; return __cq.puCheck(); }''')
        check(errors, 'second-to-last close to the leader: nobody gets one', r is None)
        seq = await run([0, 600, 900], [[[0, 600, 900], 12, True]])
        check(errors, '3 teams: also at the earliest every 2 rounds (answers 6 and 12)', seq == [N] * 5 + [0] + [N] * 5 + [0], seq)
        # four to six teams: checked at the end of every round; the next team up when the last one still holds one
        await pg.evaluate('''() => { const g = __cq.game; g.teams.push({ id: 'tD', name: 'Team 4', adjust: 0 }); __cq.render(); }''')
        seq = await run([0, 900, 900, 900], [[[0, 900, 900, 900], 8, True]])
        check(errors, '4 teams: a power-up at the end of every round (answers 4 and 8)', seq == [N, N, N, 0, N, N, N, 0], seq)
        seq = await run([0, 450, 900, 900], [[[0, 450, 900, 900], 12, False]])
        check(errors, '4 teams, the last one holds one: the next team up after round 2, then nobody (too close)', seq == [N, N, N, 0, N, N, N, 1] + [N] * 4, seq)
        seq = await run([0, 300, 900, 900], [[[0, 300, 900, 900], 8, False]])
        check(errors, '4 teams, the next team up 2 questions behind too: both get one at the same round end', seq == [N, N, N, [0, 1], N, N, N, N], seq)
        seq = await run([0, 300, 900, 900], [[[0, 300, 900, 900], 4, False]], True)
        check(errors, '4 teams, "all answer": only one per round end', seq == [N, N, N, 0], seq)
        await pg.evaluate('''() => { const g = __cq.game; g.teams = g.teams.filter(t => t.id !== 'tC' && t.id !== 'tD'); g.pu = {}; __cq.settings.allAnswer = false; __cq.render(); }''')
        # ------------------------------------------------------------ start a real game; checks off (puDone high) until the last part
        await pg.evaluate('() => { const g = __cq.game; g.played = {}; g.teams.forEach(t => t.adjust = 0); g.pu = {}; g.puDone = 0; }')
        await pg.evaluate('__cq.startGame()'); await wait(4600)
        await pg.evaluate('() => { const g = __cq.game; g.turn = g.teams[0].id; g.puDone = 99; __cq.render(); }')
        jokers = await pg.evaluate('__cq.game.jokers')
        pts = await pg.evaluate('__cq.quiz.points')
        ids = await pg.evaluate('__cq.quiz.categories.map(c => c.items.map(i => i.id))')   # [col][row]
        cols = len(ids)
        tile = lambda iid: pg.locator('.tile[data-id="%s"]' % iid)
        plain = [ids[c][r] for r in range(5) for c in range(cols) if ids[c][r] not in jokers]
        t1 = await pg.evaluate('__cq.game.teams[0].id'); t2 = await pg.evaluate('__cq.game.teams[1].id')
        played = lambda iid: pg.evaluate('(id) => !!__cq.game.played[id]', iid)
        async def open_q(iid, reveal=True):
            await tile(iid).click(); await wait(1000)
            if await pg.locator('#jokerReveal.visible').count(): await pg.locator('#jokerReveal').click(); await wait(700)
            if reveal: await pg.click('#revealBtn'); await wait(700)
        async def award(name, ms=2300):
            main = pg.locator('#awardBar .award-btn', has_text=name)
            await (main.first if await main.count() else pg.locator('#awardBar .achip', has_text=name).first).click(); await wait(ms)
        async def reveal(kind, text=None):
            # the big power-up animation: right kind, then tap it away
            seen = await pg.evaluate('window.__rv.splice(0)')
            ok = any(x.startswith('pk-' + kind + '|') and (text is None or text.lower() in x.lower()) for x in seen)
            # a tap sends the coin off at once; wait until it has landed
            await pg.evaluate("() => { const e = document.getElementById('puReveal'); if (e.classList.contains('visible')) e.click(); }")
            await pg.wait_for_function("!document.getElementById('puReveal').classList.contains('visible')", timeout=5000); await wait(300)
            return ok
        await pg.evaluate('(t) => { __cq.game.pu[t] = "turbo"; __cq.render(); }', t1); await wait(500)
        badge = pg.locator('.team[data-team="%s"] .pu-badge' % t1)
        check(errors, 'badge on the team card', await badge.count() == 1 and 'TURBO' in (await badge.inner_text()).upper())
        await pg.screenshot(path=SH + '01_badge.png')
        await badge.click(); await wait(500)
        await pg.screenshot(path=SH + '02_modal.png')
        check(errors, 'tapping the badge explains it and offers "Jetzt einsetzen"', 'doppelt' in await pg.inner_text('#modalBox') and await pg.locator('#modalBox .btn.primary', has_text='Jetzt einsetzen').count() == 1)
        await pg.locator('#modalBox .btn.primary').click(); await wait(900)
        await pg.screenshot(path=SH + '02b_turbo_reveal.png')
        check(errors, 'using it shows the turbo animation', await reveal('turbo', 'doppelt'))
        check(errors, 'turbo switched on: no longer held, badge shows it is active', await pg.evaluate('[__cq.game.pu, __cq.game.turbo]') == [{}, [t1]] and await pg.locator('.team[data-team="%s"] .pu-badge.armed' % t1).count() == 1)
        await pg.screenshot(path=SH + '03_armed.png')
        await pg.locator('.team[data-team="%s"] .pu-badge' % t1).click(); await wait(400)
        await pg.locator('#modalBox .btn', has_text='Zurücknehmen').click(); await wait(400)
        check(errors, 'switched on by mistake: "Zurücknehmen" gives it back', await pg.evaluate('[__cq.game.pu, __cq.game.turbo]') == [{t1: 'turbo'}, []])
        await badge.click(); await wait(400); await pg.locator('#modalBox .btn.primary').click(); await wait(600); await reveal('turbo')
        # the other team cannot use a power-up out of turn
        await pg.evaluate('(t) => { __cq.game.pu[t] = "extra"; __cq.render(); }', t2); await wait(300)
        await pg.locator('.team[data-team="%s"] .pu-badge' % t2).click(); await wait(400)
        check(errors, 'not on turn: explained, no "Jetzt einsetzen"', 'dran' in await pg.inner_text('#modalBox .pu-modal-when.why') and await pg.locator('#modalBox .btn', has_text='Jetzt einsetzen').count() == 0)
        await pg.locator('#modalBox .btn.primary').click(); await wait(400)
        await pg.evaluate('(t) => { delete __cq.game.pu[t]; __cq.render(); }', t2)
        # a 200 question with turbo
        q1 = [x for x in plain if x in [ids[c][1] for c in range(cols)]][0]
        await open_q(q1, False)
        check(errors, 'question card shows "Turbo ×2" for the team', await pg.locator('#puNotice:not(.hidden)').count() == 1 and 'turbo' in (await pg.inner_text('#puNotice')).lower())
        check(errors, 'the card shows the doubled value (like a joker: it counts for whoever answers)', str(pts[1] * 2) in await pg.inner_text('#questionValue'), await pg.inner_text('#questionValue'))
        await pg.screenshot(path=SH + '04_turbo_card.png')
        await pg.click('#revealBtn'); await wait(700)
        check(errors, 'award button shows the doubled value', ('+%d' % (pts[1] * 2)) in await pg.locator('.award-btn').first.inner_text())
        steal = await pg.locator('#awardBar .achip', has_text='Team 2').first.inner_text()
        check(errors, 'stealing team: its chip shows the doubled value too (Tim: the turbo counts for everyone who answers)', ('+%d' % (pts[1] * 2)) in steal, steal)
        await pg.screenshot(path=SH + '04b_turbo_steal.png')
        await award('Team 1')
        check(errors, 'turbo doubles, recorded, used up', await scores() == [pts[1] * 2, 0] and await pg.evaluate('(id) => [__cq.game.played[id].tb, __cq.game.turbo]', q1) == [[t1], []])
        # corrections keep the turbo of the question; the other team (stealing) gets double as well
        await open_q(q1); await award('Team 2')
        check(errors, 'correction to the other team (stealing): double for them too, turbo stays recorded', await scores() == [0, pts[1] * 2] and await pg.evaluate('(id) => __cq.game.played[id].tb', q1) == [t1])
        await open_q(q1); await award('Team 1')
        check(errors, 'correction back: turbo team gets double again', await scores() == [pts[1] * 2, 0])
        # undo
        await pg.evaluate('(t) => { __cq.game.turn = t; __cq.game.turbo = [t]; __cq.render(); }', t1)
        q2 = [x for x in plain if x in [ids[c][0] for c in range(cols)]][0]
        await open_q(q2); await award('Team 1', 700)
        s_after = pts[1] * 2 + pts[0] * 2
        check(errors, 'turbo on the cheapest row', await scores() == [s_after, 0])
        await pg.click('#snackUndo'); await wait(1300)
        check(errors, 'undo takes the points back and returns the turbo', await scores() == [pts[1] * 2, 0] and await pg.evaluate('__cq.game.turbo') == [t1] and not await played(q2))
        await award('Team 1')
        check(errors, 'after undo the turbo works again', await scores() == [s_after, 0])
        # turbo on a joker: kept
        await pg.evaluate('(t) => { __cq.game.turn = t; __cq.game.turbo = [t]; __cq.render(); }', t1)
        jk = jokers[0]
        jrow = [r for r in range(5) for c in range(cols) if ids[c][r] == jk][0]
        await open_q(jk, False)
        check(errors, 'joker with turbo: notice says the turbo is kept', 'später' in (await pg.inner_text('#puNotice')).lower() and await pg.locator('#jokerNotice:not(.hidden)').count() == 1, await pg.inner_text('#puNotice'))
        await pg.screenshot(path=SH + '05_turbo_joker.png')
        await pg.click('#revealBtn'); await wait(700); await award('Team 1', 3200)
        s_after += pts[jrow] * 2
        check(errors, 'joker counts ×2 only, turbo stays switched on', await scores() == [s_after, 0] and await pg.evaluate('__cq.game.turbo') == [t1], await scores())
        await pg.evaluate('__cq.game.turbo = []; __cq.render()')

        # ------------------------------------------------------------ extra turn
        await pg.evaluate('(t) => { __cq.game.turn = t; __cq.game.pu[t] = "extra"; __cq.render(); }', t2); await wait(300)
        await pg.locator('.team[data-team="%s"] .pu-badge' % t2).click(); await wait(400)
        await pg.locator('#modalBox .btn.primary').click(); await wait(600)
        check(errors, 'extra turn switched on, with its animation', await pg.evaluate('__cq.game.extra') == t2 and await reveal('extra'))
        open_plain = lambda: pg.evaluate('(ids) => ids.filter(id => !__cq.game.played[id] && !__cq.game.jokers.includes(id))', plain)
        q3 = (await open_plain())[0]
        await open_q(q3); await award('Team 2', 1500)
        check(errors, 'extra turn: the same team stays on turn once, recorded', await pg.evaluate('__cq.game.turn') == t2 and await pg.evaluate('(id) => __cq.game.played[id].xt', q3) is True and await pg.evaluate('__cq.game.extra') is None)
        await wait(1500); await pg.screenshot(path=SH + '06_extra_turn.png'); await wait(1500)
        q4 = (await open_plain())[0]
        await open_q(q4); await award('Keine Punkte')
        check(errors, 'after that the turn moves on as usual', await pg.evaluate('__cq.game.turn') == t1)

        # ------------------------------------------------------------ second chance (team 1 on turn)
        types = await pg.evaluate('(ids) => Object.fromEntries(ids.map(id => { const it = __cq.quiz.categories.flatMap(c => c.items).find(i => i.id === id); return [id, it.type + ":" + (it.opts || []).length]; }))', plain)
        await pg.evaluate('(t) => { __cq.game.pu[t] = "second"; __cq.render(); }', t1)
        tf = [x for x in await open_plain() if types[x].startswith('tf')]
        if tf:
            await open_q(tf[0], False)
            check(errors, 'true/false question: no second-chance button', await pg.locator('#puAction .qpu-act').count() == 0)
            await pg.click('#closeQuestion'); await wait(700)
        else: print('note: no true/false question in the sample quiz')
        q5 = [x for x in await open_plain() if types[x].startswith('open') or (types[x].startswith('mc') and int(types[x].split(':')[1]) >= 3)][0]
        await open_q(q5, False)
        check(errors, 'second chance offered on the question card', await pg.locator('#puAction .qpu-act').count() == 1)
        await pg.screenshot(path=SH + '07_second_button.png')
        await pg.locator('#puAction .qpu-act').click(); await wait(400); await pg.locator('#modalBox .btn.primary').click(); await wait(700)
        await pg.screenshot(path=SH + '07b_second_reveal.png')
        check(errors, 'second chance animation over the card', await reveal('second'))
        check(errors, 'second chance used: button gone, power-up gone', await pg.locator('#puAction .qpu-act').count() == 0 and await pg.evaluate('__cq.game.pu') == {})
        check(errors, 'second chance kept in the saved game until the answer', await pg.evaluate('__cq.game.second') == {'id': q5, 'team': t1})
        await pg.click('#revealBtn'); await wait(700); await award('Team 1')
        check(errors, 'second chance recorded with the answer', await pg.evaluate('(id) => __cq.game.played[id].sc', q5) == t1 and await pg.evaluate('__cq.game.second') is None)

        # ------------------------------------------------------------ swap: same row first; the first question stays open and is marked
        await pg.evaluate('(t) => { __cq.game.turn = t; __cq.game.pu[t] = "swap"; __cq.render(); }', t2)
        row2 = [x for x in await open_plain() if x in [ids[c][2] for c in range(cols)]]
        check(errors, 'swap never draws a joker', not any(x in jokers for x in await pg.evaluate('(id) => __cq.swapCandidates(id)', row2[0])))
        await open_q(row2[0], False)
        await pg.locator('#puAction .qpu-act').click(); await wait(400)
        await pg.screenshot(path=SH + '08_swap_modal.png')
        await pg.locator('#modalBox .btn.primary').click(); await wait(900)
        sw = await pg.evaluate('__cq.game.swap')
        check(errors, 'swap animation names the value', await reveal('swap', str(pts[2])))
        await wait(900)
        new_row = [r for r in range(5) for c in range(cols) if ids[c][r] == sw['to']][0]
        check(errors, 'swap: another question of the same row, same value', sw['from'] == row2[0] and sw['to'] != row2[0] and new_row == 2 and sw['base'] == pts[2], sw)
        check(errors, 'the new question is open on the card', await pg.evaluate('() => document.getElementById("quizOverlay").classList.contains("active")') and await pg.evaluate('(id) => __cq.game.swap.to === id', sw['to']))
        check(errors, 'swapped question stays open and is marked as seen', await pg.evaluate('(id) => [!__cq.game.played[id], __cq.game.seen.includes(id)]', row2[0]) == [True, True] and await pg.locator('.tile.seen[data-id="%s"] .tile-seen' % row2[0]).count() == 1)
        await pg.screenshot(path=SH + '09_swapped_card.png')
        await pg.click('#revealBtn'); await wait(700); await award('Team 2')
        e = await pg.evaluate('(id) => __cq.game.played[id]', sw['to'])
        check(errors, 'swapped-in question recorded with value and origin', e.get('base') == pts[2] and e.get('sw') == row2[0] and await pg.evaluate('__cq.game.swap') is None, e)
        await pg.screenshot(path=SH + '10_board_seen.png')

        # ------------------------------------------------------------ a joker question can be swapped too (both modes): no double, the joker stays
        jq = [x for x in jokers if not await played(x)][0]
        jrow = [r for r in range(5) for c in range(cols) if ids[c][r] == jq][0]
        await pg.evaluate('(t) => { __cq.settings.allAnswer = true; __cq.game.turn = t; __cq.game.pu[t] = "swap"; __cq.render(); }', t1)
        await open_q(jq, False)
        check(errors, '"all answer", joker question: swap button shown', await pg.locator('#puAction .qpu-act').count() == 1)
        await pg.locator('#puAction .qpu-act').click(); await wait(400)
        mtext = await pg.inner_text('#modalBox')
        check(errors, 'the window says the joker stays and what the new question counts', 'Joker bleibt' in mtext and str(pts[jrow]) in mtext, mtext)
        await pg.screenshot(path=SH + '10b_swap_joker_modal.png')
        await pg.locator('#modalBox .btn.primary').click(); await wait(900)
        check(errors, 'joker swap: reveal with the single value', await reveal('swap', str(pts[jrow])))
        await wait(900)
        sw = await pg.evaluate('__cq.game.swap')
        check(errors, 'joker swap: single value, a plain question, the joker stays on the open one', sw['from'] == jq and sw['base'] == pts[jrow] and sw['to'] not in jokers
              and await pg.evaluate('(id) => [__cq.game.jokers.includes(id), !__cq.game.played[id], __cq.game.seen.includes(id)]', jq) == [True, True, True], sw)
        await pg.click('#closeQuestion'); await wait(700)
        await pg.evaluate('(id) => { const g = __cq.game; g.swap = null; g.seen = g.seen.filter(x => x !== id); __cq.settings.allAnswer = false; __cq.render(); }', jq)

        # ------------------------------------------------------------ "cannot be caught" counts a turbo of the team behind
        dec = await pg.evaluate('''() => { const g = __cq.game, open = __cq.quiz.categories.flatMap(c => c.items.map(i => i.id)).filter(id => !g.played[id]);
          g.teams[0].adjust = 0; g.teams[1].adjust = 0; const s = g.teams.map(t => __cq.teamScore(t)); let rest = 0, max = 0; open.forEach(id => { const v = __cq.valueFor(id, 'x'); rest += v; max = Math.max(max, v); });
          g.teams[0].adjust = s[1] + rest + Math.round(max / 2) - s[0]; g.pu = {}; g.turbo = [];
          const plain = __cq.decidedWinner() === g.teams[0]; g.pu[g.teams[1].id] = 'turbo'; const withTurbo = __cq.decidedWinner(); g.pu = {}; g.teams[0].adjust = 0; return [plain, withTurbo === null]; }''')
        check(errors, 'a turbo of the team behind keeps the game open a little longer', dec == [True, True], dec)
        dec = await pg.evaluate('''() => { const g = __cq.game, open = __cq.quiz.categories.flatMap(c => c.items.map(i => i.id)).filter(id => !g.played[id]);
          g.teams[0].adjust = 0; g.teams[1].adjust = 0; const s = g.teams.map(t => __cq.teamScore(t)); let rest = 0, max = 0; open.forEach(id => { const v = __cq.valueFor(id, 'x'); rest += v; max = Math.max(max, v); });
          g.teams[0].adjust = s[1] + rest + Math.round(max / 2) - s[0]; g.pu = { [g.teams[0].id]: 'turbo' }; g.turbo = [];
          const one = __cq.decidedWinner() === null; __cq.settings.allAnswer = true; const all = __cq.decidedWinner() === g.teams[0]; __cq.settings.allAnswer = false;
          g.pu = {}; g.teams[0].adjust = 0; return [one, all]; }''')
        check(errors, "the leader's own turbo keeps it open too (stealing doubles), but not when all teams answer", dec == [True, True], dec)
        # a turbo never doubles a joker, so only the dearest plain question counts for it
        dec = await pg.evaluate('''() => { const g = __cq.game, open = __cq.quiz.categories.flatMap(c => c.items.map(i => i.id)).filter(id => !g.played[id]);
          const jk = g.jokers.slice(), pts = __cq.quiz.points, top = open.filter(id => __cq.valueFor(id, 'x') === pts[pts.length - 1]);
          g.jokers = jk.filter(id => g.played[id]).concat(top);   // every open question of the top row is a joker
          g.teams[0].adjust = 0; g.teams[1].adjust = 0; const s = g.teams.map(t => __cq.teamScore(t)); let rest = 0, plain = 0;
          open.forEach(id => { const v = __cq.valueFor(id, 'x'); rest += v; if (!g.jokers.includes(id)) plain = Math.max(plain, v); });
          g.teams[0].adjust = s[1] + rest + plain + 1 - s[0]; g.pu = { [g.teams[1].id]: 'turbo' }; g.turbo = [];
          const r = [top.length > 0, __cq.decidedWinner() === g.teams[0]]; g.pu = {}; g.teams[0].adjust = 0; g.jokers = jk; return r; }''')
        check(errors, '"cannot be caught": the turbo bonus leaves jokers out', dec == [True, True], dec)
        # all teams answer: a turbo doubles only for the team that used it
        r = await pg.evaluate('''(t) => { const g = __cq.game, items = __cq.quiz.categories[0].items, ri = items.findIndex(x => !g.played[x.id] && !g.jokers.includes(x.id) && !g.seen.includes(x.id)),
          id = items[ri].id, base = __cq.quiz.points[ri], turn = g.turn; g.turn = t; g.turbo = [t];
          __cq.settings.allAnswer = true; const all = g.teams.map(tm => __cq.valueFor(id, tm.id) / base);
          __cq.settings.allAnswer = false; const one = g.teams.map(tm => __cq.valueFor(id, tm.id) / base); g.turbo = []; g.turn = turn; return [all, one]; }''', t1)
        check(errors, '"all answer": turbo doubles only for its team; one team on turn: for every team', r == [[2, 1], [2, 2]], r)

        # ------------------------------------------------------------ menu: one switch, the four explained; off hides the badges
        await pg.evaluate('(t) => { __cq.game.pu[t] = "extra"; __cq.render(); }', t2)
        await pg.click('#menuBtn'); await wait(400)
        row = pg.locator('.mitem', has_text='Spielmodus & Joker')
        check(errors, 'menu row tells that power-ups are on', 'Power-Ups an' in await row.inner_text(), await row.inner_text())
        await row.click(); await wait(450)
        await pg.screenshot(path=SH + '11_menu.png')
        check(errors, 'one switch for power-ups, the four listed with explanations', await pg.locator('#drawerBody .mitem.pu', has_text='Aufhol-Power-Ups').count() == 1 and await pg.locator('#drawerBody .pu-kind').count() == 4)
        await pg.locator('#drawerBody .mitem.pu', has_text='Aufhol-Power-Ups').click(); await wait(400)
        check(errors, 'switched off: no badges, nothing given', await pg.evaluate('__cq.settings.powerUps') is False and await pg.locator('.pu-badge').count() == 0 and await pg.evaluate('__cq.puCheck()') is None)
        await pg.locator('#drawerBody .mitem.pu', has_text='Aufhol-Power-Ups').click(); await wait(400)
        check(errors, 'switched on again: the held power-up is back', await pg.locator('.pu-badge').count() == 1)
        # mode switch (Tim, Dec 2026): "all answer" lists only swap and turbo; held second chance / extra turn become swap / turbo
        modes = pg.locator('#drawerBody .mitem.mode')
        await pg.evaluate('([a, b]) => { const g = __cq.game; g.pu[a] = "second"; g.extra = null; __cq.render(); }', [t1, t2])
        await modes.nth(1).click(); await wait(400)
        await pg.screenshot(path=SH + '11b_menu_all.png')
        st = await pg.evaluate('([a, b]) => [__cq.game.pu[a], __cq.game.pu[b], document.getElementById("toast").textContent]', [t1, t2])
        check(errors, 'to "all answer": held second chance becomes swap, extra turn becomes turbo, a message says so', st[0] == 'swap' and st[1] == 'turbo' and 'Zweite Chance → Frage tauschen' in st[2] and 'Extrazug → Turbo' in st[2], st)
        names = await pg.locator('#drawerBody .pu-kind .pu-name').all_inner_texts()
        check(errors, '"all answer": the list shows only swap and turbo, turbo with its own-team text', len(names) == 2 and 'Frage tauschen' in names[0] and 'Turbo' in names[1] and 'für dieses Team doppelt' in await pg.inner_text('#drawerBody .pu-kinds'), names)
        await modes.nth(0).click(); await wait(300)
        check(errors, 'back to "one team": all four listed, swap and turbo stay', await pg.locator('#drawerBody .pu-kind').count() == 4 and await pg.evaluate('([a, b]) => [__cq.game.pu[a], __cq.game.pu[b]]', [t1, t2]) == ['swap', 'turbo'] and 'auch beim Abstauben' in await pg.inner_text('#drawerBody .pu-kinds'))
        # an extra turn already switched on becomes a held turbo
        await pg.evaluate('([a, b]) => { const g = __cq.game; delete g.pu[a]; delete g.pu[b]; g.extra = b; __cq.render(); }', [t1, t2])
        await modes.nth(1).click(); await wait(300)
        check(errors, 'switched-on extra turn becomes a held turbo', await pg.evaluate('(b) => [__cq.game.extra, __cq.game.pu[b]]', t2) == [None, 'turbo'])
        await modes.nth(0).click(); await wait(300)
        # power-ups switched off: held ones are only hidden, so they are converted without a message
        await pg.evaluate('(b) => { const g = __cq.game; g.pu = {}; g.pu[b] = "second"; __cq.settings.powerUps = false; document.getElementById("toast").textContent = ""; __cq.render(); }', t2)
        await modes.nth(1).click(); await wait(300)
        st = await pg.evaluate('(b) => [__cq.game.pu[b], document.getElementById("toast").textContent]', t2)
        check(errors, 'power-ups off: converted silently', st[0] == 'swap' and 'umgewandelt' not in st[1], st)
        await pg.evaluate('() => { __cq.settings.powerUps = true; }')
        await modes.nth(0).click(); await wait(300)
        await pg.evaluate('(b) => { const g = __cq.game; g.pu = {}; g.pu[b] = "extra"; __cq.render(); }', t2); await wait(200)
        for _ in range(2): await pg.locator('#drawerBody .mitem.pu', has_text='Aufhol-Power-Ups').click(); await wait(300)   # off and on: saves the game again
        await pg.click('#drawerClose'); await wait(400)
        await pg.evaluate('__cq.flush()'); await wait(300)
        await pg.reload(); await pg.wait_for_function('document.body.classList.contains("ready")'); await wait(600)
        rl = await pg.evaluate('(t) => [__cq.game.pu[t], document.querySelectorAll(".pu-badge").length, document.querySelectorAll(".tile.seen").length, __cq.settings.allAnswer, JSON.stringify(__cq.game.pu)]', t2)
        check(errors, 'held power-up and the seen mark survive a reload', rl[:3] == ['extra', 1, 1], rl)
        await pg.evaluate('__cq.settings.timer=0')

        # ------------------------------------------------------------ only cheaper rows played out: a dearer question counts the chosen value
        keep = [ids[0][1], ids[1][4], ids[2][4]]
        await pg.evaluate('''([ids, keep]) => { const g = __cq.game; g.jokers = g.jokers.filter(id => !keep.includes(id)); ids.flat().forEach(id => { if (keep.includes(id)) delete g.played[id]; else if (!g.played[id]) g.played[id] = { alloc: {} }; });
          g.turn = g.teams[0].id; g.pu = { [g.teams[0].id]: 'swap' }; g.decidedShown = true; __cq.render(); }''', [ids, keep]); await wait(300)
        cand = await pg.evaluate('(id) => __cq.swapCandidates(id)', ids[0][1])
        check(errors, 'no question of the same or a cheaper row left: candidates come from the dearer row', sorted(cand) == sorted(keep[1:]), cand)
        await open_q(ids[0][1], False)
        await pg.locator('#puAction .qpu-act').click(); await wait(400); await pg.locator('#modalBox .btn.primary').click(); await wait(800)
        await reveal('swap'); await wait(900)
        sw = await pg.evaluate('__cq.game.swap')
        check(errors, 'card of the dearer question shows the chosen value', sw['to'] in keep[1:] and str(pts[1]) in await pg.inner_text('#questionValue'), await pg.inner_text('#questionValue'))
        s0 = await scores()
        await pg.click('#revealBtn'); await wait(700); await award('Team 1')
        s1 = await scores()
        check(errors, 'it counts the chosen value', s1[0] - s0[0] == pts[1], [s0, s1])

        # ------------------------------------------------------------ a real catch-up: given after the 4th answer (both teams twice on turn)
        await pg.evaluate('''() => { const g = __cq.game; g.played = {}; g.pu = {}; g.puDone = 0; g.puLast = 0; g.turbo = []; g.extra = null; g.seen = []; g.decidedShown = false;
          g.teams[0].adjust = 0; g.teams[1].adjust = 900; g.turn = g.teams[0].id; __cq.render(); }'''); await wait(300)
        free = [x for x in plain if x not in await pg.evaluate('__cq.game.jokers')]
        for i in range(4):
            await open_q(free[i]); await award('Keine Punkte', 600 if i < 3 else 0)
            if i == 2: check(errors, 'after 3 answers (round 2 not over): none yet', await pg.evaluate('__cq.game.pu') == {})
        hidden = await pg.locator('.team[data-team="%s"] .pu-badge' % t1).count() == 0
        got = await pg.evaluate('(t) => __cq.game.pu[t]', t1)
        check(errors, 'after the 4th answer: team 1 (3 questions behind) gets a strong one', got in ('turbo', 'extra'), got)
        check(errors, 'badge waits for the announcement', hidden)
        # untouched: the moment builds up, the text stays long enough to read, then the coin flies to the team card
        await pg.wait_for_function("document.getElementById('puReveal').classList.contains('visible')", timeout=6000)
        await wait(3300)
        sub = await pg.evaluate("() => { const e = document.getElementById('puRevealSub'); return [document.getElementById('puReveal').classList.contains('visible'), getComputedStyle(e).opacity, e.textContent]; }")
        check(errors, 'after 3 s the effect is still there to read', sub[0] and sub[1] == '1' and len(sub[2]) > 10, sub)
        await pg.screenshot(path=SH + '12_given.png')
        check(errors, 'announced with the big animation', any(x.startswith('pk-' + got + '|') and 'holt auf' in x.lower() for x in await pg.evaluate('window.__rv.splice(0)')))
        await pg.wait_for_selector('.pur-flyer', state='attached', timeout=6000); await wait(350)
        await pg.screenshot(path=SH + '13_flight.png')
        fl = await pg.evaluate('''(t) => { const f = document.querySelector('.pur-flyer'), b = document.querySelector('.team[data-team="' + t + '"] .pu-badge'); return [!!f, !!b && b.classList.contains('incoming')]; }''', t1)
        check(errors, 'the coin flies to the team card, the badge waits for it', fl == [True, True], fl)
        await pg.wait_for_function("!document.getElementById('puReveal').classList.contains('visible')", timeout=5000); await wait(800)
        await pg.screenshot(path=SH + '14_badge_landed.png')
        check(errors, 'then the badge lands on the team card', await pg.locator('.team[data-team="%s"] .pu-badge.pk-%s:not(.incoming)' % (t1, got)).count() == 1)
        check(errors, 'nothing of the flight is left over', await pg.locator('.pur-flyer, .pur-trail, .pur-land').count() == 0)

        # ------------------------------------------------------------ 4 teams, two far behind: two at one round end, announced one after the other
        await pg.evaluate('''() => { const g = __cq.game; g.teams.push({ id: 'tC', name: 'Team 3', adjust: 900 }, { id: 'tD', name: 'Team 4', adjust: 900 });
          g.played = {}; g.pu = {}; g.puDone = 0; g.puLast = 0; g.turbo = []; g.extra = null; g.seen = []; g.decidedShown = false;
          g.teams[0].adjust = 0; g.teams[1].adjust = 300; g.turn = g.teams[0].id; __cq.render(); window.__rv = []; }'''); await wait(300)
        for i in range(4):
            await open_q(free[i]); await award('Keine Punkte', 600 if i < 3 else 0)
        got2 = await pg.evaluate('(ts) => ts.map(t => __cq.game.pu[t] || null)', [t1, t2])
        check(errors, '4 teams: the last two (900 and 600 behind) both get one after the first round', all(got2), got2)
        check(errors, 'both badges wait for their announcement', await pg.locator('.pu-badge').count() == 0)
        await pg.wait_for_function("document.getElementById('puReveal').classList.contains('visible')", timeout=6000); await wait(600)
        await pg.click('#puReveal')   # tap: straight to the flight, then the next one starts
        await pg.wait_for_function("window.__rv.some(x => x.includes('Team 2'))", timeout=8000); await wait(400)
        await pg.screenshot(path=SH + '15_second_gift.png')
        order = []
        for x in await pg.evaluate('window.__rv.splice(0)'):
            who = 'Team 1' if 'Team 1' in x else 'Team 2' if 'Team 2' in x else x
            if not order or order[-1] != who: order.append(who)
        check(errors, 'announced one after the other: Team 1, then Team 2', order == ['Team 1', 'Team 2'], order)
        check(errors, 'while Team 2 is announced, Team 1 has its badge and Team 2 not yet', [await pg.locator('.team[data-team="%s"] .pu-badge:not(.incoming)' % t).count() for t in (t1, t2)] == [1, 0])
        await pg.click('#puReveal'); await pg.wait_for_function("!document.getElementById('puReveal').classList.contains('visible')", timeout=5000); await wait(800)
        check(errors, 'then both badges are on their team cards', [await pg.locator('.team[data-team="%s"] .pu-badge.pk-%s:not(.incoming)' % (t, k)).count() for t, k in zip((t1, t2), got2)] == [1, 1])
        await pg.screenshot(path=SH + '16_two_badges.png')
        await ctx.close()

        # ------------------------------------------------------------ "reduce motion" (often on at school PCs): the game's show still plays
        ctx = await b.new_context(viewport={'width': 1366, 'height': 1024}, locale='de-DE', reduced_motion='reduce')
        pg = await ctx.new_page(); wait = pg.wait_for_timeout
        pg.on('pageerror', lambda e: errors.append(('pageerror', str(e))))
        await pg.goto(URL); await pg.wait_for_function('document.body.classList.contains("ready")'); await wait(500)
        check(errors, 'reduced motion is on in this browser', await pg.evaluate('matchMedia("(prefers-reduced-motion: reduce)").matches'))
        await pg.evaluate('''() => { const g = __cq.game; g.pu = { [g.teams[0].id]: 'turbo' }; __cq.render();
          __cq.showPuReveal('turbo', 'Team 1', 'Text zum Lesen', { read: 2000, fly: () => document.querySelector('.team .pu-badge .pu-emb') }); }''')
        await wait(300)
        anim = await pg.evaluate('''() => [document.querySelector('.pur-part').getAnimations().length > 0, document.querySelectorAll('#puRevealFx .fx-streak').length > 0,
          !document.querySelector('.pur-coin')]''')
        check(errors, 'reduced motion: the rocket still races in, with streaks, no coin', anim == [True, True, True], anim)
        await pg.wait_for_selector('.pur-flyer', state='attached', timeout=6000)
        check(errors, 'reduced motion: the rocket still flies to the team', await pg.locator('.pur-flyer svg').count() == 1)
        await pg.wait_for_function("!document.getElementById('puReveal').classList.contains('visible')", timeout=5000)
        await pg.evaluate("() => document.getElementById('jokerReveal').classList.add('visible')"); await wait(100)
        check(errors, 'reduced motion: the joker card still flips in', await pg.evaluate("getComputedStyle(document.querySelector('.joker-card')).animationName") != 'none')
        ui = await pg.evaluate('''() => { const m = document.createElement('div'); m.className = 'modal-box'; document.body.append(m);
          const r = [getComputedStyle(m).animationName, getComputedStyle(document.querySelector('.drawer')).transitionDuration, getComputedStyle(document.querySelector('.scrim')).transitionDuration]; m.remove(); return r; }''')
        check(errors, 'reduced motion: dialogs still pop in, menu and backdrop still slide and fade', ui[0] == 'pop-in' and '0.45s' in ui[1] and ui[2] != '0s', ui)
        print('errors', errors)
        await b.close()
asyncio.run(main())
