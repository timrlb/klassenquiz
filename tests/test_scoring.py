import asyncio
from playwright.async_api import async_playwright
from _common import URL, SHOTS, CHROME
SH = SHOTS + 'scoring_'
errors = []
async def _started(pg):
    await pg.wait_for_function('document.body.classList.contains("ready")')
    if await pg.evaluate("window.__cq && !__cq.game.started && (__cq.startGame(), true)"):
        await pg.wait_for_timeout(4300)

async def settle(pg, ms=150): await pg.wait_for_timeout(ms)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width':1366,'height':1024}, locale='de-DE')
        pg = await ctx.new_page()
        pg.on('console', lambda m: errors.append((m.type, m.text)) if m.type in ('error','warning') and '404' not in m.text else None)
        pg.on('pageerror', lambda e: errors.append(('pageerror', str(e))))
        await pg.goto(URL); await _started(pg)
        await settle(pg, 1500); await pg.screenshot(path=SH+'01_board.png')
        jk = await pg.evaluate('(()=>{const ids=__cq.quiz.categories.map(c=>c.items.map(i=>i.id));const out=[];ids.forEach((c,ci)=>c.forEach((id,ri)=>{if(__cq.game.jokers.includes(id))out.push(ri*ids.length+ci)}));return out})()')
        normal = [i for i in range(30) if i not in jk]
        tiles = pg.locator('.tile')
        await tiles.nth(normal[0]).click(); await settle(pg, 900); await pg.screenshot(path=SH+'02_front.png')
        await pg.click('#revealBtn'); await settle(pg, 1100); await pg.screenshot(path=SH+'03_back.png')
        await pg.locator('.award-btn').first.click(); await settle(pg, 450); await pg.screenshot(path=SH+'04_fly.png')
        await settle(pg, 1500); await pg.screenshot(path=SH+'05_after.png')
        print('scores', await pg.evaluate('__cq.game.teams.map(t=>__cq.teamScore(t))'), 'turn is team2:', await pg.evaluate('__cq.game.turn===__cq.game.teams[1].id'))
        # second award to team 2 via main button -> tie, then team 1 none
        await tiles.nth(normal[1]).click(); await settle(pg, 700); await pg.click('#revealBtn'); await settle(pg, 900)
        await pg.locator('.achip.neutral').last.click(); await settle(pg, 300); await pg.screenshot(path=SH+'06_custom.png')
        await pg.locator('#customAward .btn').nth(1).click(); await settle(pg, 2200)
        print('after split', await pg.evaluate('__cq.game.teams.map(t=>__cq.teamScore(t))'))
        await pg.screenshot(path=SH+'07_split_tile.png')
        # joker
        await tiles.nth(jk[0]).click(); await settle(pg, 900); await pg.screenshot(path=SH+'08_joker.png'); await settle(pg, 1600)
        await pg.click('#revealBtn'); await settle(pg, 900); await pg.locator('.award-btn').first.click(); await settle(pg, 500); await pg.screenshot(path=SH+'09_joker_fly.png'); await settle(pg, 1200)
        await pg.screenshot(path=SH+'10_lead.png')
        print('after joker', await pg.evaluate('__cq.game.teams.map(t=>__cq.teamScore(t))'))
        # make first unplayed question MC via editor, second TF
        await pg.click('#menuBtn'); await settle(pg, 500); await pg.screenshot(path=SH+'11_menu.png')
        await pg.locator('.mitem', has_text='Quiz bearbeiten').click(); await settle(pg, 500)
        await pg.locator('#drawerBody .qcat').nth(5).locator('.qsum').nth(2).click(); await settle(pg, 300)
        await pg.locator('.qedit .segbtn', has_text='Multiple Choice').click(); await settle(pg, 300)
        await pg.locator('.qedit textarea').first.fill('Wie viele Raumschiffe landen in „Arrival“?')
        opts = pg.locator('.mcopt .inp')
        for i,v in enumerate(['Sechs','Zwölf','Zwanzig','Drei']): await opts.nth(i).fill(v)
        await pg.locator('.okbtn').nth(1).click(); await settle(pg, 200)
        await pg.screenshot(path=SH+'12_editor_mc.png')
        await pg.locator('.qedit .btn.primary').click(); await settle(pg, 300)
        await pg.locator('.qedit .segbtn', has_text='Wahr/Falsch').click(); await settle(pg, 300)
        await pg.locator('.qedit textarea').first.fill('Louise Banks ist Physikerin.')
        await pg.locator('.qedit .seg:not(.typebar) .segbtn', has_text='Falsch').click(); await settle(pg, 200)
        await pg.locator('.qedit textarea').nth(1).fill('Sie ist Linguistin; Ian Donnelly ist Physiker.')
        await pg.screenshot(path=SH+'13_editor_tf.png')
        await pg.click('#drawerClose'); await settle(pg, 500)
        mcIdx = 2*6+5; tfIdx = 3*6+5
        if mcIdx in jk: print('mc tile is joker')
        await tiles.nth(mcIdx).click(); await settle(pg, 2600 if mcIdx in jk else 900); await pg.screenshot(path=SH+'14_mc_front.png')
        await pg.click('#revealBtn'); await settle(pg, 1000); await pg.screenshot(path=SH+'15_mc_back.png')
        await pg.locator('.award-btn').first.click(); await settle(pg, 1800)
        await tiles.nth(tfIdx).click(); await settle(pg, 2600 if tfIdx in jk else 900); await pg.screenshot(path=SH+'16_tf_front.png')
        await pg.click('#revealBtn'); await settle(pg, 1000); await pg.screenshot(path=SH+'17_tf_back.png')
        await pg.keyboard.press('Escape'); await settle(pg, 300)
        # countdown
        await pg.evaluate('__cq.settings.timer=15'); 
        await tiles.nth(normal[5]).click(); await settle(pg, 4000); await pg.screenshot(path=SH+'18_timer.png')
        await settle(pg, 7500); await pg.screenshot(path=SH+'19_timer_warn.png'); await settle(pg, 4000); await pg.screenshot(path=SH+'20_timer_over.png')
        await pg.keyboard.press('Escape'); await pg.evaluate('__cq.settings.timer=0')
        # teams page and team action
        await pg.locator('.team').nth(1).click(); await settle(pg, 400); await pg.screenshot(path=SH+'21_team_actions.png')
        await pg.locator('#modalBox .btn', has_text='Ist jetzt dran').click(); await settle(pg, 500)
        print('turn now team2', await pg.evaluate('__cq.game.turn===__cq.game.teams[1].id'))
        await pg.click('#menuBtn'); await settle(pg, 400); await pg.locator('.mitem', has_text='Teams & Punkte').click(); await settle(pg, 400)
        await pg.screenshot(path=SH+'22_teams_page.png')
        await pg.click('#drawerClose'); await settle(pg, 400)
        # play out
        n = await tiles.count()
        for i in range(n):
            cls = await tiles.nth(i).get_attribute('class')
            if 'used' in cls: continue
            await tiles.nth(i).click(); await settle(pg, 80)
            if await pg.locator('#jokerReveal.visible').count(): await pg.locator('#jokerReveal').click(); await settle(pg, 80)
            await pg.click('#revealBtn'); await settle(pg, 60)
            await pg.locator('.award-btn').first.click(); await settle(pg, 80)
        await settle(pg, 2600); await pg.screenshot(path=SH+'23_podium_mid.png')
        await settle(pg, 2500); await pg.screenshot(path=SH+'24_podium.png')
        print('complete', await pg.evaluate('__cq.isComplete()'), await pg.evaluate('__cq.game.teams.map(t=>__cq.teamScore(t))'))
        # reload persistence
        await pg.reload(); await _started(pg); await settle(pg, 1200)
        print('after reload', await pg.evaluate('[__cq.game.teams.map(t=>__cq.teamScore(t)), __cq.quiz.categories[5].items[2].type, __cq.quiz.categories[5].items[3].tf]'))
        await pg.screenshot(path=SH+'25_board_done.png')
        print('errors', errors)
        await b.close()
asyncio.run(main())
