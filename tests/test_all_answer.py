"""'Alle Teams antworten': game mode page (menu and start card), tapping several teams, each gets the full value (jokers double for all), undo,
correction, turn order, saving, switching off, and highlights without 'Punkteklau' for these questions."""
import asyncio
from playwright.async_api import async_playwright
from _common import URL, SHOTS, CHROME, check, FRAME_JS, start_game, open_tile, idle, reveal
SH = SHOTS + 'all_answer_'
errors = []

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 1366, 'height': 1024}, locale='de-DE')
        pg = await ctx.new_page()
        pg.on('pageerror', lambda e: errors.append(('pageerror', str(e))))
        pg.on('console', lambda m: errors.append((m.type, m.text)) if m.type == 'error' and '404' not in m.text else None)
        wait = pg.wait_for_timeout
        scores = lambda: pg.evaluate('__cq.game.teams.map(t=>__cq.teamScore(t))')
        turn = lambda: pg.evaluate('__cq.game.teams.findIndex(t=>t.id===__cq.game.turn)')
        await pg.goto(URL); await pg.wait_for_function('document.body.classList.contains("ready")')
        await pg.evaluate('__cq.settings.timer=0')
        # three teams, then the switch in the menu
        await pg.click('#menuBtn'); await wait(400); await pg.locator('.mitem', has_text='Teams & Punkte').click(); await wait(400)
        await pg.locator('#drawerBody .addbtn').first.click(); await wait(300); await pg.click('#drawerBack'); await wait(400)
        # main menu: one row "Spielregeln" that tells the current mode
        row = pg.locator('.mitem', has_text='Spielregeln')
        check(errors, 'menu row shows mode and jokers, opens a page', await row.count() == 1 and 'Ein Team · ' in await row.inner_text() and 'Optionen an' in await row.inner_text() and await row.locator('.chev').count() == 1, await row.inner_text())
        await row.click(); await wait(400)
        cards = pg.locator('#drawerBody .mitem.mode')
        check(errors, 'two explained choices, "Ein Team ist dran" is the default (no "Standard" tag since Etappe 9)', await cards.count() == 2 and await cards.nth(0).get_attribute('aria-checked') == 'true'
              and 'Zettel' in await cards.nth(1).inner_text())
        await cards.nth(1).click(); await wait(400)
        check(errors, 'choosing "Alle Teams antworten" turns it on', await pg.evaluate('__cq.settings.allAnswer') is True and await cards.nth(1).get_attribute('aria-checked') == 'true' and await cards.nth(0).get_attribute('aria-checked') == 'false')
        await pg.screenshot(path=SH + '01_menu.png')
        await pg.click('#drawerClose'); await wait(500)
        check(errors, 'start card names the mode', 'Alle Teams antworten' in await pg.inner_text('.startmeta'), await pg.inner_text('.startmeta'))
        await pg.locator('.startlink', has_text='Spielregeln').click(); await wait(500)
        check(errors, 'start card link opens the mode page', await pg.inner_text('#drawerTitle') == 'Spielregeln' and await pg.locator('#drawerBody .mitem.mode').count() == 2)
        await pg.click('#drawerClose'); await wait(500)
        await start_game(pg)

        info = await pg.evaluate('(()=>{const q=__cq.quiz,cols=q.categories.length;const out=[];q.categories.forEach((c,ci)=>c.items.forEach((it,ri)=>out.push({i:ri*cols+ci,id:it.id,pts:q.points[ri],jk:__cq.game.jokers.includes(it.id)})));return out.sort((a,b)=>a.i-b.i)})()')
        normal = [x for x in info if not x['jk']]; joker = [x for x in info if x['jk']][0]
        tiles = pg.locator('.tile')
        t0 = await turn()

        async def open_answer(x):
            await open_tile(pg, tiles.nth(x['i']))
            if not await pg.locator('#qcard.flipped').count(): await reveal(pg); await wait(900)
        toggles = pg.locator('#awardBar .award-main.all .award-btn')
        confirm = pg.locator('#awardBar .achip.primary')

        # question 1: teams 1 and 3 are right
        x1 = normal[0]; await open_answer(x1)
        check(errors, 'answer side: hint, one toggle per team, confirm disabled', await pg.locator('.award-hint').count() == 1 and await toggles.count() == 3 and await confirm.is_disabled())
        await toggles.nth(0).click(); await toggles.nth(2).click(); await toggles.nth(1).click(); await toggles.nth(1).click(); await wait(200)
        check(errors, 'toggles show what is picked', await pg.locator('#awardBar .award-btn.picked').count() == 2 and await toggles.nth(1).get_attribute('aria-pressed') == 'false')
        await pg.screenshot(path=SH + '02_picked.png')
        await confirm.click(); await wait(700)
        check(errors, 'undo bar names the teams', (await pg.inner_text('#snackText')) == f"+{x1['pts']} für 2 Teams", await pg.inner_text('#snackText'))
        # shared field: a frame with one section per team, as long as its share of the points; three teams start at the left middle
        frames = await pg.evaluate('''async (id) => { const g = __cq.game, e = g.played[id], keep = JSON.stringify(e.alloc), t = g.teams.map(x => x.id), frame = ''' + FRAME_JS + ''';
          const get = async alloc => { e.alloc = alloc; __cq.render(); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); const el = document.querySelector('.tile[data-id="' + id + '"]'); return Object.assign(frame(el), { won: el.classList.contains('won'), num: getComputedStyle(el.querySelector('.tile-num')).color }); };
          const out = [await get({ [t[0]]: 300, [t[1]]: 300, [t[2]]: 300 }), await get({ [t[0]]: 100, [t[1]]: 500, [t[2]]: 200 }), await get({ [t[0]]: 100, [t[2]]: 400 })];
          e.alloc = JSON.parse(keep); __cq.render(); return out; }''', x1['id'])
        C = ['#f25c54', '#3b9bf5', '#4cb944']
        eq, une, two = frames
        left = eq['edges'].get('left', [])
        check(errors, 'shared field: frame in the team colours, light field, grey number', eq['won'] and set(eq['total']) == set(C) and not eq['num'].startswith('rgba(255, 255, 255'), eq)
        check(errors, 'three teams: equal sections, start at the left middle (gap there)', max(eq['total'].values()) - min(eq['total'].values()) < 3
              and len(left) == 2 and left[0][0] == C[2] and left[1][0] == C[0] and abs((left[0][2] + left[1][1]) / 2 - eq['h'] / 2) < 2, eq)
        sh = lambda f, c: f['total'].get(c, 0) / sum(f['total'].values())
        check(errors, 'three teams 100/500/200: sections follow the points', sh(une, C[1]) > sh(une, C[2]) > sh(une, C[0]) and 0.5 < sh(une, C[1]) < 0.66, {c: round(sh(une, c), 2) for c in C})
        check(errors, 'two teams 100/400: first on the left, sections follow the points', set(two['total']) == {C[0], C[2]} and 0.12 < sh(two, C[0]) < 0.28 and two['edges']['left'][0][0] == C[0], {c: round(sh(two, c), 2) for c in two['total']})
        await wait(1500)
        v = x1['pts']
        check(errors, 'each right team gets the full value', await scores() == [v, 0, v], await scores())
        check(errors, 'entry marked as "all answer"', await pg.evaluate(f'__cq.game.played["{x1["id"]}"].all === true'))
        check(errors, 'turn passes on as usual', await turn() == (t0 + 1) % 3)

        # undo, then only team 2
        x2 = normal[1]; await open_answer(x2)
        await toggles.nth(1).click(); await confirm.click(); await wait(600)
        await pg.click('#snackUndo'); await wait(900)
        check(errors, 'undo takes the points back and reopens the answer', await scores() == [v, 0, v] and await pg.locator('#qcard.flipped').count() == 1)
        check(errors, 'after undo nothing is picked', await pg.locator('#awardBar .award-btn.picked').count() == 0)
        await toggles.nth(1).click(); await confirm.click(); await idle(pg)
        v2 = x2['pts']
        check(errors, 'second question: only team 2', await scores() == [v, v2, v], await scores())

        # correction of question 1: team 2 was right as well
        await open_tile(pg, tiles.nth(x1['i']))
        if not await pg.locator('#qcard.flipped').count(): await reveal(pg); await wait(900)
        check(errors, 'correction starts with the earlier picks', [await toggles.nth(i).get_attribute('aria-pressed') for i in range(3)] == ['true', 'false', 'true'])
        await toggles.nth(1).click(); await confirm.click(); await idle(pg)
        check(errors, 'correction adds team 2', await scores() == [v, v2 + v, v], await scores())
        check(errors, 'corrected entry stays "all answer"', await pg.evaluate(f'__cq.game.played["{x1["id"]}"].all === true'))
        check(errors, 'correction does not move the turn', await turn() == (t0 + 2) % 3)

        # joker: double for every right team
        s = await scores(); await open_answer(joker)
        await toggles.nth(0).click(); await toggles.nth(1).click(); await confirm.click(); await idle(pg)
        jv = joker['pts'] * 2
        check(errors, 'joker doubles for every right team', await scores() == [s[0] + jv, s[1] + jv, s[2]], await scores(), 'joker', jv)
        # nobody right
        s = await scores(); await open_answer(normal[2])
        await pg.locator('#awardBar .achip.neutral').first.click(); await idle(pg)
        check(errors, '"Keine Punkte" gives nobody points', await scores() == s)
        check(errors, 'four questions: turn moved four times', await turn() == (t0 + 4) % 3)

        # saved and still on after a reload
        await pg.evaluate('__cq.flush()'); await wait(300)
        saved = await pg.evaluate('''new Promise(res => { const r = indexedDB.open('classroom-quiz'); r.onsuccess = () => { const g = r.result.transaction('kv').objectStore('kv').get('meta'); g.onsuccess = () => res(g.result); }; })''')
        check(errors, 'setting stored in meta', saved.get('allAnswer') is True, saved)
        s = await scores()
        await pg.reload(); await pg.wait_for_function('document.body.classList.contains("ready")'); await wait(600)
        check(errors, 'after reload: still on, same scores, entries marked', await pg.evaluate('__cq.settings.allAnswer') is True and await scores() == s and await pg.evaluate(f'__cq.game.played["{x1["id"]}"].all === true'))

        # 6 teams on the answer side
        await pg.click('#menuBtn'); await wait(400); await pg.locator('.mitem', has_text='Teams & Punkte').click(); await wait(400)
        for _ in range(3): await pg.locator('#drawerBody .addbtn').first.click(); await wait(250)
        await pg.click('#drawerClose'); await wait(500)
        await open_answer(normal[3]); await toggles.nth(0).click(); await toggles.nth(4).click(); await wait(300)
        check(errors, 'six toggles', await toggles.count() == 6)
        await pg.screenshot(path=SH + '03_six_teams.png')
        await pg.keyboard.press('Escape'); await wait(500)

        # off: back to the usual award bar
        await pg.click('#menuBtn'); await wait(400); await pg.locator('.mitem', has_text='Spielregeln').click(); await wait(400)
        await pg.locator('#drawerBody .mitem.mode').nth(0).click(); await wait(300); await pg.click('#drawerClose'); await wait(500)
        await open_answer(normal[3])
        check(errors, 'switched off: one big button for the active team, no toggles', await pg.locator('.award-hint').count() == 0 and await pg.locator('#awardBar .award-main.all').count() == 0 and await pg.locator('#awardBar .award-btn').count() == 1)
        await pg.keyboard.press('Escape'); await wait(500)

        # highlights: points for several teams in "all answer" are no "Punkteklau"
        await pg.click('#resultsBtn'); await wait(700); await pg.click('#resultsEnd'); await wait(5500)
        stats = [await x.inner_text() for x in await pg.locator('.stat').all()]
        print('stats', stats)
        check(errors, 'no "Punkteklau" from "all answer" questions', not any('PUNKTEKLAU' in x.upper() for x in stats))
        await pg.screenshot(path=SH + '04_ceremony.png')

        # phone
        ph = await (await b.new_context(viewport={'width': 390, 'height': 844}, locale='de-DE', device_scale_factor=2)).new_page()
        await ph.goto(URL); await ph.wait_for_function('document.body.classList.contains("ready")')
        await ph.evaluate('__cq.settings.timer=0; __cq.settings.allAnswer=true; __cq.startGame()'); await ph.wait_for_function('!document.querySelector("#board .startcard")'); await idle(ph)
        await open_tile(ph, ph.locator('.tile').nth(normal[0]['i']))
        await reveal(ph); await ph.wait_for_timeout(900); await ph.locator('#awardBar .award-btn').first.click(); await ph.wait_for_timeout(300)
        await ph.screenshot(path=SH + '05_phone.png')
        check(errors, 'phone: no sideways scrolling', await ph.evaluate('document.documentElement.scrollWidth') <= 390)
        # Keyboard after a click (Windows, Mac: a click focuses the button): Enter gives the points, it does not tick the
        # last clicked team off again or turn the card back (found by test_fuzz_games, 17.12.2026)
        kb = await (await b.new_context(viewport={'width': 1366, 'height': 1024}, locale='de-DE')).new_page()
        await kb.goto(URL); await kb.wait_for_function('document.body.classList.contains("ready")')
        await kb.evaluate('__cq.settings.timer=0; __cq.settings.allAnswer=true; __cq.startGame()'); await kb.wait_for_function('!document.querySelector("#board .startcard")'); await idle(kb)
        for k, how in enumerate(['click', 'reveal-click']):
            tile = kb.locator('.tile').nth(normal[k + 1]['i']); qid = await tile.get_attribute('data-id')   # ids differ on every device
            x = {'id': qid, 'pts': await kb.evaluate('(id) => __cq.valueFor(id, __cq.game.teams[1].id)', qid)}
            await open_tile(kb, tile)
            await kb.click('#revealBtn') if how == 'reveal-click' else await reveal(kb)
            await kb.wait_for_timeout(700)
            if how == 'click': await kb.locator('#awardBar .award-btn').nth(1).click()
            else: await kb.keyboard.press('2')
            await kb.keyboard.press('Enter'); await kb.wait_for_timeout(400)
            got = await kb.evaluate('(id) => __cq.game.played[id] && Object.values(__cq.game.played[id].alloc)', x['id'])
            check(errors, 'Enter after %s gives the points to the ticked team' % ('a click on a team' if how == 'click' else 'a click on "Antwort zeigen"'), got == [0, x['pts']], got)
            await idle(kb)
        print('errors', errors)
        await b.close()
asyncio.run(main())
