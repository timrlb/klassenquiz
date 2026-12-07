"""Menu settings in the side panel: the countdown is a page like every other setting (no pop-up over the board), the choice is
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
        row = pg.locator('.mitem', has_text='Countdown')
        check(errors, 'menu row shows the countdown and opens a page', '30 s' in await row.inner_text() and await row.locator('.chev').count() == 1)
        await row.click(); await wait(450)
        opts = pg.locator('#drawerBody .mitem.mode')
        check(errors, 'countdown page in the side panel, no pop-up', await pg.inner_text('#drawerTitle') == 'Countdown' and await opts.count() == 7
              and not await pg.locator('#modal.open').count() and await pg.locator('#drawer.open').count() == 1)
        check(errors, '30 seconds chosen and marked as default', await opts.nth(2).get_attribute('aria-checked') == 'true' and 'Standard' in await opts.nth(2).inner_text())
        check(errors, 'explanation below the choices', 'Linie' in await pg.inner_text('#drawerBody .hint'))
        await opts.nth(3).click(); await wait(400)
        await pg.screenshot(path=SH + '01_countdown.png')
        check(errors, 'choosing 45 s sets it and the page stays open', await pg.evaluate('__cq.settings.timer') == 45 and await opts.nth(3).get_attribute('aria-checked') == 'true'
              and await opts.nth(2).get_attribute('aria-checked') == 'false' and await pg.inner_text('#drawerTitle') == 'Countdown')
        await opts.nth(0).click(); await wait(300)
        check(errors, '"Aus" switches it off', await pg.evaluate('__cq.settings.timer') == 0)
        await opts.nth(4).click(); await wait(300)
        await pg.click('#drawerBack'); await wait(400)
        check(errors, 'main menu shows the new value', '60 s' in await pg.locator('.mitem', has_text='Countdown').inner_text())
        await pg.reload(); await pg.wait_for_function('document.body.classList.contains("ready")'); await wait(300)
        check(errors, 'countdown saved', await pg.evaluate('__cq.settings.timer') == 60)
        await ctx.close()

        # iPad: no hover. The row that lands under the finger after a tap must not stay grey.
        ctx = await b.new_context(viewport={'width': 1366, 'height': 1024}, locale='de-DE', has_touch=True, is_mobile=True)
        pg = await ctx.new_page(); wait = pg.wait_for_timeout
        pg.on('pageerror', lambda e: errors.append(('pageerror', str(e))))
        await pg.goto(URL); await pg.wait_for_function('document.body.classList.contains("ready")'); await wait(400)
        check(errors, 'touch screen: no hover', not await pg.evaluate('matchMedia("(hover:hover)").matches'))
        await pg.tap('#menuBtn'); await wait(400)
        await pg.locator('.mitem', has_text='Spielmodus & Joker').tap(); await wait(450)
        pu = pg.locator('#drawerBody .mitem.pu', has_text='Aufhol-Power-Ups')
        await pu.tap(); await wait(400); await pu.tap(); await wait(400)
        bg = await pg.evaluate('''() => [...document.querySelectorAll('#drawerBody .mitem.pu')].map(e => getComputedStyle(e).backgroundColor)''')
        check(errors, 'joker and power-up rows look the same after tapping', len(set(bg)) == 1 and bg[0] in ('rgba(0, 0, 0, 0)', 'rgb(255, 255, 255)'), bg)
        await pg.screenshot(path=SH + '02_touch_rows.png')
        print('errors', errors)
        await b.close()
asyncio.run(main())
