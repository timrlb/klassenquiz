"""Etappe 5: start centre (B1 number of teams, change quiz; B7 quiz check), team names right on the card (B13), countdown
that can be paused and extended with a big number in the last 5 s (B9), keyboard (B10: Space, 1-6, 0, Z, Enter), small
things (B16: whose turn on the card, undo bar in the header, no full-screen button in the Home Screen app)."""
import asyncio
from playwright.async_api import async_playwright
from _common import URL, SHOTS, CHROME, check, start_game, idle
SH = SHOTS + 'lesson_'
errors = []

async def wait(pg, ms): await pg.wait_for_timeout(ms)
async def scores(pg): return await pg.evaluate('__cq.game.teams.map(t=>__cq.teamScore(t))')
TEAMS = '__cq.game.teams.map(t => [t.id, t.name])'
FREE = '''() => { const cats = __cq.quiz.categories, n = cats.length; for (let r = 0; r < __cq.quiz.points.length; r++) for (let c = 0; c < n; c++) {
  const id = cats[c].items[r].id; if (!__cq.game.jokers.includes(id) && !__cq.game.played[id]) return { i: r * n + c, id }; } return null; }'''

async def open_free(pg):
    f = await pg.evaluate(FREE)
    await pg.locator('.tile').nth(f['i']).click()
    await pg.wait_for_selector('#quizOverlay.active'); await idle(pg)
    return f

