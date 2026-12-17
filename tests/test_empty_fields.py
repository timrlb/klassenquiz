"""Empty fields (Tim, 17.12.2026): a quiz without any question cannot be started, the start button opens the editor instead;
in the game an empty field cannot be opened (it is not part of the game, see tests/rules/empty.test.js)."""
import asyncio
from playwright.async_api import async_playwright
from _common import URL, SHOTS, CHROME, check, start_game, idle
SH = SHOTS + 'empty_'
errors = []

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        ctx = await b.new_context(viewport={'width': 1366, 'height': 1024}, locale='de-DE')
        pg = await ctx.new_page()
        pg.on('pageerror', lambda e: errors.append(('pageerror', str(e))))
        await pg.goto(URL); await idle(pg)
        # a quiz without questions: "Fragen eingeben" instead of "Spiel starten"
        await pg.evaluate('''() => { __cq.quiz.categories.forEach(c => c.items.forEach(it => { it.q = ''; it.img = ''; })); __cq.game.jokers = []; __cq.render(); }''')
        await idle(pg)
        btn = pg.locator('.startcard .startbtn')
        check(errors, 'empty quiz: the start button says "Fragen eingeben"', 'eingeben' in (await btn.inner_text()) and await btn.get_attribute('class') == 'startbtn startbtn-empty', await btn.inner_text())
        await pg.screenshot(path=SH + '01_start.png')
        await pg.evaluate('__cq.startGame()')
        check(errors, 'an empty quiz does not start, not even from code', not await pg.evaluate('__cq.game.started'))
        await btn.click(); await pg.wait_for_selector('#drawer.open', timeout=5000); await idle(pg)
        check(errors, 'the button opens the editor', await pg.locator('#drawer.open [data-page="edit"], #drawer.open .page-edit, #drawer.open #editTopic').count() > 0 or 'bearbeiten' in (await pg.inner_text('#drawer')).lower())
        await pg.keyboard.press('Escape'); await idle(pg)
        # two questions filled: the game starts, the 28 empty fields cannot be opened
        await pg.evaluate('''() => { const c = __cq.quiz.categories; c[0].items[0].q = 'Erste Frage'; c[0].items[0].a = 'A'; c[1].items[1].q = 'Zweite Frage'; c[1].items[1].a = 'B';
          __cq.game.jokers = []; __cq.render(); }''')
        await pg.keyboard.press('Escape'); await idle(pg)
        check(errors, 'with questions the button starts the game again', 'starten' in (await pg.inner_text('.startcard .startbtn')).lower())
        await start_game(pg)
        empty_id = await pg.evaluate('__cq.quiz.categories[2].items[0].id')
        tile = pg.locator('.tile[data-id="%s"]' % empty_id)
        check(errors, 'an empty field is disabled in the game', await tile.is_disabled())
        await tile.dispatch_event('click'); await pg.wait_for_timeout(600)
        check(errors, 'tapping it opens nothing', not await pg.evaluate("document.getElementById('quizOverlay').classList.contains('active')"))
        filled = await pg.evaluate('__cq.quiz.categories[0].items[0].id')
        check(errors, 'a filled field still opens', await pg.locator('.tile[data-id="%s"]' % filled).is_enabled())
        await pg.screenshot(path=SH + '02_board.png')
        await b.close()
    print('errors', errors)

asyncio.run(main())
