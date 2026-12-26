"""Catch-up power-ups on screen, the big moment as it happens in a game (split from test_powerups.py in D6, Dec 2026, so both
run at the same time): given after a real round end, the text stays to read, the coin flies to the team card and becomes its
badge; two at one round end, announced one after the other; all of it also with "reduce motion"."""
import asyncio
from playwright.async_api import async_playwright
from _common import URL, SHOTS, CHROME, check, start_game, open_tile, idle, at_speed, reveal as reveal_answer
SH = SHOTS + 'powerups_'
errors = []

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 1366, 'height': 1024}, locale='de-DE')
        # every power-up animation that appears is noted (kind + text), so a quick auto-close under load cannot be missed
        await ctx.add_init_script("""document.addEventListener('DOMContentLoaded', () => { window.__rv = []; const el = document.getElementById('puReveal');
          new MutationObserver(() => { if (el.classList.contains('visible')) window.__rv.push([...el.classList].find(c => c.startsWith('pk-')) + '|' + el.textContent); }).observe(el, { attributes: true, attributeFilter: ['class'] });
          // when the scene came and when it started to leave (the reading time, measured in the page, not by the test's clock)
          window.__rvt = {}; new MutationObserver(() => { const c = el.classList, k = c.contains('leaving') ? 'leave' : c.contains('visible') ? 'show' : null;
            if (k && !window.__rvt[k]) { window.__rvt[k] = performance.now(); if (k === 'leave') window.__rvt.op = getComputedStyle(document.getElementById('puRevealSub')).opacity; } }).observe(el, { attributes: true, attributeFilter: ['class'] });
          // and every flight of a symbol, with the badges that wait for it in that moment
          window.__fl = []; new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => { if (n.classList && n.classList.contains('pur-flyer'))
            window.__fl.push([...document.querySelectorAll('.pu-badge.incoming')].map(x => x.closest('.team').dataset.team)); }))).observe(document.body, { childList: true }); });""")
        pg = await ctx.new_page()
        pg.on('pageerror', lambda e: errors.append(('pageerror', str(e))))
        pg.on('console', lambda m: errors.append((m.type, m.text)) if m.type == 'error' and '404' not in m.text else None)
        wait = pg.wait_for_timeout
        await pg.goto(URL)
        await start_game(pg)
        await pg.evaluate('() => { __cq.settings.timer = 0; const g = __cq.game; g.turn = g.teams[0].id; __cq.render(); }')
        jokers = await pg.evaluate('__cq.game.jokers')
        ids = await pg.evaluate('__cq.quiz.categories.map(c => c.items.map(i => i.id))')   # [col][row]
        cols = len(ids)
        tile = lambda iid: pg.locator('.tile[data-id="%s"]' % iid)
        plain = [ids[c][r] for r in range(5) for c in range(cols) if ids[c][r] not in jokers]
        t1 = await pg.evaluate('__cq.game.teams[0].id'); t2 = await pg.evaluate('__cq.game.teams[1].id')
        async def open_q(iid, reveal=True):
            await open_tile(pg, tile(iid))
            if reveal: await reveal_answer(pg); await wait(700)
        async def award(name, ms=2300):
            main = pg.locator('#awardBar .award-btn', has_text=name)
            await (main.first if await main.count() else pg.locator('#awardBar .achip', has_text=name).first).click(); await wait(ms)
        # ------------------------------------------------------------ a real catch-up: given after the 4th answer (both teams twice on turn)
        await pg.evaluate('''() => { const g = __cq.game; g.played = {}; g.pu = {}; g.puDone = 0; g.puLast = 0; g.turbo = []; g.extra = null; g.seen = []; g.decidedShown = false;
          g.teams[0].adjust = 0; g.teams[1].adjust = 900; g.turn = g.teams[0].id; __cq.render(); }'''); await wait(300)
        free = [x for x in plain if x not in await pg.evaluate('__cq.game.jokers')]
        for i in range(4):
            await open_q(free[i])
            if i == 3: await at_speed(pg, 1)   # the big moment comes now
            await award('Keine Punkte', 600 if i < 3 else 0)
            if i == 2: check(errors, 'after 3 answers (round 2 not over): none yet', await pg.evaluate('__cq.game.pu') == {})
        hidden = await pg.locator('.team[data-team="%s"] .pu-badge' % t1).count() == 0
        got = await pg.evaluate('(t) => __cq.game.pu[t]', t1)
        check(errors, 'after the 4th answer: team 1 (3 questions behind) gets a strong one', got in ('turbo', 'extra', 'radar'), got)
        check(errors, 'badge waits for the announcement', hidden)
        # untouched: the moment builds up, the text stays long enough to read, then the coin flies to the team card
        await pg.wait_for_function("document.getElementById('puReveal').classList.contains('visible')", timeout=6000)
        await wait(2600); await pg.screenshot(path=SH + '12_given.png')
        await pg.wait_for_function('!!window.__rvt.leave', timeout=10000)
        sub = await pg.evaluate("() => [Math.round(window.__rvt.leave - window.__rvt.show), window.__rvt.op, document.getElementById('puRevealSub').textContent]")
        check(errors, 'after 3 s the effect is still there to read', sub[0] >= 1450 + 2900 and sub[1] == '1' and len(sub[2]) > 10, sub)
        short = {'turbo': 'Die nächste Frage zählt doppelt.', 'extra': 'Zwei Fragen hintereinander!', 'radar': 'Zeigt einen versteckten Joker.'}[got]
        check(errors, 'only a short line under the name, no special rules (Tim, 17.12.2026)', sub[2] == short, sub[2])
        check(errors, 'announced with the big animation', any(x.startswith('pk-' + got + '|') and 'holt auf' in x.lower() for x in await pg.evaluate('window.__rv.splice(0)')))
        # the flight is noted when it starts (catching the 1.2 s flight live failed on a busy machine)
        await pg.wait_for_function('window.__fl.length > 0', timeout=10000)
        if await pg.locator('.pur-flyer').count(): await pg.screenshot(path=SH + '13_flight.png')
        fl = await pg.evaluate('(t) => [true, window.__fl[0].includes(t)]', t1)
        check(errors, 'the coin flies to the team card, the badge waits for it', fl == [True, True], fl)
        await pg.wait_for_function("!document.getElementById('puReveal').classList.contains('visible')", timeout=5000); await wait(800)
        await pg.screenshot(path=SH + '14_badge_landed.png')
        check(errors, 'then the badge lands on the team card', await pg.locator('.team[data-team="%s"] .pu-badge.pk-%s:not(.incoming)' % (t1, got)).count() == 1)
        await idle(pg); await at_speed(pg)
        check(errors, 'nothing of the flight is left over', await pg.locator('.pur-flyer, .pur-trail, .pur-land').count() == 0)

        # ------------------------------------------------------------ 4 teams, two far behind: two at one round end, announced one after the other
        await pg.evaluate('''() => { const g = __cq.game; g.teams.push({ id: 'tC', name: 'Team 3', adjust: 900 }, { id: 'tD', name: 'Team 4', adjust: 900 });
          g.played = {}; g.pu = {}; g.puDone = 0; g.puLast = 0; g.turbo = []; g.extra = null; g.seen = []; g.decidedShown = false;
          g.teams[0].adjust = 0; g.teams[1].adjust = 300; g.turn = g.teams[0].id; __cq.render(); window.__rv = []; }'''); await wait(300)
        for i in range(4):
            await open_q(free[i])
            if i == 3: await at_speed(pg, 1)   # the big moment comes now
            await award('Keine Punkte', 600 if i < 3 else 0)
        got2 = await pg.evaluate('(ts) => ts.map(t => __cq.game.pu[t] || null)', [t1, t2])
        check(errors, '4 teams: the last two (900 and 600 behind) both get one after the first round', all(got2), got2)
        check(errors, 'both badges wait for their announcement', await pg.locator('.pu-badge').count() == 0)
        await pg.wait_for_function("document.getElementById('puReveal').classList.contains('visible')", timeout=6000); await wait(600)
        await pg.click('#puReveal')   # tap: straight to the flight, then the next one starts
        await pg.wait_for_function("window.__rv.some(x => x.includes('Team 2'))", timeout=8000); await wait(400)
        await pg.screenshot(path=SH + '15_second_gift.png')
        order = []
        for x in await pg.evaluate('window.__rv.splice(0)'):
            who = 'Team 1' if 'Team 1' in x else 'Team 2' if 'Team 2' in x else x
            if not order or order[-1] != who: order.append(who)
        check(errors, 'announced one after the other: Team 1, then Team 2', order == ['Team 1', 'Team 2'], order)
        check(errors, 'while Team 2 is announced, Team 1 has its badge and Team 2 not yet', [await pg.locator('.team[data-team="%s"] .pu-badge:not(.incoming)' % t).count() for t in (t1, t2)] == [1, 0])
        await pg.click('#puReveal'); await pg.wait_for_function("!document.getElementById('puReveal').classList.contains('visible')", timeout=5000); await wait(800)
        check(errors, 'then both badges are on their team cards', [await pg.locator('.team[data-team="%s"] .pu-badge.pk-%s:not(.incoming)' % (t, k)).count() for t, k in zip((t1, t2), got2)] == [1, 1])
        await at_speed(pg); await pg.screenshot(path=SH + '16_two_badges.png')
        await ctx.close()

        # ------------------------------------------------------------ "reduce motion" (often on at school PCs): the game's show still plays
        ctx = await b.new_context(viewport={'width': 1366, 'height': 1024}, locale='de-DE', reduced_motion='reduce')
        pg = await ctx.new_page(); wait = pg.wait_for_timeout
        pg.on('pageerror', lambda e: errors.append(('pageerror', str(e))))
        await pg.goto(URL); await pg.wait_for_function('document.body.classList.contains("ready")'); await wait(500); await at_speed(pg, 1)
        check(errors, 'reduced motion is on in this browser', await pg.evaluate('matchMedia("(prefers-reduced-motion: reduce)").matches'))
        await pg.evaluate('''() => { const g = __cq.game; g.pu = { [g.teams[0].id]: 'turbo' }; __cq.render();
          __cq.showPuReveal('turbo', 'Team 1', 'Text zum Lesen', { read: 2000, fly: () => document.querySelector('.team .pu-badge .pu-emb') }); }''')
        await wait(300)
        anim = await pg.evaluate('''() => [document.querySelector('.pur-part').getAnimations().length > 0, document.querySelectorAll('#puRevealFx .fx-streak').length > 0,
          !document.querySelector('.pur-coin')]''')
        check(errors, 'reduced motion: the rocket still races in, with streaks, no coin', anim == [True, True, True], anim)
        await pg.wait_for_selector('.pur-flyer', state='attached', timeout=6000)
        check(errors, 'reduced motion: the rocket still flies to the team', await pg.locator('.pur-flyer .rk-flame').count() == 1)
        await pg.wait_for_function("!document.getElementById('puReveal').classList.contains('visible')", timeout=5000)
        await pg.evaluate("() => document.getElementById('jokerReveal').classList.add('visible')"); await wait(100)
        check(errors, 'reduced motion: the joker card still flips in', await pg.evaluate("getComputedStyle(document.querySelector('.joker-card')).animationName") != 'none')
        ui = await pg.evaluate('''() => { const m = document.createElement('div'); m.className = 'modal-box'; document.body.append(m);
          const r = [getComputedStyle(m).animationName, getComputedStyle(document.querySelector('.drawer')).transitionDuration, getComputedStyle(document.querySelector('.scrim')).transitionDuration]; m.remove(); return r; }''')
        check(errors, 'reduced motion: dialogs still pop in, menu and backdrop still slide and fade', ui[0] == 'pop-in' and '0.45s' in ui[1] and ui[2] != '0s', ui)
        print('errors', errors)
        await b.close()
asyncio.run(main())
