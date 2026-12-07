import asyncio, json
from playwright.async_api import async_playwright
from _common import URL, SHOTS, CHROME
SH = SHOTS + 'game_flow_'
errors = []
async def _started(pg):
    await pg.wait_for_function('document.body.classList.contains("ready")')
    if await pg.evaluate("window.__cq && !__cq.game.started && (__cq.startGame(), true)"):
        await pg.wait_for_timeout(4300)

async def settle(pg, ms=150): await pg.wait_for_timeout(ms)
async def scores(pg): return await pg.evaluate('__cq.game.teams.map(t=>__cq.teamScore(t))')
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
        ctx = await b.new_context(viewport={'width':1366,'height':1024}, locale='de-DE')
        pg = await ctx.new_page()
        pg.on('console', lambda m: errors.append((m.type, m.text)) if m.type in ('error','warning') and '404' not in m.text else None)
        pg.on('pageerror', lambda e: errors.append(('pageerror', str(e))))
        await pg.goto(URL); await _started(pg)
        await settle(pg, 1600); await pg.screenshot(path=SH+'01_board.png')
        # three teams for a nicer test
        await pg.click('#menuBtn'); await settle(pg, 400); await pg.locator('.mitem', has_text='Teams & Punkte').click(); await settle(pg, 400)
        await pg.locator('#drawerBody .addbtn').first.click(); await settle(pg, 300)
        await pg.click('#drawerClose'); await settle(pg, 500)
        jk = await pg.evaluate('(()=>{const ids=__cq.quiz.categories.map(c=>c.items.map(i=>i.id));const out=[];ids.forEach((c,ci)=>c.forEach((id,ri)=>{if(__cq.game.jokers.includes(id))out.push(ri*ids.length+ci)}));return out})()')
        print('teams', await pg.evaluate('__cq.game.teams.length'), 'jokers', jk)
        normal = [i for i in range(30) if i not in jk]
        tiles = pg.locator('.tile')
        await settle(pg, 600); await pg.screenshot(path=SH+'02_board3.png')
        # front & back spacing
        await tiles.nth(normal[0]).click(); await settle(pg, 1300); await pg.screenshot(path=SH+'03_front.png')
        await pg.click('#revealBtn'); await settle(pg, 1100); await pg.screenshot(path=SH+'04_back.png')
        turn0 = await pg.evaluate('__cq.game.turn'); s0 = await scores(pg)
        await pg.locator('.award-btn').first.click(); await settle(pg, 600); await pg.screenshot(path=SH+'05_snack.png')
        print('snack visible', await pg.locator('#snack.show').count(), await pg.inner_text('#snackText'))
        await pg.click('#snackUndo'); await settle(pg, 900)
        print('after undo: scores', await scores(pg), 'was', s0, 'turn restored', await pg.evaluate('__cq.game.turn') == turn0,
              'overlay open', await pg.locator('#quizOverlay.active').count(), 'flipped', await pg.locator('#qcard.flipped').count(),
              'played', await pg.evaluate('Object.keys(__cq.game.played).length'))
        await pg.screenshot(path=SH+'06_after_undo.png')
        # give to another team via chip
        await pg.locator('.achip:not(.neutral)').first.click(); await settle(pg, 2200)
        print('chip award', await scores(pg), 'entry', await pg.evaluate('JSON.stringify(Object.values(__cq.game.played)[0])'))
        await pg.screenshot(path=SH+'07_board_after.png')
        # MC question look
        await pg.evaluate('''(()=>{const it=__cq.quiz.categories[1].items[0];it.type='mc';it.q='Welches Verkehrsmittel fährt auf Schienen?';it.opts=[{t:'Bus',ok:false},{t:'Straßenbahn',ok:true},{t:'Fähre',ok:false},{t:'Fahrrad',ok:false}];})()''')
        idx = 1
        if idx in jk: print('mc tile is joker')
        await tiles.nth(idx).click(); await settle(pg, 2600 if idx in jk else 1200); await pg.screenshot(path=SH+'08_mc_front.png')
        await settle(pg, 300); await pg.click('#revealBtn'); await settle(pg, 1100); await pg.screenshot(path=SH+'09_mc_back.png')
        await pg.locator('.award-btn').first.click(); await settle(pg, 2200)
        # play a few with timing for stats
        for k, i in enumerate(normal[2:9]):
            if await pg.locator('.tile').nth(i).get_attribute('class') and 'used' in await pg.locator('.tile').nth(i).get_attribute('class'): continue
            await tiles.nth(i).click(); await settle(pg, 1200 + 500*k)
            await pg.click('#revealBtn'); await settle(pg, 400)
            # mostly the same team -> streak
            if k % 3 == 2: await pg.locator('.achip:not(.neutral)').first.click()
            else: await pg.locator('.award-btn').first.click()
            await settle(pg, 2700)
            if await pg.locator('#modal.open').count():
                print('decided modal appeared early'); await pg.screenshot(path=SH+'10_decided_early.png'); await pg.locator('#modalBox .btn').first.click(); await settle(pg, 300)
        print('scores mid', await scores(pg))
        # trophy -> standings with End game
        await pg.click('#resultsBtn'); await settle(pg, 900); await pg.screenshot(path=SH+'11_standings.png')
        print('end visible', await pg.locator('#resultsEnd:not(.hidden)').count(), 'newgame hidden', await pg.locator('#resultsNewGame.hidden').count())
        await pg.click('#resultsBack'); await settle(pg, 400)
        # decided: make team 1 unreachable
        await pg.evaluate('''(()=>{const g=__cq.game; g.teams[0].adjust=50000; g.decidedShown=false;})()''')
        i = None
        for cand in normal:
            if 'used' not in (await tiles.nth(cand).get_attribute('class')): i = cand; break
        await tiles.nth(i).click(); await settle(pg, 900); await pg.click('#revealBtn'); await settle(pg, 700)
        await pg.locator('.achip.neutral').first.click(); await settle(pg, 1500)
        print('modal before 2.6s?', await pg.locator('#modal.open').count())
        await settle(pg, 1400); await pg.screenshot(path=SH+'12_decided.png')
        print('decided modal', await pg.locator('#modal.open').count(), await pg.inner_text('#modalBox') if await pg.locator('#modal.open').count() else '')
        await pg.locator('#modalBox .btn', has_text='Weiterspielen').click(); await settle(pg, 500)
        print('decidedShown', await pg.evaluate('__cq.game.decidedShown'))
        await pg.evaluate('__cq.game.teams[0].adjust=0')
        # end game via trophy
        await pg.click('#resultsBtn'); await settle(pg, 700)
        await pg.click('#resultsEnd'); await settle(pg, 1600); await pg.screenshot(path=SH+'13_ceremony_mid.png')
        await settle(pg, 3800); await pg.screenshot(path=SH+'14_ceremony.png')
        print('ended', await pg.evaluate('__cq.game.ended'), 'stats', await pg.locator('.stat').count(), [await x.inner_text() for x in await pg.locator('.stat').all()])
        await pg.click('#resultsBack'); await settle(pg, 400)
        await pg.click('#resultsBtn'); await settle(pg, 600)
        print('reopen still ceremony', await pg.inner_text('#resultsKicker'))
        # new game with roulette
        await pg.click('#resultsNewGame'); await settle(pg, 400); await pg.locator('#modalBox .btn.primary').click()
        await settle(pg, 1500); await pg.screenshot(path=SH+'15_roulette.png')
        await settle(pg, 2600); await pg.screenshot(path=SH+'16_roulette_done.png')
        print('toast', await pg.inner_text('#toast'), 'played', await pg.evaluate('Object.keys(__cq.game.played).length'), 'active cards', await pg.locator('.team.active').count(), 'pick', await pg.locator('.team.pick').count())
        # random start distribution
        firsts = await pg.evaluate('''(()=>{const c={};for(let i=0;i<300;i++){const ids=__cq.game.teams.map(t=>t.id);const r=ids[Math.floor(Math.random()*ids.length)];c[r]=(c[r]||0)+1}return Object.values(c)})()''')
        print('random check', firsts)
        # editor live summary
        await pg.click('#menuBtn'); await settle(pg, 400); await pg.locator('.mitem', has_text='Quiz bearbeiten').click(); await settle(pg, 500)
        await pg.locator('#drawerBody .qcat').nth(0).locator('.qsum').nth(0).click(); await settle(pg, 300)
        await pg.locator('.qedit .segbtn', has_text='Multiple Choice').click(); await settle(pg, 300)
        print('warn while editing', await pg.locator('#drawerBody .qitem.open .warnflag').count())
        opts = pg.locator('.mcopt .inp')
        for k2, v in enumerate(['A1','B1','C1','D1']): await opts.nth(k2).fill(v)
        await pg.locator('.okbtn').nth(2).click(); await settle(pg, 400)
        print('warn after marking correct', await pg.locator('#drawerBody .qitem.open .warnflag').count(), 'badge', await pg.locator('#drawerBody .qitem.open .qtype').count())
        await pg.screenshot(path=SH+'17_editor.png')
        await pg.click('#drawerClose'); await settle(pg, 400)
        # reload persistence of new fields
        await pg.reload(); await _started(pg); await settle(pg, 900)
        print('reload ok', await pg.evaluate('JSON.stringify({ended:__cq.game.ended, ds:__cq.game.decidedShown, n:Object.keys(__cq.game.played).length})'))
        print('errors', errors)
        # phone FR
        ctx2 = await b.new_context(viewport={'width':390,'height':844}, locale='fr-FR', device_scale_factor=2)
        p2 = await ctx2.new_page(); p2.on('pageerror', lambda e: errors.append(('pageerror2', str(e))))
        await p2.goto(URL); await _started(p2); await settle(p2, 1200)
        await p2.locator('.tile').nth(normal[0]).click(); await settle(p2, 1000); await p2.screenshot(path=SH+'18_phone_front.png')
        await p2.click('#revealBtn'); await settle(p2, 1000); await p2.screenshot(path=SH+'19_phone_back.png')
        await p2.locator('.award-btn').first.click(); await settle(p2, 700); await p2.screenshot(path=SH+'20_phone_snack.png')
        await settle(p2, 1500); await p2.click('#resultsBtn'); await settle(p2, 800); await p2.screenshot(path=SH+'21_phone_standings.png')
        print('errors', errors)
        await b.close()
asyncio.run(main())
