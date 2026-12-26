"""The app is always light (Tim, Dec. 2026): no dark mode of its own, and a device in dark mode, Chrome's automatic
dark theme or a viewer that inverts the page must not darken it. The same holds for the key file for the phone."""
import asyncio, base64
from playwright.async_api import async_playwright
from _common import ROOT, URL, SHOTS, CHROME, check, idle
SH = SHOTS + 'light_only_'
errors = []
# Mean luminance (0-255) of a screenshot, measured in a plain helper page so no extra Python package is needed.
LUM = '''async (b64) => {
  const img = await createImageBitmap(await (await fetch('data:image/png;base64,' + b64)).blob());
  const c = new OffscreenCanvas(img.width, img.height), x = c.getContext('2d'); x.drawImage(img, 0, 0);
  const d = x.getImageData(0, 0, img.width, img.height).data; let s = 0;
  for (let i = 0; i < d.length; i += 4) s += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
  return s / (d.length / 4);
}'''
INVERT = '''document.addEventListener('DOMContentLoaded', () => {
  const s = document.createElement('style'); s.textContent = 'html{filter:invert(1) hue-rotate(180deg)!important}'; document.head.appendChild(s);
});'''
async def ready(pg):
    await pg.wait_for_function('document.body.classList.contains("ready")'); await pg.wait_for_timeout(700); await idle(pg)   # the start card has come in, so the brightness of two pages can be compared
async def dark_context(b, **kw):
    """A device in dark mode with Chrome's automatic dark theme for websites switched on."""
    ctx = await b.new_context(viewport={'width':1366,'height':1024}, color_scheme='dark', locale='de-DE', **kw)
    pg = await ctx.new_page()
    await (await ctx.new_cdp_session(pg)).send('Emulation.setAutoDarkModeOverride', {'enabled': True})
    pg.on('pageerror', lambda e: errors.append(('pageerror', str(e))))
    return ctx, pg
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        helper = await (await b.new_context()).new_page()
        lum = lambda png: helper.evaluate(LUM, base64.b64encode(png).decode())
        html = open(ROOT / 'index.html', encoding='utf-8').read()
        # The app's CSS and code (the bundled code highlighter lists every CSS media feature for its CSS grammar, that does not count)
        own = html.split('<style>', 1)[1].split('</style>', 1)[0] + html.split('\nconst VENDOR = {', 1)[0] + html.split("\n};\n'use strict';", 1)[1]
        check(errors, 'no dark variants in the built app', 'prefers-color-scheme' not in own and 'inverted-colors' not in own)

        light = await b.new_context(viewport={'width':1366,'height':1024}, color_scheme='light', locale='de-DE')
        lp = await light.new_page(); await lp.goto(URL); await ready(lp)
        ref = await lum(await lp.screenshot(path=SH + '1_light.png'))
        await light.close()

        ctx, pg = await dark_context(b)
        # Control: the emulation really darkens a page that does not opt out, otherwise the checks below prove nothing.
        await pg.set_content('<body style="margin:0;background:#fff;height:100vh"><p>Text</p></body>')
        check(errors, 'auto dark emulation darkens a page without opt-out', await lum(await pg.screenshot()) < 80)
        await pg.goto(URL); await ready(pg)
        meta = await pg.evaluate('''[document.querySelector('meta[name="color-scheme"]')?.content, !!document.querySelector('meta[name="darkreader-lock"]'),
          getComputedStyle(document.documentElement).colorScheme]''')
        check(errors, 'opts out of dark themes (color-scheme only light, darkreader-lock)', meta[:2] == ['only light', True] and sorted(meta[2].split()) == ['light', 'only'], meta)
        board = await lum(await pg.screenshot(path=SH + '2_dark_device_board.png'))
        check(errors, 'board stays light on a dark device with auto dark theme', board > 200 and abs(board - ref) < 4, round(board, 1), round(ref, 1))
        await pg.click('#menuBtn'); await pg.wait_for_timeout(600)
        menu = await lum(await pg.locator('#drawer').screenshot(path=SH + '3_dark_device_menu.png'))
        check(errors, 'menu stays light', menu > 200, round(menu, 1))
        await pg.locator('.mitem', has_text='Lehrerschlüssel').click(); await pg.wait_for_timeout(600)
        async with pg.expect_download() as dl:
            await pg.click('#shareKeyBtn')
        key = open(await (await dl.value).path(), encoding='utf-8').read()
        check(errors, 'key file opts out of dark themes', '<meta name="color-scheme" content="only light">' in key and '<meta name="darkreader-lock">' in key)
        await ctx.close()

        # The key file on a phone in dark mode with auto dark theme.
        ctx, ph = await dark_context(b, java_script_enabled=False)
        await ph.set_viewport_size({'width':390,'height':844}); await ph.set_content(key); await ph.wait_for_timeout(300)
        k = await lum(await ph.screenshot(path=SH + '4_key_file_dark_phone.png'))
        check(errors, 'key file stays light on a dark phone', k > 220, round(k, 1))
        await ctx.close()

        # A viewer that inverts the whole page with a filter: the app switches it off instead of showing a dark page.
        ctx, pg = await dark_context(b)
        await ctx.add_init_script(INVERT)
        await pg.goto(URL); await ready(pg); await pg.wait_for_timeout(1300); await idle(pg)
        inv = await lum(await pg.screenshot(path=SH + '5_inverting_viewer.png'))
        f = await pg.evaluate('getComputedStyle(document.documentElement).filter')
        check(errors, 'foreign invert filter is switched off', f == 'none' and abs(inv - ref) < 4, f, round(inv, 1), round(ref, 1))
        await ctx.close()
        await b.close()
    print('errors', errors)
asyncio.run(main())
