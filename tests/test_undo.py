"""Undo as a copy of the whole game (D2), a reset that can be taken back (B6), and the solution cover while a game runs
(B2: teacher key on screen, pencil on the question card)."""
import asyncio
from playwright.async_api import async_playwright
from _common import URL, SHOTS, CHROME, check
SH = SHOTS + 'undo_'
errors = []

async def wait(pg, ms): await pg.wait_for_timeout(ms)
async def scores(pg): return await pg.evaluate('__cq.game.teams.map(t=>__cq.teamScore(t))')
# tile index of the first question that is no joker (jokers play their own animation first)
FREE = '''(skip) => { const cats = __cq.quiz.categories, n = cats.length; for (let r = 0; r < __cq.quiz.points.length; r++) for (let c = 0; c < n; c++) {
  const id = cats[c].items[r].id; if (!__cq.game.jokers.includes(id) && !__cq.game.played[id] && !(skip || []).includes(id)) return { i: r * n + c, id }; } return null; }'''
GAME = 'JSON.stringify(__cq.game)'

async def open_free(pg, skip=None):
    f = await pg.evaluate(FREE, skip or [])
    await pg.locator('.tile').nth(f['i']).click()
    await pg.wait_for_selector('#quizOverlay.active'); await wait(pg, 700)
    return f

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 1366, 'height': 1024}, locale='de-DE')
        pg = await ctx.new_page()
        pg.on('pageerror', lambda e: errors.append(('pageerror', str(e))))
        pg.on('console', lambda m: errors.append((m.type, m.text)) if m.type == 'error' and '404' not in m.text else None)
        await pg.goto(URL); await pg.wait_for_function('document.body.classList.contains("ready")')
        await pg.evaluate('__cq.startGame()'); await wait(pg, 4300)

        # ---------------------------------------------------------------- D2: one answer, undo = exactly the game before
        await pg.evaluate('''() => { const g = __cq.game; g.seen = ['xSeen']; g.puLast = 1; g.pu[g.teams[1].id] = 'turbo'; }''')
        before = await pg.evaluate(GAME)
        f1 = await open_free(pg)
        await pg.click('#revealBtn'); await wait(pg, 700)
        await pg.locator('.award-btn').first.click(); await wait(pg, 600)
        check(errors, 'points given', await pg.evaluate('(id) => !!__cq.game.played[id]', f1['id']))
        await pg.click('#snackUndo'); await wait(pg, 900)
        check(errors, 'undo gives back the whole game, field for field', await pg.evaluate(GAME) == before)
        check(errors, 'undo reopens the answer side', await pg.locator('#quizOverlay.active').count() == 1 and await pg.locator('#qcard.flipped').count() == 1)
        # a team name typed during the 5 s stays
        await pg.locator('.award-btn').first.click(); await wait(pg, 500)
        await pg.evaluate("() => { __cq.game.teams[0].name = 'Adler'; }")
        await pg.click('#snackUndo'); await wait(pg, 900)
        check(errors, 'undo keeps a team name typed in the meantime', await pg.evaluate('__cq.game.teams[0].name') == 'Adler')
        check(errors, '... and still removes the points', await pg.evaluate('(id) => !__cq.game.played[id]', f1['id']))
        await pg.locator('.award-btn').first.click(); await wait(pg, 2600)
        await pg.evaluate('__cq.flush()')

        # ---------------------------------------------------------------- B2: teacher key covers the open solutions
        await pg.click('#menuBtn'); await wait(pg, 400)
        await pg.locator('.mitem', has_text='Lehrerschlüssel').click(); await wait(pg, 900)
        open_n = await pg.evaluate('__cq.quiz.categories.reduce((n,c)=>n+c.items.filter(i=>!__cq.game.played[i.id]).length,0)')
        check(errors, 'key: every open solution covered, played ones not', await pg.locator('#keylist .k-veil').count() == open_n, open_n)
        check(errors, 'key: "Alle Lösungen zeigen" offered', await pg.locator('#revealAllBtn:not(.hidden)').count() == 1)
        check(errors, 'key: covered text cannot be selected or focused', await pg.evaluate('(() => { const s = document.querySelector("#keylist .k-veil .k-sol"); return s.hasAttribute("inert") && getComputedStyle(s).filter.includes("blur"); })()'))
        check(errors, 'key: paper and PDF show every solution', await pg.locator('#printable .k-veil').count() == 0)
        await pg.screenshot(path=SH + '01_key_covered.png')
        await pg.locator('#keylist .k-reveal').first.click(); await wait(pg, 200)
        check(errors, 'key: tapping shows one solution', await pg.locator('#keylist .k-veil').count() == open_n - 1)
        await pg.click('#revealAllBtn'); await wait(pg, 200)
        check(errors, 'key: "Alle Lösungen zeigen" shows all', await pg.locator('#keylist .k-veil').count() == 0 and await pg.locator('#revealAllBtn.hidden').count() == 1)
        await pg.click('#closeTeacher'); await wait(pg, 400)

        # pencil on the question card: only the answer of this question is covered
        f2 = await open_free(pg)
        await pg.click('#editQuestionBtn'); await wait(pg, 900)
        check(errors, 'pencil: the answer is covered', await pg.locator('#drawerBody .qe-veil').count() == 1)
        await pg.screenshot(path=SH + '02_pencil_covered.png')
        await pg.locator('#drawerBody .qe-veil .k-reveal').click(); await wait(pg, 200)
        check(errors, 'pencil: tapping shows it and the field can be edited', await pg.locator('#drawerBody .qe-veil').count() == 0 and await pg.locator('#drawerBody .qe-veil-in[inert]').count() == 0)
        await pg.click('#drawerClose'); await wait(pg, 500)

        # ---------------------------------------------------------------- B6: quiet reset button, reset can be taken back
        s_before = await scores(pg); g_before = await pg.evaluate(GAME)
        await pg.click('#menuBtn'); await wait(pg, 400)
        check(errors, 'reset is a clearly visible button (outlined, at least 52 px high, as wide as the menu rows)', await pg.evaluate('(() => { const b = document.querySelector("#drawerBody .reset-btn"), cs = getComputedStyle(b); return parseFloat(cs.borderTopWidth) >= 2 && b.offsetHeight >= 52 && b.offsetWidth >= 340; })()'))
        await pg.screenshot(path=SH + '03_menu.png')
        await pg.locator('.reset-btn').click(); await wait(pg, 300)
        await pg.locator('#modalBox .btn.primary').click(); await wait(pg, 700)
        check(errors, 'reset: points gone, start screen', await pg.evaluate('__cq.game.started') is False and sum(await scores(pg)) == 0)
        check(errors, 'reset: undo bar says so', await pg.locator('#snack.show').count() == 1 and await pg.inner_text('#snackText') == 'Spiel zurückgesetzt', await pg.inner_text('#snackText'))
        await pg.screenshot(path=SH + '04_reset_snack.png')
        await pg.click('#snackUndo'); await wait(pg, 900)
        check(errors, 'undo of a reset brings the game back', await pg.evaluate(GAME) == g_before and await scores(pg) == s_before, await scores(pg), s_before)
        check(errors, 'undo of a reset: board, no question open', await pg.locator('.startcard').count() == 0 and await pg.locator('#quizOverlay.active').count() == 0)
        await pg.evaluate('__cq.flush()'); await wait(pg, 300)
        await pg.reload(); await pg.wait_for_function('document.body.classList.contains("ready")'); await wait(pg, 400)
        check(errors, 'restored game is saved', await scores(pg) == s_before)

        # a fresh, unplayed game is reset without an undo bar (nothing to take back)
        for _ in range(2):
            await pg.click('#menuBtn'); await wait(pg, 400); await pg.locator('.reset-btn').click(); await wait(pg, 300)
            await pg.locator('#modalBox .btn.primary').click(); await wait(pg, 600)
        check(errors, 'reset of an unplayed game: no undo bar', await pg.locator('#snack.show').count() == 0)
        print('errors', errors)
        await b.close()
asyncio.run(main())
