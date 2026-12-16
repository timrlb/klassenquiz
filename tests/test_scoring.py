import asyncio
from playwright.async_api import async_playwright
from _common import URL, SHOTS, CHROME, check, FRAME_JS, start_game, open_tile, idle, reveal
SH = SHOTS + 'scoring_'
errors = []
async def _started(pg): await start_game(pg)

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
        faces = await pg.evaluate('document.fonts.ready.then(() => [...document.fonts].map(f => [f.family.replace(/"/g, ""), f.weight, f.status]))')
        check(errors, 'embedded fonts (WOFF2) load without errors', all(f[2] != 'error' for f in faces) and {('KQ Num', 'loaded'), ('KQ Text', 'loaded')} <= {(f[0], f[2]) for f in faces}, faces)
        jk = await pg.evaluate('(()=>{const ids=__cq.quiz.categories.map(c=>c.items.map(i=>i.id));const out=[];ids.forEach((c,ci)=>c.forEach((id,ri)=>{if(__cq.game.jokers.includes(id))out.push(ri*ids.length+ci)}));return out})()')
        normal = [i for i in range(30) if i not in jk]
        pts = await pg.evaluate('__cq.quiz.points'); cols = await pg.evaluate('__cq.quiz.categories.length')
        val = lambda i: pts[i // cols] * (2 if i in jk else 1)   # value of tile i (jokers double)
        scores = lambda: pg.evaluate('__cq.game.teams.map(t=>__cq.teamScore(t))')
        active = lambda: pg.evaluate('__cq.game.teams.findIndex(t=>t.id===__cq.game.turn)')
        shown = lambda: pg.locator('.team-score').all_inner_texts()
        tiles = pg.locator('.tile')
        await open_tile(pg, tiles.nth(normal[0])); await pg.screenshot(path=SH+'02_front.png')
        await reveal(pg); await settle(pg, 1100); await pg.screenshot(path=SH+'03_back.png')
        a1 = await active()   # the starting team is drawn at random
        await pg.locator('.award-btn').first.click(); await settle(pg, 450); await pg.screenshot(path=SH+'04_fly.png')
        await settle(pg, 1500); await pg.screenshot(path=SH+'05_after.png')
        s1 = await scores()
        exp = [0, 0]; exp[a1] = val(normal[0])
        check(errors, 'first award: full value to the active team', s1 == exp, s1, 'expected', exp)
        check(errors, 'turn passes to the next team', await active() == 1 - a1)
        check(errors, 'scorebar shows the scores', await shown() == [str(x) for x in s1], await shown())
        # second award to team 2 via main button -> tie, then team 1 none
        await open_tile(pg, tiles.nth(normal[1])); await reveal(pg); await settle(pg, 900)
        await pg.locator('.achip.neutral').last.click(); await settle(pg, 300); await pg.screenshot(path=SH+'06_custom.png')
        await pg.locator('#customAward .btn').nth(1).click(); await idle(pg)
        s2 = await scores(); share = int(val(normal[1]) / 2 + 0.5)
        check(errors, 'split: every team gets half', s2 == [s1[0] + share, s1[1] + share], s2)
        check(errors, 'turn passes on again', await active() == a1)
        await pg.screenshot(path=SH+'07_split_tile.png')
        # joker
        a3 = await active(); jid = await pg.evaluate(f'__cq.quiz.categories[{jk[0] % cols}].items[{jk[0] // cols}].id')
        await tiles.nth(jk[0]).click(); await settle(pg, 900); await pg.screenshot(path=SH+'08_joker.png'); await settle(pg, 1600)
        await reveal(pg); await settle(pg, 900); await pg.locator('.award-btn').first.click(); await settle(pg, 500); await pg.screenshot(path=SH+'09_joker_fly.png'); await settle(pg, 1200)
        await pg.screenshot(path=SH+'10_lead.png')
        s3 = await scores(); exp = list(s2); exp[a3] += val(jk[0])
        check(errors, 'joker: double value to the active team', s3 == exp, s3, 'expected', exp)
        check(errors, 'joker entry is marked', await pg.evaluate(f'__cq.game.played["{jid}"].jk === true'))
        # shared fields get a frame with one section per team, as long as its share (Tim, Dec 2026), first team on the left
        frame = lambda i: tiles.nth(i).evaluate(FRAME_JS)
        C0, C1 = '#f25c54', '#3b9bf5'
        f = await frame(normal[1]); top = f['edges'].get('top', [])
        check(errors, 'even split: two sections, first team on the left, gap in the middle of the top edge',
              len(top) == 2 and top[0][0] == C0 and top[1][0] == C1 and abs((top[0][2] + top[1][1]) / 2 - f['w'] / 2) < 2 and abs(f['total'][C0] - f['total'][C1]) < 3, f)
        s = await scores(); v = val(normal[2]); small = v // 10
        await open_tile(pg, tiles.nth(normal[2])); await reveal(pg); await settle(pg, 900)
        await pg.locator('.achip.neutral').last.click(); await settle(pg, 300)
        await pg.locator('#customAward input').nth(0).fill(str(v - small)); await pg.locator('#customAward input').nth(1).fill(str(small))
        await pg.locator('#customAward .btn.primary').click(); await idle(pg)
        check(errors, 'uneven split booked', await scores() == [s[0] + v - small, s[1] + small], await scores())
        f = await frame(normal[2]); share = f['total'].get(C1, 0) / (f['total'].get(C0, 0) + f['total'].get(C1, 0) or 1)
        check(errors, 'uneven split 90/10: sections follow the points, the small one still visible', 0.07 < share < 0.2 and f['total'].get(C1, 0) > 12, share, f)
        zone = f['rad'] + 4
        ends = {e: (f['w'] if e in ('top', 'bottom') else f['h']) for e in f['edges']}
        check(errors, 'no gap in a rounded corner', all(zone < x < ends[e] - zone for e, runs in f['edges'].items() for r in runs for x in (r[1], r[2]) if 0.5 < x < ends[e] - 0.5), f)
        await pg.screenshot(path=SH+'10b_uneven_tile.png')
        # make first unplayed question MC via editor, second TF
        await pg.click('#menuBtn'); await settle(pg, 500); await pg.screenshot(path=SH+'11_menu.png')
        await pg.locator('.mitem', has_text='Quiz bearbeiten').click(); await settle(pg, 500)
        await pg.locator('#drawerBody .qcat').nth(5).locator('.qsum').nth(2).click(); await settle(pg, 300)
        await pg.locator('.qedit .qe-type-sel').select_option('mc'); await settle(pg, 300)
        await pg.locator('.qedit .fx-rich').first.fill('Wie viele Raumschiffe landen in „Arrival“?')
        opts = pg.locator('.mcopt .inp')
        for i,v in enumerate(['Sechs','Zwölf','Zwanzig','Drei']): await opts.nth(i).fill(v)
        await pg.locator('.okbtn').nth(1).click(); await settle(pg, 200)
        await pg.screenshot(path=SH+'12_editor_mc.png')
        await pg.locator('.qedit .btn.primary').click(); await settle(pg, 300)
        await pg.locator('.qedit .qe-type-sel').select_option('tf'); await settle(pg, 300)
        await pg.locator('.qedit .fx-rich').first.fill('Louise Banks ist Physikerin.')
        await pg.locator('.qedit .seg .segbtn', has_text='Falsch').click(); await settle(pg, 200)
        if await pg.locator('.qedit .qe-addex').count(): await pg.locator('.qedit .qe-addex').click()  # A3: an empty explanation opens with "+ Erklärung hinzufügen"
        await pg.locator('.qedit .fx-rich').nth(1).fill('Sie ist Linguistin; Ian Donnelly ist Physiker.')
        await pg.screenshot(path=SH+'13_editor_tf.png')
        await pg.click('#drawerClose'); await settle(pg, 500)
        mcIdx = 2*6+5; tfIdx = 3*6+5
        if mcIdx in jk: print('mc tile is joker')
        await tiles.nth(mcIdx).click(); await settle(pg, 2600 if mcIdx in jk else 900); await pg.screenshot(path=SH+'14_mc_front.png')
        await reveal(pg); await settle(pg, 1000); await pg.screenshot(path=SH+'15_mc_back.png')
        await pg.locator('.award-btn').first.click(); await idle(pg)
        await tiles.nth(tfIdx).click(); await settle(pg, 2600 if tfIdx in jk else 900); await pg.screenshot(path=SH+'16_tf_front.png')
        await reveal(pg); await settle(pg, 1000); await pg.screenshot(path=SH+'17_tf_back.png')
        await pg.keyboard.press('Escape'); await settle(pg, 300)
        # countdown
        # countdown of 8 s (the look is the same for every length): running, last 5 s, over
        await pg.evaluate('__cq.settings.timer=8')
        await tiles.nth(normal[5]).click(); await settle(pg, 1800); await pg.screenshot(path=SH+'18_timer.png')
        await settle(pg, 3000); await pg.screenshot(path=SH+'19_timer_warn.png')
        await pg.wait_for_selector('#qtimer.t-over', timeout=15000); await pg.screenshot(path=SH+'20_timer_over.png')
        check(errors, 'countdown runs out', await pg.locator('#qtimer.t-over').count() == 1)
        await pg.keyboard.press('Escape'); await pg.evaluate('__cq.settings.timer=0')
        # teams page and team action
        await pg.locator('.team').nth(1).click(); await settle(pg, 400); await pg.screenshot(path=SH+'21_team_actions.png')
        await pg.locator('#modalBox .mitem', has_text='Ist jetzt dran').click(); await settle(pg, 500)
        check(errors, '"Ist jetzt dran" sets the turn', await active() == 1)
        await pg.click('#menuBtn'); await settle(pg, 400); await pg.locator('.mitem', has_text='Teams & Punkte').click(); await settle(pg, 400)
        await pg.screenshot(path=SH+'22_teams_page.png')
        await pg.click('#drawerClose'); await settle(pg, 400)
        # play out (the "decided" message is tested in test_game_flow; here it would pop up at a random moment and block clicks)
        # power-up moments would cover the board for seconds after a round end (they are tested in test_powerups)
        await pg.evaluate('__cq.game.decidedShown = true; __cq.settings.powerUps = false')
        n = await tiles.count()
        for i in range(n):
            cls = await tiles.nth(i).get_attribute('class')
            if 'used' in cls: continue
            # quick play: the buttons get their click without waiting for the card to stop moving (tapping them is tested above)
            await open_tile(pg, tiles.nth(i), calm=False)
            await pg.dispatch_event('#revealBtn', 'click'); await settle(pg, 60)
            await pg.locator('.award-btn').first.dispatch_event('click'); await settle(pg, 80)
        await settle(pg, 2600); await pg.screenshot(path=SH+'23_podium_mid.png')
        await settle(pg, 2500); await pg.screenshot(path=SH+'24_podium.png')
        # the last third was the Endspurt (on by default): those questions counted double
        fin = await pg.evaluate("[...document.querySelectorAll('.tile')].map(t => !!(__cq.game.played[t.dataset.id] || {}).fn)")
        s4 = await scores(); total = sum(val(i) * (2 if fin[i] else 1) for i in range(30))
        check(errors, 'Endspurt: exactly the last 10 answers counted double', sum(fin) == 10, sum(fin))
        check(errors, 'board complete', await pg.evaluate('__cq.isComplete()'))
        check(errors, 'all points booked exactly once', sum(s4) == total, s4, 'total', total)
        # reload persistence
        await pg.reload(); await _started(pg); await settle(pg, 1200)
        check(errors, 'scores survive a reload', await scores() == s4, await scores())
        check(errors, 'scorebar after reload', await shown() == [str(x) for x in s4], await shown())
        check(errors, 'question types survive a reload', await pg.evaluate('[__cq.quiz.categories[5].items[2].type, __cq.quiz.categories[5].items[3].tf]') == ['mc', False])
        await pg.screenshot(path=SH+'25_board_done.png')
        # podium with a tie for third (Tim, 16.12.2026: 1, 2, 3, 3 in a row; highest in the middle, lower places outwards)
        order = await pg.evaluate('''() => { const g = __cq.game;
          while (g.teams.length < 4) g.teams.push({ id: 'tz' + g.teams.length, name: 'Team ' + (g.teams.length + 1), adjust: 0 });
          const want = [900, 700, 500, 500]; g.teams.forEach((t, i) => { t.adjust += want[i] - __cq.teamScore(t); }); __cq.render();
          document.getElementById('resultsBtn').click();
          return [...document.querySelectorAll('#podium .pod-block')].map(e => e.textContent); }''')
        check(errors, 'podium 1, 2, 3, 3 stands as 3, 1, 2, 3', order == ['3', '1', '2', '3'], order)
        check(errors, 'podium order: 3 places 2-1-3, 5 places 3-2-1-3-3', await pg.evaluate('[__cq.podiumOrder([1,2,3]), __cq.podiumOrder([1,2,3,3,3]), __cq.podiumOrder([1,1])]') == [[2, 1, 3], [3, 2, 1, 3, 3], [1, 1]])
        await settle(pg, 3500); await pg.screenshot(path=SH+'26_podium_tie.png')
        print('errors', errors)
        await b.close()
asyncio.run(main())