async def page(b, **kw):
    ctx = await b.new_context(viewport=kw.pop('viewport', {'width': 1366, 'height': 1024}), locale='de-DE', **kw)
    pg = await ctx.new_page()
    pg.on('pageerror', lambda e: errors.append(('pageerror', str(e))))
    pg.on('console', lambda m: errors.append((m.type, m.text)) if m.type == 'error' and '404' not in m.text else None)
    return ctx, pg

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        ctx, pg = await page(b)
        await pg.goto(URL); await pg.wait_for_function('document.body.classList.contains("ready")'); await idle(pg)

        # ---------------------------------------------------------------- B1: number of teams on the start card
        check(errors, 'start card offers 2-6 teams, 2 chosen', await pg.locator('.tc-btn').all_inner_texts() == ['2', '3', '4', '5', '6']
              and await pg.locator('.tc-btn.on').inner_text() == '2')
        check(errors, 'full-screen button shown in the browser', await pg.locator('#fullBtn:not(.hidden)').count() == 1)
        two = await pg.evaluate(TEAMS)
        await pg.click('.tc-btn[data-n="4"]'); await wait(pg, 300)
        four = await pg.evaluate(TEAMS)
        check(errors, '4 teams: the two kept, Team 3 and Team 4 added', four[:2] == two and [x[1] for x in four[2:]] == ['Team 3', 'Team 4'], four)
        check(errors, '4 team cards and the button marked', await pg.locator('#scorebar .team').count() == 4 and await pg.locator('.tc-btn.on').inner_text() == '4')
        await pg.evaluate("__cq.flush()"); await wait(pg, 200)
        await pg.click('.tc-btn[data-n="2"]'); await wait(pg, 300)
        check(errors, 'back to 2 teams', await pg.evaluate(TEAMS) == two)
        await pg.click('.tc-btn[data-n="4"]'); await wait(pg, 300)
        check(errors, '2 -> 4 again brings the same teams back', await pg.evaluate(TEAMS) == four)

        # ---------------------------------------------------------------- B13: names right on the card
        await pg.locator('#scorebar .team').nth(2).locator('.team-name').click(); await wait(pg, 150)
        check(errors, 'tap on the name: a text field on the card, no window', await pg.locator('#scorebar .team-name-inp').count() == 1 and await pg.locator('#modal.open').count() == 0)
        await pg.keyboard.type('Eulen'); await pg.keyboard.press('Tab'); await wait(pg, 100)
        check(errors, 'Tab keeps the name and goes on to the next team', await pg.evaluate('__cq.game.teams[2].name') == 'Eulen'
              and await pg.locator('#scorebar .team').nth(3).locator('.team-name-inp').count() == 1)
        await pg.keyboard.type('Füchse'); await pg.keyboard.press('Escape'); await wait(pg, 100)
        check(errors, 'Escape keeps the old name', await pg.evaluate('__cq.game.teams[3].name') == 'Team 4' and await pg.locator('.team-name-inp').count() == 0)
        await pg.locator('#scorebar .team').nth(3).locator('.team-name').click(); await pg.keyboard.press('Control+A'); await pg.keyboard.type('Füchse'); await pg.keyboard.press('Enter'); await wait(pg, 100)
        check(errors, 'Enter keeps the name, shown on the card', await pg.evaluate('__cq.game.teams[3].name') == 'Füchse'
              and await pg.locator('#scorebar .team-name-text').nth(3).inner_text() == 'Füchse')
        await pg.locator('#scorebar .team').nth(1).locator('.team-score').click(); await wait(pg, 300)
        check(errors, 'tap elsewhere on the card: the team actions', await pg.locator('#modal.open .action-list').count() == 1)
        await pg.keyboard.press('Escape'); await wait(pg, 200)
        await pg.screenshot(path=SH + '01_start.png')

        # ---------------------------------------------------------------- B7: quiz check
        check(errors, 'complete quiz: no check line', await pg.locator('.startcheck').count() == 0)
        miss = await pg.evaluate('''() => { const q = __cq.quiz, it = q.categories.map(c => c.items).flat().find(x => x.type === 'open');
          it.a = ''; it.aimg = ''; q.categories[2].name = ' '; __cq.render(); return it.id; }''')
        await wait(pg, 200)
        txt = await pg.locator('.startcheck-text').inner_text() if await pg.locator('.startcheck').count() else ''
        check(errors, 'check line names the gaps', txt == '1 Frage ohne Lösung · 1 Kategorie ohne Namen', txt)
        await pg.click('.startcheck-go'); await wait(pg, 700)
        check(errors, '"Ansehen" opens the editor at that question', await pg.locator('#drawer.open').count() == 1
              and await pg.locator('#drawerBody .qsum[aria-expanded="true"]').count() == 1)
        await pg.evaluate('document.querySelector("#drawerClose").click()'); await wait(pg, 500)

        # ---------------------------------------------------------------- B1: change quiz
        await pg.click('.startlink >> nth=0'); await wait(pg, 400)
        rows = await pg.locator('#modal .qz-title').all_inner_texts()
        active = await pg.evaluate('__cq.quiz.topic')
        check(errors, 'quiz list: all quizzes, the open one first', len(rows) == await pg.evaluate('__cq.store.order.length') and rows[0] == active, rows)
        await pg.screenshot(path=SH + '02_switch.png')
        await pg.locator('#modal .qz-main').nth(1).click(); await wait(pg, 500)
        check(errors, 'tap on another quiz opens it', await pg.evaluate('__cq.quiz.topic') == rows[1] and await pg.locator('#modal.open').count() == 0)
        await pg.click('.startlink >> nth=0'); await wait(pg, 300)
        await pg.locator('#modal .qz-main', has_text=active).click(); await wait(pg, 500)
        check(errors, 'and back: teams and names kept with their quiz', await pg.evaluate('__cq.game.teams.map(t => t.name)') == ['Team 1', 'Team 2', 'Eulen', 'Füchse'])

        # ---------------------------------------------------------------- B16 + B9: on the question card
        await pg.evaluate('__cq.settings.timer = 15')
        await start_game(pg)
        f = await open_free(pg)
        turn = await pg.evaluate('__cq.game.teams.find(t => t.id === __cq.game.turn).name')
        check(errors, 'card says whose turn it is', await pg.text_content('#turnNotice') == turn + ' ist dran', await pg.text_content('#turnNotice'))
        check(errors, 'countdown control shown', await pg.locator('#qclock:not(.hidden)').count() == 1)
        await pg.click('#timerBtn'); await wait(pg, 100)
        n1 = await pg.inner_text('.qclock-num'); await wait(pg, 1500); n2 = await pg.inner_text('.qclock-num')
        check(errors, 'paused: the time stands still', n1 == n2 and await pg.locator('#qclock.c-paused').count() == 1, n1, n2)
        await pg.click('#timerPlus'); await wait(pg, 100)
        check(errors, '+15 s while paused: 15 more, still paused', int(await pg.inner_text('.qclock-num')) == int(n1) + 15 and await pg.locator('#qclock.c-paused').count() == 1)
        await pg.click('#qtimer'); await wait(pg, 1300)
        check(errors, 'tap on the line: runs again', int(await pg.inner_text('.qclock-num')) < int(n1) + 15 and await pg.locator('#qclock.c-paused').count() == 0)
        await pg.wait_for_selector('#qcount.show', timeout=40000); await wait(pg, 300)
        await pg.screenshot(path=SH + '03_last5.png')
        big = await pg.inner_text('#qcount')
        check(errors, 'last 5 s: big number', big in ['1', '2', '3', '4', '5'], big)
        await pg.wait_for_selector('#qclock.c-over', timeout=10000); await wait(pg, 200)
        check(errors, 'time up: big number gone, line marked', await pg.locator('#qcount.show').count() == 0 and await pg.locator('#qtimer.t-over').count() == 1)
        await pg.click('#timerPlus'); await wait(pg, 1200)
        n3 = int(await pg.inner_text('.qclock-num'))
        check(errors, '+15 s after time up: runs again', 12 <= n3 <= 15 and await pg.locator('#qclock.c-over').count() == 0, n3)

        # ---------------------------------------------------------------- B10: keyboard
        await pg.keyboard.press('2'); await wait(pg, 200)
        check(errors, 'digits do nothing on the question side', await pg.evaluate('(id) => !__cq.game.played[id]', f['id']))
        await pg.keyboard.press('Space'); await wait(pg, 900)
        check(errors, 'Space turns the card', await pg.locator('#qcard.flipped').count() == 1)
        before = await scores(pg); val = await pg.evaluate('(id) => __cq.valueFor(id, __cq.game.teams[1].id)', f['id'])
        await pg.keyboard.press('2'); await wait(pg, 700)
        after = await scores(pg)
        check(errors, '2 gives the points to team 2', after[1] == before[1] + val and sum(after) == sum(before) + val, before, after)
        await pg.screenshot(path=SH + '04_snack.png')
        box = await pg.evaluate('[document.getElementById("snack").getBoundingClientRect().bottom, document.getElementById("board").getBoundingClientRect().top, document.getElementById("snack").className]')
        check(errors, 'undo bar in the header, above the board', box[0] < box[1] and 'in-head' in box[2], box)
        await pg.keyboard.press('z'); await wait(pg, 900); await idle(pg)
        check(errors, 'Z takes it back (answer side open again)', await scores(pg) == before and await pg.evaluate('(id) => !__cq.game.played[id]', f['id'])
              and await pg.locator('#qcard.flipped').count() == 1)
        await pg.keyboard.press('0'); await wait(pg, 600)
        check(errors, '0 = nobody', await scores(pg) == before and await pg.evaluate('(id) => !!__cq.game.played[id] && Object.values(__cq.game.played[id].alloc).every(v => v === 0)', f['id']))
        await idle(pg)

        # "All answer": digits tick the teams, Enter gives the points
        await pg.evaluate('''() => { __cq.settings.allAnswer = true; __cq.render(); }''')
        f2 = await open_free(pg)
        check(errors, 'no "whose turn" when all answer', await pg.locator('#turnNotice.hidden').count() == 1)
        await pg.keyboard.press('Enter'); await wait(pg, 900)
        before = await scores(pg); v = await pg.evaluate('(id) => __cq.valueFor(id, __cq.game.teams[0].id)', f2['id'])
        await pg.keyboard.press('1'); await pg.keyboard.press('3'); await pg.keyboard.press('3'); await pg.keyboard.press('4'); await wait(pg, 200)
        check(errors, 'all answer: digits tick teams, nothing given yet', await pg.locator('.award-btn.picked').count() == 2 and await scores(pg) == before)
        await pg.keyboard.press('Enter'); await wait(pg, 700)
        after = await scores(pg)
        check(errors, 'Enter gives the points to the ticked teams', [a - b for a, b in zip(after, before)] == [v, 0, 0, v], before, after)
        await ctx.close()

        # ---------------------------------------------------------------- Home Screen app and phone
        ctx, pg = await page(b, user_agent='Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1')
        await ctx.add_init_script("Object.defineProperty(navigator, 'standalone', { get: () => true })")
        await pg.goto(URL); await pg.wait_for_function('document.body.classList.contains("ready")')
        check(errors, 'Home Screen app: no full-screen button', await pg.locator('#fullBtn.hidden').count() == 1)
        await ctx.close()
        ctx, pg = await page(b, viewport={'width': 390, 'height': 844})
        await pg.goto(URL); await start_game(pg)
        await open_free(pg); await pg.screenshot(path=SH + '05_phone_card.png')
        hd = await pg.evaluate('(() => { const h = document.querySelector(".qfront .qhead").getBoundingClientRect(); return [...document.querySelectorAll(".qfront .qhead > :not(.hidden):not(.qtimer)")].every(e => { const r = e.getBoundingClientRect(); return r.right <= h.right + 1 && r.left >= h.left - 1; }); })()')
        check(errors, 'phone: everything in the card header fits', hd)
        ov = await pg.evaluate('(() => { const t = document.getElementById("turnNotice").getBoundingClientRect(), h = document.querySelector(".qfront .qhead").getBoundingClientRect(), c = document.querySelector(".qfront .qcatlabel").getBoundingClientRect(); return t.width > 0 && t.top >= h.top && t.bottom <= h.bottom && t.top >= c.bottom - 1; })()')
        check(errors, 'phone: whose turn in the header, on its own line under the category', ov)
        await pg.click('#revealBtn'); await wait(pg, 900); await pg.locator('.award-btn').first.click(); await wait(pg, 600)
        box = await pg.evaluate('[document.getElementById("snack").getBoundingClientRect().top, innerHeight, document.getElementById("snack").className]')
        check(errors, 'phone: undo bar at the bottom', box[0] > box[1] / 2 and 'in-head' not in box[2], box)
        await b.close()
    print('errors', errors)

asyncio.run(main())
