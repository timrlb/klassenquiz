"""Etappe 9 (UI review, B12): the welcome line on the very first start and the page "So geht's"; the "…" menus that replace
rows of symbol buttons; power-up badge and streak sit inside the team card (nothing hangs over an edge, all cards keep one height)."""
import asyncio
from playwright.async_api import async_playwright
from _common import URL, SHOTS, CHROME, check, start_game, idle
SH = SHOTS + 'tidy_'
errors = []

INSIDE_JS = '''() => [...document.querySelectorAll('#scorebar .team')].map(c => { const r = c.getBoundingClientRect();
  return { h: c.offsetHeight, out: [...c.querySelectorAll('.pu-badge, .team-streak:not(.hidden)')].filter(x => { const q = x.getBoundingClientRect();
    return q.left < r.left - 0.5 || q.right > r.right + 0.5 || q.top < r.top - 0.5 || q.bottom > r.bottom + 0.5; }).length }; })'''

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 1366, 'height': 1024}, locale='de-DE')
        pg = await ctx.new_page(); wait = pg.wait_for_timeout
        pg.on('pageerror', lambda e: errors.append(('pageerror', str(e))))
        await pg.goto(URL); await pg.wait_for_function('document.body.classList.contains("ready")'); await wait(400)
        # ---------------------------------------------------------------- welcome and "So geht's"
        welcome = pg.locator('.startcard .startwelcome')
        check(errors, 'first start: the start card has the welcome line', await welcome.is_visible() and 'So geht' in await welcome.inner_text())
        await welcome.click(); await wait(450)
        check(errors, 'it opens "So geht\'s" with the keyboard shortcuts', await pg.inner_text('#drawerTitle') == 'So geht’s'
              and await pg.locator('#drawerBody .help-key').count() == 8 and await pg.locator('#drawerBody .help-step').count() == 7)
        await pg.screenshot(path=SH + '01_help.png')
        await pg.click('#drawerClose'); await wait(400); await pg.evaluate('__cq.flush()'); await wait(300)
        await pg.reload(); await pg.wait_for_function('document.body.classList.contains("ready")'); await wait(400)
        check(errors, 'next start: no welcome line', await pg.locator('.startcard').count() == 1 and await pg.locator('.startcard .startwelcome').count() == 0)
        await pg.click('#menuBtn'); await wait(400)
        check(errors, '"So geht\'s" is a menu row', await pg.locator('#drawerBody .mitem', has_text='So geht').count() == 1)
        # ---------------------------------------------------------------- "…" menus
        await pg.locator('.mitem', has_text='Meine Quizze').click(); await wait(400)
        rows = await pg.locator('#drawerBody .qz').count()
        check(errors, 'one "…" button per quiz, no other symbol buttons', await pg.locator('#drawerBody .qz .sbtn').count() == rows and await pg.locator('#drawerBody .qz .sbtn.more').count() == rows)
        more = pg.locator('#drawerBody .qz .sbtn.more').nth(1)
        await more.click(); await wait(250)
        items = await pg.locator('.popmenu .popitem').all_inner_texts()
        check(errors, 'the menu has export, duplicate and delete', [x.strip() for x in items] == ['Als Datei sichern', 'Duplizieren', 'Quiz löschen'], items)
        await pg.keyboard.press('Escape'); await wait(250)
        check(errors, 'Escape closes only the menu', await pg.locator('.popmenu').count() == 0 and await pg.inner_text('#drawerTitle') == 'Meine Quizze')
        await more.click(); await wait(250); await more.click(); await wait(250)
        check(errors, 'a second tap on "…" closes it', await pg.locator('.popmenu').count() == 0)
        await more.click(); await wait(250); await pg.mouse.click(300, 900); await wait(250)
        check(errors, 'a tap outside closes it', await pg.locator('.popmenu').count() == 0)
        await more.click(); await wait(250); await pg.locator('.popmenu .popitem', has_text='Duplizieren').click(); await wait(400)
        check(errors, 'duplicate from the menu', await pg.evaluate('__cq.store.order.length') == rows + 1 and await pg.locator('.popmenu').count() == 0)
        await pg.click('#drawerBack'); await wait(300); await pg.locator('.mitem', has_text='Quiz bearbeiten').click(); await wait(500)
        cats = await pg.evaluate('__cq.quiz.categories.map(c => c.name)')
        await pg.locator('#drawerBody .qcat-head2 .sbtn.more').first.click(); await wait(250)
        up = pg.locator('.popmenu .popitem', has_text='Nach oben')
        check(errors, 'category menu: first category cannot move up', await up.is_disabled())
        await pg.locator('.popmenu .popitem', has_text='Nach unten').click(); await wait(400)
        now = await pg.evaluate('__cq.quiz.categories.map(c => c.name)')
        check(errors, 'category moved down from the menu', now[:2] == [cats[1], cats[0]], now[:2])
        await pg.click('#drawerClose'); await wait(400)
        # ---------------------------------------------------------------- status line inside the team card
        for n in (4, 6):
            await pg.click('.tc-btn[data-n="%d"]' % n) if await pg.locator('.startcard').count() else None
            await wait(300); await start_game(pg)
            await pg.evaluate('''() => { const g = __cq.game, T = g.teams.map(t => t.id); __cq.settings.powerUps = true; g.pu = { [T[1]]: 'second', [T[2]]: 'turbo' }; g.turbo = [T[3]];
              let at = Date.now() - 9000; const ids = __cq.quiz.categories.map(c => c.items[0].id);
              ids.slice(0, 3).forEach(id => { g.played[id] = { alloc: { [T[0]]: 100 }, at: at += 10, turn: T[0] }; }); __cq.render(); }''')
            await wait(600)
            info = await pg.evaluate(INSIDE_JS)
            check(errors, '%d teams: badges and flame inside their cards, all cards one height' % n, all(x['out'] == 0 for x in info) and len({x['h'] for x in info}) == 1
                  and await pg.locator('#scorebar .pu-badge').count() == 3 and await pg.locator('#scorebar .team-streak:not(.hidden)').count() == 1, info)
            await pg.screenshot(path=SH + '02_teams_%d.png' % n)
            await pg.evaluate('__cq.game.played = {}; __cq.game.pu = {}; __cq.game.turbo = []; __cq.game.started = false; __cq.render()'); await wait(300)
            await pg.evaluate('document.querySelector("#board .startcard") || (__cq.render(), 0)')
        print('errors', errors)
        await b.close()
asyncio.run(main())
