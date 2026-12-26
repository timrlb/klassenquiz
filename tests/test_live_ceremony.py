"""Live streaks, overtaking and the award ceremony for every team (C1, C3, Etappe 8), on screen: a flame with the count on the
team card from 3 right answers in a row (own turn), gone when the streak breaks; overtaking shows the banner "zieht an … vorbei"
and the new place on the card (never beside a new leader); after the game a points race (a tap skips it), then the podium and
exactly one award per team."""
import asyncio
from playwright.async_api import async_playwright
from _common import URL, SHOTS, CHROME, check, start_game, open_tile, idle, reveal, at_speed
SH = SHOTS + 'live_'
errors = []

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 1366, 'height': 1024}, locale='de-DE')
        await ctx.add_init_script("""document.addEventListener('DOMContentLoaded', () => { window.__ban = []; const el = document.getElementById('leadBanner');
          new MutationObserver(() => { if (el.classList.contains('show')) window.__ban.push(el.textContent); }).observe(el, { attributes: true, attributeFilter: ['class'], childList: true }); });""")
        pg = await ctx.new_page()
        pg.on('pageerror', lambda e: errors.append(('pageerror', str(e))))
        pg.on('console', lambda m: errors.append((m.type, m.text)) if m.type == 'error' and '404' not in m.text else None)
        await pg.goto(URL); await pg.wait_for_function('document.body.classList.contains("ready")')
        await pg.click('.tc-btn[data-n="3"]'); await pg.wait_for_timeout(300)
        await start_game(pg)
        await pg.evaluate('__cq.settings.timer = 0; __cq.settings.powerUps = false; __cq.settings.finale = false; __cq.game.jokers = []; __cq.game.turn = __cq.game.teams[0].id; __cq.render()')
        ids = await pg.evaluate('__cq.quiz.categories.map(c => c.items.map(i => i.id))')
        tile = lambda iid: pg.locator('.tile[data-id="%s"]' % iid)
        flame = lambda i: pg.locator('#scorebar .team').nth(i).locator('.team-streak')
        async def answer(iid, team):
            """Opens the question, shows the answer, gives the points to the team (index) or to nobody (None)."""
            await open_tile(pg, tile(iid)); await reveal(pg); await pg.wait_for_timeout(700)
            if team is None: await pg.keyboard.press('0')
            else: await pg.keyboard.press(str(team + 1))
            await idle(pg)
        # T1 right three times in its own turn (200 each), the others wrong
        for r in range(3):
            await answer(ids[r][1], 0)
            await answer(ids[r][0], None)
            await answer(ids[r][2], None)
            if r == 1: check(errors, 'two in a row: no flame yet', await flame(0).is_hidden())
        check(errors, 'three in a row: flame with 3 on team 1', await flame(0).is_visible() and (await flame(0).inner_text()).strip() == '3', await flame(0).inner_text())
        check(errors, 'no flame on the other teams', await flame(1).is_hidden() and await flame(2).is_hidden())
        await pg.screenshot(path=SH + '01_flame.png')
        # overtaking: team 2 gets 200, then team 3 gets 300 and passes team 2 (team 1 stays in front with 600)
        await answer(ids[3][0], None)                       # T1 wrong: the streak breaks
        await pg.wait_for_timeout(1000)
        check(errors, 'streak broken: the flame dies down', await flame(0).is_hidden())
        await answer(ids[3][1], 1)                           # T2 +200
        await pg.evaluate('window.__ban.splice(0)')
        await open_tile(pg, tile(ids[3][2])); await reveal(pg); await pg.wait_for_timeout(700); await at_speed(pg, 1); await pg.keyboard.press('3')
        await pg.wait_for_function("document.querySelector('#scorebar .team:nth-child(3) .team-place.show')", timeout=8000)
        place = await pg.inner_text('#scorebar .team:nth-child(3) .team-place')
        look = await pg.evaluate('''() => { const c = document.querySelector('#scorebar .team:nth-child(3)'), p = c.querySelector('.team-place');
          return [c.classList.contains('placing'), p.querySelectorAll('.tp-arrows').length, getComputedStyle(p).backgroundColor]; }''')
        check(errors, 'place as a line on the name line: name gives way, arrows on both sides, no filled bar (17.12.2026)', look == [True, 2, 'rgba(0, 0, 0, 0)'], look)
        await pg.screenshot(path=SH + '02_overtake.png'); await at_speed(pg)
        await idle(pg)
        ban = await pg.evaluate('window.__ban')
        check(errors, 'banner: team 3 passes team 2', any('Team 3 zieht an Team 2 vorbei' in x for x in ban), ban)
        check(errors, 'the card shows the new place', 'PLATZ 2' in place.upper(), place)
        # a new leader beats overtaking: T3 (300) gets 500, passes T2 and T1 (700): only the lead banner
        await answer(ids[4][0], 0)                           # T1 +100 = 700
        await answer(ids[4][1], None)                        # T2 nothing
        await pg.evaluate('window.__ban.splice(0)')
        await answer(ids[4][4], 2)                           # T3 +500 = 800
        ban = await pg.evaluate('window.__ban')
        check(errors, 'new leader: only that banner, no overtaking', any('Führung' in x for x in ban) and not any('vorbei' in x for x in ban), ban)
        # ------------------------------------------------------------ ceremony
        await pg.evaluate('''() => { const g = __cq.game; __cq.quiz.categories.forEach((c, ci) => c.items.forEach((it, r) => { if (!g.played[it.id])
          g.played[it.id] = { alloc: (ci + r) % 3 ? { [g.teams[(ci + r) % 3].id]: __cq.quiz.points[r] } : {}, at: Date.now() + ci * 10 + r, turn: g.teams[(ci + r) % 3].id }; }));
          const e = Object.values(g.played).find(x => x.turn); e.tb = [e.turn];
          g.finishedShown = true; __cq.render(); }''')
        await at_speed(pg, 1); await pg.click('#resultsBtn')
        await pg.wait_for_function("document.querySelectorAll('#race .rl-label').length === 3 && document.querySelectorAll('#race .rl-line').length === 3", timeout=5000)
        check(errors, 'points race first: one line and name tag per team, podium hidden', await pg.locator('#podium').is_hidden() and (await pg.inner_text('#resultsKicker')).upper() == 'PUNKTE-RENNEN')
        await pg.wait_for_timeout(1500); await pg.screenshot(path=SH + '03_race.png')
        during = await pg.evaluate('''() => { const s = document.getElementById('snack'), a = document.querySelector('#resultsPanel .results-actions');
          return [getComputedStyle(a).visibility, s.classList.contains('show'), s.classList.contains('held'), getComputedStyle(s).visibility]; }''')
        check(errors, 'during the race: no buttons, the undo bar waits unseen (Tim, 17.12.2026)', during[0] == 'hidden' and (not during[1] or (during[2] and during[3] == 'hidden')), during)
        check(errors, 'race still running: not idle', not await pg.evaluate('__cq.idle()'))
        tops = await pg.evaluate("[...document.querySelectorAll('#race .rl-label')].map(l => parseFloat(l.style.top))")
        check(errors, 'name tags inside the chart, none on top of another', all(-3 < t < 103 for t in tops) and len(tops) == 3
              and min(abs(a - b) for i, a in enumerate(tops) for b in tops[i + 1:]) > 4, tops)
        await pg.wait_for_function("document.querySelector('#race .rl-pu.pk-turbo')", timeout=15000)
        check(errors, 'a used turbo shows as its emblem on the line', True)
        await pg.click('#race')                               # a tap skips to the end
        await pg.wait_for_timeout(300)
        tags = await pg.evaluate("[...document.querySelectorAll('#race .rl-label b')].map(b => +b.textContent)")
        check(errors, 'after the skip the name tags show the final scores', tags == await pg.evaluate('__cq.game.teams.map(t => __cq.teamScore(t))'), tags)
        await pg.wait_for_function("!document.getElementById('resultsPanel').classList.contains('racing')", timeout=5000)
        after = await pg.evaluate('''() => { const s = document.getElementById('snack'); return [getComputedStyle(document.querySelector('#resultsPanel .results-actions')).visibility, s.classList.contains('held'), getComputedStyle(s).visibility]; }''')
        check(errors, 'after the race: buttons there, the undo bar back if it was waiting', after[0] == 'visible' and not after[1] and (not during[1] or after[2] == 'visible'), during, after)
        await at_speed(pg); await idle(pg, 20000)
        final = await pg.evaluate('__cq.game.teams.map(t => __cq.teamScore(t))')
        stats = [await x.inner_text() for x in await pg.locator('#resultsStats .stat').all()]
        names = ['Team 1', 'Team 2', 'Team 3']
        check(errors, 'one award per team', len(stats) == 3 and all(sum(1 for s in stats if n in s) >= 1 for n in names), stats)
        check(errors, 'podium visible after the race', await pg.locator('#podium .pod.in').count() == 3 and await pg.locator('#race .rl-label').count() == 0)
        check(errors, 'awards in the order of the places', names[final.index(max(final))] in stats[0], final, stats)
        await pg.screenshot(path=SH + '04_ceremony.png')
        # standings during the game: no race, no awards
        await pg.click('#resultsBack'); await idle(pg)
        await pg.evaluate('''() => { const g = __cq.game, id = Object.keys(g.played)[0]; delete g.played[id]; g.finishedShown = false; __cq.render(); }''')
        await pg.click('#resultsBtn'); await pg.wait_for_timeout(600)
        check(errors, 'standings mid-game: no race, no awards', await pg.locator('#race .rl-label').count() == 0 and await pg.locator('#resultsStats .stat').count() == 0)
        print('errors', errors)
        await b.close()

asyncio.run(main())
if errors: raise SystemExit(1)
