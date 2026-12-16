"""Computed-style snapshot of the built app in fixed states (seeded random, reduced motion), for CSS refactors that
must not change the look:
   python3 tests/style_snapshot.py /tmp/before.json                  # before the change (after building)
   python3 tests/style_snapshot.py /tmp/after.json /tmp/before.json  # after the change: lists every difference
Only noise is expected: the progress bar of the undo bar (i2 in the snack) and the hidden lead banner on the phone."""
import asyncio, json, subprocess, sys, time
from playwright.async_api import async_playwright
from _common import ROOT, CHROME
folder, out = str(ROOT), sys.argv[1]
PORT = 8790
PROPS = ['display', 'position', 'z-index', 'opacity', 'visibility', 'color', 'background-color', 'background-image', 'border-top-color',
         'border-right-color', 'border-bottom-color', 'border-left-color', 'border-top-width', 'border-radius', 'box-shadow', 'text-shadow',
         'outline-color', 'fill', 'stroke', 'filter', 'backdrop-filter', 'font-family', 'font-size', 'font-weight', 'letter-spacing',
         'line-height', 'text-transform', 'width', 'height', 'margin-top', 'margin-bottom', 'padding-top', 'padding-left', 'flex-basis',
         'max-width', 'transform', 'gap', 'grid-template-columns']
SEED = """(() => { let a = 12345; Math.random = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; })();"""
SNAP = """(props) => { const out = []; const walk = (el, path) => { const cs = getComputedStyle(el);
  out.push([path, props.map(p => cs.getPropertyValue(p))]); [...el.children].forEach((c, i) => walk(c, path + '/' + c.tagName.toLowerCase() + i)); };
  walk(document.body, 'body'); return out; }"""

async def main():
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT)], cwd=folder, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
    result = {}
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
            for vw, vh in [(1366, 1024), (390, 844)]:
                ctx = await b.new_context(viewport={'width': vw, 'height': vh}, locale='de-DE', reduced_motion='reduce', service_workers='block')
                await ctx.add_init_script(SEED)
                pg = await ctx.new_page()
                async def snap(name, wait=1200):
                    await pg.wait_for_timeout(wait); result[f'{vw}:{name}'] = await pg.evaluate(SNAP, PROPS)
                await pg.goto(f'http://localhost:{PORT}/index.html'); await pg.wait_for_function('document.body.classList.contains("ready")')
                await pg.evaluate('__cq.settings.timer=0'); await snap('prestart')
                await pg.evaluate('__cq.startGame()'); await pg.wait_for_timeout(4500); await snap('board')
                # open questions only: multiple choice and true/false are answered by tapping an option (Etappe 7)
                async def open_q(n): return pg.locator('.tile[data-id="%s"]' % await pg.evaluate("n => __cq.quiz.categories.flatMap(c => c.items).filter(i => i.type === 'open' && !__cq.game.played[i.id])[n].id", n))
                await (await open_q(0)).click(); await snap('front')
                if await pg.locator('#jokerReveal.visible').count(): await pg.locator('#jokerReveal').click()
                await pg.click('#revealBtn'); await snap('back')
                await pg.locator('.achip.neutral').last.click(); await snap('custom')
                await pg.locator('.award-btn').first.click(); await snap('snack', 600)
                await pg.wait_for_timeout(6000); await snap('after')
                await pg.click('#resultsBtn'); await snap('standings'); await pg.click('#resultsBack')
                await pg.locator('.team').first.click(); await snap('team-actions'); await pg.keyboard.press('Escape')
                await pg.click('#menuBtn'); await snap('menu')
                await pg.locator('.mitem', has_text='Quiz bearbeiten').click(); await snap('editor')
                await pg.locator('#drawerBody .qcat').nth(0).locator('.qsum').nth(0).click(); await snap('editor-item')
                await pg.click('#drawerBack'); await pg.locator('.mitem', has_text='Teams & Punkte').click(); await snap('teams')
                await pg.click('#drawerBack'); await pg.locator('.mitem', has_text='Spielregeln').click(); await snap('jokers')
                await pg.click('#drawerBack'); await pg.locator('.mitem', has_text='Meine Quizze').click(); await snap('quizzes')
                await pg.click('#drawerClose'); await pg.wait_for_timeout(500)
                await pg.click('#menuBtn'); await pg.locator('.mitem', has_text='Lehrerschlüssel').click(); await snap('key'); await pg.keyboard.press('Escape')
                await pg.evaluate('__cq.game.teams[0].adjust=50000; __cq.game.decidedShown=false')
                await (await open_q(2)).click(); await pg.wait_for_timeout(900)
                if await pg.locator('#jokerReveal.visible').count(): await pg.locator('#jokerReveal').click()
                await pg.click('#revealBtn'); await pg.wait_for_timeout(700); await pg.locator('.achip.neutral').first.click(); await snap('decided', 4000)
                await pg.locator('#modalBox .btn', has_text='Zur Siegerehrung').click(); await snap('ceremony', 3000)
                await ctx.close()
            await b.close()
    finally:
        srv.terminate()
    json.dump(result, open(out, 'w'))
    print('states', len(result), 'elements', sum(len(v) for v in result.values()))
    if len(sys.argv) > 2: compare(json.load(open(sys.argv[2])), result)

def compare(a, b):
    n = 0
    for state in a:
        if state not in b: print('missing state', state); n += 1; continue
        da, db = dict((p, v) for p, v in a[state]), dict((p, v) for p, v in b[state])
        if set(da) != set(db): print(state, 'element sets differ', len(da), len(db)); n += 1
        for path in da:
            if path in db and da[path] != db[path]:
                n += 1
                if n <= 60: print(state, path, [(PROPS[i], x, y) for i, (x, y) in enumerate(zip(da[path], db[path])) if x != y])
    print('differences:', n)
asyncio.run(main())
