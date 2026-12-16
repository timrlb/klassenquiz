"""Menu settings in the side panel: the countdown is one switch on the game mode page (time per question automatic), the choice is
saved, and on a touch screen (iPad) a tapped row does not stay grey (hover effects only with a real mouse or trackpad)."""
import asyncio
from playwright.async_api import async_playwright
from _common import URL, SHOTS, CHROME, check
SH = SHOTS + 'menu_'
errors = []

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 1366, 'height': 1024}, locale='de-DE')
        pg = await ctx.new_page()
        pg.on('pageerror', lambda e: errors.append(('pageerror', str(e))))
        pg.on('console', lambda m: errors.append((m.type, m.text)) if m.type == 'error' and '404' not in m.text else None)
        wait = pg.wait_for_timeout
        await pg.goto(URL); await pg.wait_for_function('document.body.classList.contains("ready")'); await wait(400)
        await pg.click('#menuBtn'); await wait(400)
        # Countdown: just on/off on the page "Spielregeln" (Tim, 16.12.2026), the time follows the question
        first = (await pg.locator('#drawerBody .mitem .mlabel').first.inner_text()).strip()
        check(errors, '"Neues Quiz" is the first row of the menu (Tim, 16.12.2026)', first == 'Neues Quiz', first)
        check(errors, 'no countdown row in the main menu', await pg.locator('#drawerBody .mitem', has_text='Countdown').count() == 0)
        await pg.locator('.mitem', has_text='Spielregeln').click(); await wait(450)
        row = pg.locator('#drawerBody .mitem', has_text='Countdown')
        check(errors, 'countdown is a plain switch on the game mode page (on, no extra word, no arrow)', await row.locator('.switch.on').count() == 1
              and (await row.inner_text()).strip() == 'Countdown' and await row.locator('.chev').count() == 0)
        await pg.screenshot(path=SH + '01_countdown.png')
        await row.click(); await wait(300)
        row = pg.locator('#drawerBody .mitem', has_text='Countdown')
        check(errors, 'tap switches it off and the page stays', await pg.evaluate('__cq.settings.timer') == 0 and await row.locator('.switch.on').count() == 0
              and await pg.inner_text('#drawerTitle') == 'Spielregeln')
        await pg.reload(); await pg.wait_for_function('document.body.classList.contains("ready")'); await wait(300)
        check(errors, 'off is saved', await pg.evaluate('__cq.settings.timer') == 0)
        await pg.click('#menuBtn'); await wait(400); await pg.locator('.mitem', has_text='Spielregeln').click(); await wait(450)
        await pg.locator('#drawerBody .mitem', has_text='Countdown').click(); await wait(300)
        await pg.reload(); await pg.wait_for_function('document.body.classList.contains("ready")'); await wait(300)
        check(errors, 'on again is saved as 30 (an older app reads 30 s)', await pg.evaluate('__cq.settings.timer') == 30)
        # seconds per question on the sample quiz: by type and value
        secs = await pg.evaluate("""(() => { const q = __cq.quiz, out = {};
          q.categories.forEach(c => c.items.forEach((it, r) => { const k = it.type + ':' + (r >= q.points.length - 2 ? 'hi' : 'lo'); out[k] = __cq.timerSeconds(it.id); }));
          return out; })()""")
        exp = {'open:lo': 30, 'open:hi': 45, 'mc:lo': 20, 'mc:hi': 30, 'tf:lo': 15, 'tf:hi': 25}
        check(errors, 'seconds per question by type and value', all(exp[k] == v for k, v in secs.items()) and len(secs) >= 2, secs)
        await ctx.close()

        # iPad: no hover. The row that lands under the finger after a tap must not stay grey.
        ctx = await b.new_context(viewport={'width': 1366, 'height': 1024}, locale='de-DE', has_touch=True, is_mobile=True)
        pg = await ctx.new_page(); wait = pg.wait_for_timeout
        pg.on('pageerror', lambda e: errors.append(('pageerror', str(e))))
        await pg.goto(URL); await pg.wait_for_function('document.body.classList.contains("ready")'); await wait(400)
        check(errors, 'touch screen: no hover', not await pg.evaluate('matchMedia("(hover:hover)").matches'))
        await pg.tap('#menuBtn'); await wait(400)
        await pg.locator('.mitem', has_text='Spielregeln').tap(); await wait(450)
        pu = pg.locator('#drawerBody .mitem.pu', has_text='Aufhol-Power-Ups')
        await pu.tap(); await wait(400); await pu.tap(); await wait(400)
        bg = await pg.evaluate('''() => [...document.querySelectorAll('#drawerBody .mitem.pu')].map(e => getComputedStyle(e).backgroundColor)''')
        check(errors, 'joker and power-up rows look the same after tapping', len(set(bg)) == 1 and bg[0] in ('rgba(0, 0, 0, 0)', 'rgb(255, 255, 255)'), bg)
        await pg.screenshot(path=SH + '02_touch_rows.png')
        print('errors', errors)
        await b.close()
asyncio.run(main())
