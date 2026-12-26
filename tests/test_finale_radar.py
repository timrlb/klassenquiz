"""Endspurt, joker radar and the second chance with all teams answering (Tim, 16.12.2026), on screen: the Endspurt starts with
its big moment once only the last third is open, the open fields then show doubled values and the card says so; the joker radar
finds a joker, its symbol flies there and the question opens; with all teams answering the second chance is offered on the card
as "two answers" and starts the countdown again; the switch on the page "Spielregeln" is saved."""
import asyncio
from playwright.async_api import async_playwright
from _common import URL, SHOTS, CHROME, check, start_game, open_tile, idle, reveal, at_speed
SH = SHOTS + 'finale_'
errors = []

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 1366, 'height': 1024}, locale='de-DE')
        await ctx.add_init_script("""document.addEventListener('DOMContentLoaded', () => { window.__rv = []; const el = document.getElementById('puReveal');
          new MutationObserver(() => { if (el.classList.contains('visible')) window.__rv.push([...el.classList].find(c => c.startsWith('pk-')) + '|' + el.textContent); }).observe(el, { attributes: true, attributeFilter: ['class'] }); });""")
        pg = await ctx.new_page()
        pg.on('pageerror', lambda e: errors.append(('pageerror', str(e))))
        pg.on('console', lambda m: errors.append((m.type, m.text)) if m.type == 'error' and '404' not in m.text else None)
        wait = pg.wait_for_timeout
        await pg.goto(URL)
        await start_game(pg)
        check(errors, 'Endspurt is on by default', await pg.evaluate('__cq.settings.finale') is True)
        ids = await pg.evaluate('__cq.quiz.categories.flatMap(c => c.items.map(i => i.id))')
        pts = await pg.evaluate('__cq.quiz.points')
        tile = lambda iid: pg.locator('.tile[data-id="%s"]' % iid)
        # ------------------------------------------------------------ Endspurt: 19 of 30 played, the 20th starts it
        await pg.evaluate('''(ids) => { const g = __cq.game; __cq.settings.timer = 0; __cq.settings.powerUps = false; g.jokers = [];
          ids.slice(0, 19).forEach((id, i) => { g.played[id] = { alloc: {}, at: 1000 + i, turn: g.teams[i % 2].id }; }); g.turn = g.teams[1].id; __cq.render(); }''', ids)
        await idle(pg)
        check(errors, 'before: single values, no Endspurt frame', await pg.locator('#board.finale').count() == 0)
        last = ids[19]
        await open_tile(pg, tile(last)); await reveal(pg); await wait(700)
        check(errors, 'the answer that starts it counts single', await pg.locator('#finNotice:not(.hidden)').count() == 0)
        await at_speed(pg, 1); await pg.locator('#awardBar .award-btn').first.click()
        await pg.wait_for_function("document.getElementById('puReveal').classList.contains('visible') && document.getElementById('puReveal').classList.contains('pk-finale')", timeout=8000)
        await wait(2400); await pg.screenshot(path=SH + '01_reveal.png')
        txt = await pg.inner_text('#puReveal')
        check(errors, 'big moment: "Endspurt!", 10 questions left, everything counts double', 'ENDSPURT' in txt.upper() and '10' in txt and 'doppelt' in txt, txt)
        await pg.wait_for_function("!document.getElementById('puReveal').classList.contains('visible')", timeout=12000); await at_speed(pg); await idle(pg)
        await pg.evaluate('window.__rv.splice(0)')
        nums = await pg.evaluate('''(ids) => ids.slice(20).map(id => document.querySelector('.tile[data-id="' + id + '"] .tile-num').textContent)''', ids)
        rows = await pg.evaluate('(ids) => ids.slice(20).map(id => { const c = __cq.quiz.categories.find(c => c.items.some(i => i.id === id)); return c.items.findIndex(i => i.id === id); })', ids)
        check(errors, 'the open fields show doubled values, the board has its Endspurt frame', nums == [str(2 * pts[r]) for r in rows] and await pg.locator('#board.finale').count() == 1, nums)
        await pg.screenshot(path=SH + '02_board.png')
        q = ids[25]; r25 = rows[5]
        await open_tile(pg, tile(q))
        check(errors, 'card: doubled value and the Endspurt pill', (await pg.inner_text('#questionValue')).startswith(str(2 * pts[r25]) + ' ') and await pg.locator('#finNotice:not(.hidden)').count() == 1, await pg.inner_text('#questionValue'))
        await pg.screenshot(path=SH + '03_card.png')
        await reveal(pg); await wait(700)
        before = await pg.evaluate('__cq.game.teams.map(t => __cq.teamScore(t))')
        await pg.locator('#awardBar .award-btn').first.click(); await wait(1500)
        e = await pg.evaluate('(id) => __cq.game.played[id]', q)
        after = await pg.evaluate('__cq.game.teams.map(t => __cq.teamScore(t))')
        check(errors, 'answered in the Endspurt: double points, recorded with fn', e.get('fn') is True and sum(after) - sum(before) == 2 * pts[r25], e, before, after)
        rv = await pg.evaluate('window.__rv.splice(0)')
        check(errors, 'the Endspurt moment comes only once', not [x for x in rv if x.startswith('pk-finale|')], rv)
        # ------------------------------------------------------------ switch on the page "Spielregeln", saved
        await pg.click('#menuBtn'); await wait(400)
        row = pg.locator('.mitem', has_text='Spielregeln')
        check(errors, 'menu row: mode and how many options are on', 'Ein Team · ' in await row.inner_text() and 'Optionen an' in await row.inner_text(), await row.inner_text())
        await row.click(); await wait(450)
        fin = pg.locator('#drawerBody .mitem.pu', has_text='Endspurt')
        check(errors, 'Endspurt row with its switch on and what it does', await fin.count() == 1 and await fin.locator('.switch.on').count() == 1 and 'letzten 10 Fragen' in await fin.inner_text(), await fin.inner_text() if await fin.count() else '')
        await pg.screenshot(path=SH + '04_menu.png')
        await fin.click(); await wait(400)
        check(errors, 'switched off: open fields single again, played ones keep their points', await pg.evaluate('__cq.settings.finale') is False and await pg.locator('#board.finale').count() == 0
              and await pg.evaluate('__cq.game.teams.map(t => __cq.teamScore(t))') == after)
        await pg.evaluate('__cq.flush()'); await wait(300)
        await pg.reload(); await pg.wait_for_function('document.body.classList.contains("ready")'); await idle(pg)
        check(errors, 'off is saved', await pg.evaluate('__cq.settings.finale') is False)
        await pg.evaluate('() => { __cq.settings.finale = true; __cq.render(); }')
        # ------------------------------------------------------------ joker radar: on the board in the own turn, finds a joker and shows it
        await pg.evaluate('''() => { const g = __cq.game; g.played = {}; g.jokers = []; __cq.settings.powerUps = true; __cq.settings.jokers = true; __cq.ensureJokers(__cq.quiz, g, true);
          g.pu = {}; g.pu[g.teams[0].id] = 'radar'; g.turn = g.teams[0].id; g.decidedShown = false; g.finishedShown = false; __cq.render(); }''')
        await idle(pg)
        jokers = await pg.evaluate('__cq.game.jokers')
        badge = pg.locator('.team[data-team="%s"] .pu-badge' % await pg.evaluate('__cq.game.teams[0].id'))
        check(errors, 'radar badge on the team card', await badge.count() == 1 and 'radar' in (await badge.get_attribute('aria-label')).lower() and 'pk-radar' in (await badge.get_attribute('class')), await badge.get_attribute('aria-label') if await badge.count() else '')
        await badge.click(); await wait(400)
        await pg.screenshot(path=SH + '05_radar_modal.png')
        mt = await pg.inner_text('#modalBox')
        check(errors, 'the window explains it and offers "Jetzt einsetzen"', 'Joker' in mt and await pg.locator('#modalBox .btn.primary').count() == 1, mt)
        await at_speed(pg, 1); await pg.locator('#modalBox .btn.primary').click()
        await pg.wait_for_function("document.getElementById('puReveal').classList.contains('pk-radar')", timeout=6000)
        await wait(1000); await pg.screenshot(path=SH + '06_radar_sweep.png')
        await wait(1600); await pg.screenshot(path=SH + '07_radar_found.png'); await at_speed(pg)
        await idle(pg)
        found = await pg.evaluate('__cq.game.radar')
        fid = found[0]['id'] if found else None
        t = tile(fid) if fid else None
        check(errors, 'a joker was found; the question does not open by itself (Tim, 16.12.2026: the team picks freely)', len(found) == 1 and fid in jokers
              and not await pg.evaluate("document.getElementById('quizOverlay').classList.contains('active')"), found)
        check(errors, 'the found field shows the joker: gold with a star and the doubled value', t is not None and 'found' in (await t.get_attribute('class'))
              and await t.locator('.tile-joker').count() == 1 and int(await t.locator('.tile-num').inner_text()) == await pg.evaluate('(id) => __cq.valueFor(id, __cq.game.teams[0].id)', fid), fid)
        await pg.screenshot(path=SH + '08_radar_board.png')
        # another question first: the found joker stays shown
        other = await pg.evaluate("(id) => __cq.quiz.categories.flatMap(c => c.items.map(i => i.id)).find(x => x !== id && !__cq.game.jokers.includes(x) && !__cq.game.played[x])", fid)
        await open_tile(pg, tile(other)); await reveal(pg); await wait(500)
        await pg.locator('#awardBar .award-btn').first.click(); await wait(1500); await idle(pg)
        check(errors, 'another question answered: the found joker is still shown', 'found' in (await tile(fid).get_attribute('class')))
        await pg.evaluate("window.__jr = 0; new MutationObserver(() => { if (document.getElementById('jokerReveal').classList.contains('visible')) window.__jr++; }).observe(document.getElementById('jokerReveal'), { attributes: true })")
        await open_tile(pg, tile(fid)); await wait(600)
        check(errors, 'opening it: no joker surprise (everybody knows), the card shows the joker', await pg.evaluate('window.__jr') == 0 and await pg.locator('#quizOverlay.active').count() == 1)
        await pg.screenshot(path=SH + '08b_radar_card.png')
        await reveal(pg); await wait(700)
        await pg.locator('#awardBar .award-btn').first.click(); await wait(1500)
        e = await pg.evaluate('(id) => __cq.game.played[id]', fid)
        check(errors, 'recorded: joker and who found it; no longer shown', e.get('jk') is True and e.get('rd') == await pg.evaluate('__cq.game.teams[0].id')
              and await pg.evaluate('__cq.game.radar') == [], e)
        # ------------------------------------------------------------ all teams answer: second chance = two answers, countdown again
        await pg.evaluate('''() => { const g = __cq.game; __cq.settings.allAnswer = true; __cq.settings.timer = 30; g.pu = {}; g.pu[g.teams[1].id] = 'second'; g.turn = g.teams[1].id; __cq.render(); }''')
        await idle(pg)
        open_ids = await pg.evaluate('''() => { const g = __cq.game; return __cq.quiz.categories.flatMap(c => c.items.filter(i => !g.played[i.id] && i.type === 'open' && !g.jokers.includes(i.id)).map(i => i.id)); }''')
        await open_tile(pg, tile(open_ids[0]))
        act = pg.locator('#puAction .qpu-act')
        check(errors, '"all answer": second chance offered on the card', await act.count() == 1)
        await act.click(); await wait(400)
        mt = await pg.inner_text('#modalBox')
        check(errors, 'the window says: two answers, one right one is enough, the countdown starts again', 'zwei Antworten' in mt and 'Countdown' in mt, mt)
        await pg.screenshot(path=SH + '09_two_answers.png')
        await pg.locator('#modalBox .btn.primary').click(); await wait(400)
        check(errors, 'used: recorded until the answer', await pg.evaluate('__cq.game.second') == {'id': open_ids[0], 'team': await pg.evaluate('__cq.game.teams[1].id')})
        await b.close()
    print('errors', errors)
    return errors

if __name__ == '__main__':
    raise SystemExit(1 if asyncio.run(main()) else 0)
