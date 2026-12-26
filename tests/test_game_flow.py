import asyncio, json
from playwright.async_api import async_playwright
from _common import URL, SHOTS, CHROME, check, start_game, open_tile, idle, reveal
SH = SHOTS + 'game_flow_'
errors = []
async def _started(pg): await start_game(pg)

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
        await settle(pg, 300); await pg.screenshot(path=SH+'01_board.png')
        # three teams for a nicer test
        await pg.click('#menuBtn'); await settle(pg, 400); await pg.locator('.mitem', has_text='Teams & Punkte').click(); await settle(pg, 400)
        await pg.locator('#drawerBody .addbtn').first.click(); await settle(pg, 300)
        await pg.click('#drawerClose'); await settle(pg, 500)
        jk = await pg.evaluate('(()=>{const ids=__cq.quiz.categories.map(c=>c.items.map(i=>i.id));const out=[];ids.forEach((c,ci)=>c.forEach((id,ri)=>{if(__cq.game.jokers.includes(id))out.push(ri*ids.length+ci)}));return out})()')
        print('teams', await pg.evaluate('__cq.game.teams.length'), 'jokers', jk)
        check(errors, 'third team added', await pg.evaluate('__cq.game.teams.length') == 3)
        normal = [i for i in range(30) if i not in jk]
        tiles = pg.locator('.tile')
        await settle(pg, 600); await pg.screenshot(path=SH+'02_board3.png')
        # front & back spacing
        await open_tile(pg, tiles.nth(normal[0])); await pg.screenshot(path=SH+'03_front.png')
        await reveal(pg); await settle(pg, 1100); await pg.screenshot(path=SH+'04_back.png')
        turn0 = await pg.evaluate('__cq.game.turn'); s0 = await scores(pg)
        # the undo bar stays 5 s: tap it straight away (a screenshot first made this fail on a busy machine)
        await pg.locator('.award-btn').first.click(); await pg.wait_for_selector('#snack.show', timeout=3000)
        check(errors, 'undo bar appears', await pg.locator('#snack.show').count() == 1, await pg.inner_text('#snackText'))
        await pg.click('#snackUndo'); await idle(pg)
        check(errors, 'undo restores the scores', await scores(pg) == s0, await scores(pg), 'was', s0)
        check(errors, 'undo restores the turn', await pg.evaluate('__cq.game.turn') == turn0)
        check(errors, 'undo reopens the answer side', await pg.locator('#quizOverlay.active').count() == 1 and await pg.locator('#qcard.flipped').count() == 1)
        check(errors, 'undo removes the played entry', await pg.evaluate('Object.keys(__cq.game.played).length') == 0)
        await pg.screenshot(path=SH+'06_after_undo.png')
        # give to another team via chip
        await pg.locator('.achip:not(.neutral)').first.click(); await idle(pg)
        s1 = await scores(pg); e1 = await pg.evaluate('Object.values(__cq.game.played)[0]')
        ti = await pg.evaluate('id=>__cq.game.teams.findIndex(t=>t.id===id)', turn0)
        pts0 = await pg.evaluate(f'__cq.quiz.points[{normal[0] // 6}]')
        check(errors, 'chip gives the full value to another team', sum(s1) == pts0 and s1[ti] == 0 and max(s1) == pts0, s1)
        check(errors, 'entry remembers whose turn it was', e1.get('turn') == turn0, e1)
        await pg.screenshot(path=SH+'07_board_after.png')
        # MC question look
        await pg.evaluate('''(()=>{const it=__cq.quiz.categories[1].items[0];it.type='mc';it.q='Welches Verkehrsmittel fährt auf Schienen?';it.opts=[{t:'Bus',ok:false},{t:'Straßenbahn',ok:true},{t:'Fähre',ok:false},{t:'Fahrrad',ok:false}];})()''')
        idx = 1
        if idx in jk: print('mc tile is joker')
        await open_tile(pg, tiles.nth(idx)); await pg.screenshot(path=SH+'08_mc_front.png')
        await settle(pg, 300); await reveal(pg); await settle(pg, 1100); await pg.screenshot(path=SH+'09_mc_back.png')
        await pg.locator('.award-btn').first.click(); await idle(pg)
        # play a few with timing for stats
        # (power-up moments are tested in test_powerups; here they would only make the test wait)
        await pg.evaluate('__cq.settings.powerUps = false')
        for k, i in enumerate(normal[2:9]):
            if await pg.locator('.tile').nth(i).get_attribute('class') and 'used' in await pg.locator('.tile').nth(i).get_attribute('class'): continue
            await open_tile(pg, tiles.nth(i)); await settle(pg, 2100 if k == 0 else 200)   # only answer times of 2 s and more count for "fast answer"
            await reveal(pg); await settle(pg, 400)
            # mostly the same team -> streak
            if k % 3 == 2: await pg.locator('.achip:not(.neutral)').first.click()
            else: await pg.locator('.award-btn').first.click()
            await idle(pg)
            if await pg.locator('#modal.open').count():
                print('decided modal appeared early'); await pg.screenshot(path=SH+'10_decided_early.png'); await pg.locator('#modalBox .btn').first.click(); await settle(pg, 300)
        print('scores mid', await scores(pg))
        await pg.evaluate('__cq.settings.powerUps = true')
        # trophy -> standings with End game
        await pg.click('#resultsBtn'); await settle(pg, 900); await pg.screenshot(path=SH+'11_standings.png')
        check(errors, 'standings: "end game" visible, "new game" hidden', [await pg.locator('#resultsEnd:not(.hidden)').count(), await pg.locator('#resultsNewGame.hidden').count()] == [1, 1])
        await pg.click('#resultsBack'); await settle(pg, 400)
        # decided: make team 1 unreachable
        await pg.evaluate('''(()=>{const g=__cq.game; g.teams[0].adjust=50000; g.decidedShown=false;})()''')
        i = None
        for cand in normal:
            if 'used' not in (await tiles.nth(cand).get_attribute('class')): i = cand; break
        await open_tile(pg, tiles.nth(i)); await reveal(pg); await settle(pg, 700)
        await pg.locator('.achip.neutral').first.click(); await idle(pg)
        print('modal before 2.6s?', await pg.locator('#modal.open').count())
        await settle(pg, 400); await pg.screenshot(path=SH+'12_decided.png')
        check(errors, 'decided message appears', await pg.locator('#modal.open').count() == 1)
        await pg.locator('#modalBox .btn', has_text='Weiterspielen').click(); await settle(pg, 500)
        check(errors, 'decided message is remembered', await pg.evaluate('__cq.game.decidedShown'))
        await pg.evaluate('__cq.game.teams[0].adjust=0')
        # end game via trophy
        await pg.click('#resultsBtn'); await settle(pg, 700)
        await pg.click('#resultsEnd'); await settle(pg, 1600); await pg.screenshot(path=SH+'13_ceremony_mid.png')
        await idle(pg); await pg.screenshot(path=SH+'14_ceremony.png')
        print('stats', [await x.inner_text() for x in await pg.locator('.stat').all()])
        check(errors, 'game ended with highlights', await pg.evaluate('__cq.game.ended') and await pg.locator('.stat').count() >= 1)
        await pg.click('#resultsBack'); await settle(pg, 400)
        await pg.click('#resultsBtn'); await settle(pg, 600)
        check(errors, 'trophy reopens the final score', (await pg.inner_text('#resultsKicker')).lower() == 'endstand', await pg.inner_text('#resultsKicker'))
        # new game with roulette
        await pg.click('#resultsNewGame'); await settle(pg, 400); await pg.locator('#modalBox .btn.primary').click()
        await settle(pg, 600); await pg.screenshot(path=SH+'15_roulette.png')
        await idle(pg); await pg.screenshot(path=SH+'16_roulette_done.png')
        check(errors, 'new game starts empty', await pg.evaluate('[Object.keys(__cq.game.played).length, __cq.game.teams.map(t=>__cq.teamScore(t))]') == [0, [0, 0, 0]])
        check(errors, 'new game waits on the start screen', await pg.evaluate('__cq.game.started') is False and await pg.locator('.startbtn').count() == 1)
        # random start distribution
        firsts = await pg.evaluate('''(()=>{const c={};for(let i=0;i<300;i++){const ids=__cq.game.teams.map(t=>t.id);const r=ids[Math.floor(Math.random()*ids.length)];c[r]=(c[r]||0)+1}return Object.values(c)})()''')
        print('random check', firsts)
        # editor live summary
        await pg.click('#menuBtn'); await settle(pg, 400); await pg.locator('.mitem', has_text='Quiz bearbeiten').click(); await settle(pg, 500)
        await pg.locator('#drawerBody .qcat').nth(0).locator('.qsum').nth(0).click(); await settle(pg, 300)
        await pg.locator('.qedit .qe-type-sel').select_option('mc'); await settle(pg, 300)
        check(errors, 'editor warns while the MC answer is missing', await pg.locator('#drawerBody .qitem.open .warnflag').count() == 1)
        opts = pg.locator('.mcopt .inp')
        for k2, v in enumerate(['A1','B1','C1','D1']): await opts.nth(k2).fill(v)
        await pg.locator('.okbtn').nth(2).click(); await settle(pg, 400)
        check(errors, 'warning gone after marking the answer', [await pg.locator('#drawerBody .qitem.open .warnflag').count(), await pg.locator('#drawerBody .qitem.open .qtype').count()] == [0, 1])
        await pg.screenshot(path=SH+'17_editor.png')
        await pg.click('#drawerClose'); await settle(pg, 400)
        # reload persistence of new fields
        await pg.reload(); await _started(pg); await settle(pg, 900)
        check(errors, 'fresh game survives a reload', await pg.evaluate('[__cq.game.ended, __cq.game.decidedShown, Object.keys(__cq.game.played).length]') == [False, False, 0])
        print('errors', errors)
        # phone FR
        # (new device, new jokers: the field can be a joker here, open_tile waits for its big moment)
        ctx2 = await b.new_context(viewport={'width':390,'height':844}, locale='fr-FR', device_scale_factor=2)
        p2 = await ctx2.new_page(); p2.on('pageerror', lambda e: errors.append(('pageerror2', str(e))))
        await p2.goto(URL); await _started(p2); await settle(p2, 1200)
        await open_tile(p2, p2.locator('.tile').nth(normal[0])); await p2.screenshot(path=SH+'18_phone_front.png')
        await reveal(p2); await settle(p2, 1000); await idle(p2); await p2.screenshot(path=SH+'19_phone_back.png')
        await p2.locator('.award-btn').first.click(); await settle(p2, 700); await p2.screenshot(path=SH+'20_phone_snack.png')
        await settle(p2, 1500); await p2.click('#resultsBtn'); await settle(p2, 800); await p2.screenshot(path=SH+'21_phone_standings.png')
        print('errors', errors)
        await b.close()
asyncio.run(main())
