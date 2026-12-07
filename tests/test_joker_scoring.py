import asyncio
from playwright.async_api import async_playwright
from _common import URL, SHOTS, CHROME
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
        print('score after joker', s1, 'expected', pts*2)
        # switch off
        await pg.click('#menuBtn'); await pg.wait_for_timeout(400)
        await pg.locator('.mitem', has_text='Joker & Power-Ups').click(); await pg.wait_for_timeout(350)
        await pg.locator('#drawerBody .mitem.pu', has_text='Joker').click(); await pg.wait_for_timeout(400)
        print('off: jokers', await pg.evaluate('__cq.game.jokers'), 'played kept', await pg.evaluate(f'__cq.game.jokers.includes("{jid}")'), 'scores', await pg.evaluate('__cq.game.teams.map(t=>__cq.teamScore(t))'))
        await pg.click('#drawerClose'); await pg.wait_for_timeout(500)
        # open another former joker tile (unplayed) -> no joker reveal
        if len(info) > 1:
            await tiles.nth(info[1][0]).click(); await pg.wait_for_timeout(1500)
            print('former joker shows notice', await pg.evaluate('!document.getElementById("jokerNotice").classList.contains("hidden")'), 'reveal visible', await pg.evaluate('document.getElementById("jokerReveal").classList.contains("visible")'))
            await pg.click('#revealBtn'); await pg.wait_for_timeout(500)
            await pg.locator('.award-btn').first.click(); await pg.wait_for_timeout(2500)
            print('scores after normal', await pg.evaluate('__cq.game.teams.map(t=>__cq.teamScore(t))'), 'expected +', info[1][1])
        # correction of the played joker while off: value still doubled
        await tiles.nth(idx).click(); await pg.wait_for_timeout(1500)
        print('played joker notice while off', await pg.evaluate('!document.getElementById("jokerNotice").classList.contains("hidden")'), await pg.locator('#jokerNotice').inner_text())
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(600)
        # reset game with jokers off
        await pg.click('#menuBtn'); await pg.wait_for_timeout(400)
        await pg.locator('.newgame-btn').click(); await pg.wait_for_timeout(300)
        await pg.locator('#modalBox .btn.primary').click(); await pg.wait_for_timeout(600)
        print('reset off', await pg.evaluate('[__cq.game.jokers.length, __cq.game.teams.map(t=>__cq.teamScore(t))]'))
        await pg.click('#menuBtn'); await pg.wait_for_timeout(400)
        await pg.locator('.mitem', has_text='Joker & Power-Ups').click(); await pg.wait_for_timeout(350)
        await pg.locator('#drawerBody .mitem.pu', has_text='Joker').click(); await pg.wait_for_timeout(400)
        print('on again', await pg.evaluate('__cq.game.jokers.length'))
        print('errors', errors)
        await b.close()
asyncio.run(main())
