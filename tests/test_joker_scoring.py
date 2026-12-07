import asyncio
from playwright.async_api import async_playwright
from _common import URL, SHOTS, CHROME, check
SH = SHOTS + 'joker_scoring_'
errors = []
async def _started(pg):
    await pg.wait_for_function('document.body.classList.contains("ready")')
    if await pg.evaluate("window.__cq && !__cq.game.started && (__cq.startGame(), true)"):
        await pg.wait_for_timeout(4300)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width':1366,'height':1024})
        pg = await ctx.new_page()
        pg.on('pageerror', lambda e: errors.append(('pageerror', str(e))))
        await pg.goto(URL); await _started(pg); await pg.wait_for_timeout(1500)
        tiles = pg.locator('.tile')
        info = await pg.evaluate('(()=>{const q=__cq.quiz,ids=q.categories.map(c=>c.items.map(i=>i.id)),cols=ids.length;const out=[];ids.forEach((c,ci)=>c.forEach((id,ri)=>{if(__cq.game.jokers.includes(id))out.push([ri*cols+ci,q.points[ri],id])}));return out})()')
        print('jokers (tile, pts)', [(a,b_) for a,b_,_ in info])
        idx, pts, jid = info[0]
        await tiles.nth(idx).click(); await pg.wait_for_timeout(3200)
        await pg.screenshot(path=SH+'20_joker_card.png')
        await pg.click('#revealBtn'); await pg.wait_for_timeout(600)
        await pg.locator('.award-btn').first.click(); await pg.wait_for_timeout(2500)
        s1 = await pg.evaluate('__cq.game.teams.map(t=>__cq.teamScore(t))')
        check(errors, 'joker doubles the points', sorted(s1) == [0, pts * 2], s1, 'expected', pts * 2)
        # switch off
        await pg.click('#menuBtn'); await pg.wait_for_timeout(400)
        await pg.locator('.mitem', has_text='Spielmodus & Joker').click(); await pg.wait_for_timeout(350)
        await pg.locator('#drawerBody .mitem.pu', has_text='Joker').click(); await pg.wait_for_timeout(400)
        check(errors, 'switching off keeps only the played joker', await pg.evaluate('__cq.game.jokers') == [jid], await pg.evaluate('__cq.game.jokers'))
        check(errors, 'switching off keeps the points', await pg.evaluate('__cq.game.teams.map(t=>__cq.teamScore(t))') == s1)
        await pg.click('#drawerClose'); await pg.wait_for_timeout(500)
        # open another former joker tile (unplayed) -> no joker reveal
        if len(info) > 1:
            await tiles.nth(info[1][0]).click(); await pg.wait_for_timeout(1500)
            check(errors, 'former joker: no notice, no reveal', await pg.evaluate('[!document.getElementById("jokerNotice").classList.contains("hidden"), document.getElementById("jokerReveal").classList.contains("visible")]') == [False, False])
            await pg.click('#revealBtn'); await pg.wait_for_timeout(500)
            await pg.locator('.award-btn').first.click(); await pg.wait_for_timeout(2500)
            s2 = await pg.evaluate('__cq.game.teams.map(t=>__cq.teamScore(t))')
            check(errors, 'former joker counts single', sum(s2) == sum(s1) + info[1][1], s2, 'expected +', info[1][1])
        # correction of the played joker while off: value still doubled
        await tiles.nth(idx).click(); await pg.wait_for_timeout(1500)
        check(errors, 'played joker keeps its notice while off', await pg.evaluate('!document.getElementById("jokerNotice").classList.contains("hidden")'), await pg.locator('#jokerNotice').inner_text())
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(600)
        # reset game with jokers off
        await pg.click('#menuBtn'); await pg.wait_for_timeout(400)
        await pg.locator('.newgame-btn').click(); await pg.wait_for_timeout(300)
        await pg.locator('#modalBox .btn.primary').click(); await pg.wait_for_timeout(600)
        check(errors, 'reset with jokers off: no jokers, zero points', await pg.evaluate('[__cq.game.jokers.length, __cq.game.teams.map(t=>__cq.teamScore(t))]') == [0, [0, 0]])
        await pg.click('#menuBtn'); await pg.wait_for_timeout(400)
        await pg.locator('.mitem', has_text='Spielmodus & Joker').click(); await pg.wait_for_timeout(350)
        await pg.locator('#drawerBody .mitem.pu', has_text='Joker').click(); await pg.wait_for_timeout(400)
        check(errors, 'switching on before the first answer deals all 5', await pg.evaluate('__cq.game.jokers.length') == 5)
        print('errors', errors)
        await b.close()
asyncio.run(main())
