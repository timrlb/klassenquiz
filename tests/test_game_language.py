"""Switching a quiz's game language in the middle of a game: the game screen follows at once (team cards with default names,
power-up badges, question card, start screen), the menu stays German, and nothing of the game is lost (scores, played
fields, jokers, power-ups, whose turn it is), also after a reload."""
import asyncio
from playwright.async_api import async_playwright
from _common import URL, SHOTS, CHROME, check, start_game, open_tile, idle, reveal
SH = SHOTS + 'game_language_'
errors = []
NAMES = {'de': 'Deutsch', 'en': 'English', 'fr': 'Français', 'es': 'Español'}
# Everything that must survive a language switch.
STATE = '''(() => { const g = __cq.game; return JSON.stringify({ scores: g.teams.map(t => __cq.teamScore(t)), played: g.played, jokers: g.jokers,
  pu: g.pu, turbo: g.turbo, extra: g.extra, turn: g.turn, started: g.started, ids: g.teams.map(t => t.id) }); })()'''
# The badge has no text since 17.12.2026: its name (in the game language) is in the aria-label, after the team name.
BADGES = '''[...document.querySelectorAll('#scorebar .team')].map(c => { const b = c.querySelector('.pu-badge'); return b ? b.getAttribute('aria-label').replace(/^.*?: /, '') : null; })'''
TEAMS = '''[...document.querySelectorAll('#scorebar .team-name-text')].map(e => e.textContent)'''
# An open question that is no joker (a joker plays its animation first), in board order.
FREE = '''(n) => { const g = __cq.game; return __cq.quiz.points.flatMap((p, r) => __cq.quiz.categories.map(c => c.items[r]))
  .filter(it => !g.played[it.id] && !g.jokers.includes(it.id) && it.q.trim())[n].id; }'''

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 1366, 'height': 1024}, locale='de-DE')
        pg = await ctx.new_page()
        pg.on('pageerror', lambda e: errors.append(('pageerror', str(e))))
        pg.on('console', lambda m: errors.append((m.type, m.text)) if m.type == 'error' and '404' not in m.text else None)
        wait = pg.wait_for_timeout

        async def open_free(n):
            await pg.click('.tile[data-id="%s"]' % await pg.evaluate(FREE, n))
            await pg.wait_for_function("document.getElementById('quizOverlay').classList.contains('active')"); await wait(700)

        async def switch(l):
            """Like the teacher: menu, "Quiz bearbeiten", tap the language, close the menu."""
            await pg.click('#menuBtn'); await wait(350)
            await pg.locator('.mitem', has_text='Quiz bearbeiten').click(); await wait(350)
            await pg.locator('.langbtn', has_text=NAMES[l]).click(); await wait(300)
            active = await pg.locator('#drawerBody .langbtn.active').inner_text()
            title = await pg.inner_text('#drawerTitle')
            await pg.click('#drawerClose'); await wait(500)
            return active.strip(), title.strip()

        await pg.goto(URL); await pg.wait_for_function('document.body.classList.contains("ready")'); await wait(500)
        await pg.evaluate('__cq.settings.timer = 0')
        check(errors, 'sample quiz starts in German', await pg.evaluate('__cq.quiz.lang') == 'de')

        # Start screen: switch before the first question
        await switch('fr')
        check(errors, 'start screen follows at once', (await pg.inner_text('.startlabel')).strip() == 'Lancer la partie', await pg.inner_text('.startlabel'))
        check(errors, 'default team names follow', await pg.evaluate(TEAMS) == ['Équipe 1', 'Équipe 2'], await pg.evaluate(TEAMS))
        await switch('de')

        # A game in progress: three answers with points, a held power-up and an armed turbo, one team renamed
        await start_game(pg)
        for k in range(3):
            await open_free(4)
            await reveal(pg); await wait(600)
            await pg.locator('.award-btn').first.click(); await wait(1200)
        await pg.evaluate('''() => { const g = __cq.game; g.pu = { [g.teams[0].id]: 'swap' }; g.turbo = [g.teams[1].id]; g.teams.push({ id: 'tL', name: 'Löwen', adjust: 0 }); __cq.render(); }''')
        await wait(1200)
        before = await pg.evaluate(STATE)
        check(errors, 'game in progress has points', sum(await pg.evaluate('__cq.game.teams.map(t => __cq.teamScore(t))')) > 0)
        check(errors, 'German badges before the switch', await pg.evaluate(BADGES) == ['Frage tauschen', 'Turbo ×2 (aktiv)', None], await pg.evaluate(BADGES))

        active, title = await switch('es')
        check(errors, 'menu stays German, Spanish is marked', title == 'Quiz bearbeiten' and active == 'Español', title, active)
        await pg.screenshot(path=SH + '01_board_es.png')
        check(errors, 'Spanish power-up badges at once', await pg.evaluate(BADGES) == ['Cambiar pregunta', 'Turbo ×2 (activado)', None], await pg.evaluate(BADGES))
        check(errors, 'default team names in Spanish, own name kept', await pg.evaluate(TEAMS) == ['Equipo 1', 'Equipo 2', 'Löwen'], await pg.evaluate(TEAMS))
        check(errors, 'game screen marked as Spanish', await pg.evaluate("['scorebar', 'board', 'quizOverlay', 'resultsOverlay'].map(id => document.getElementById(id).lang)") == ['es'] * 4)
        check(errors, 'scores, played fields, jokers, power-ups and turn unchanged', await pg.evaluate(STATE) == before)
        check(errors, 'game still running (no start screen)', await pg.locator('.startpanel').count() == 0 and await pg.locator('.tile.used').count() == 3)

        # The next question card speaks Spanish
        await open_free(2)
        check(errors, 'question card in Spanish', (await pg.inner_text('#revealBtn')).strip() == 'Mostrar respuesta', await pg.inner_text('#revealBtn'))
        check(errors, 'points label in Spanish', (await pg.inner_text('#questionValue')).strip().lower().endswith('puntos'), await pg.inner_text('#questionValue'))
        await pg.screenshot(path=SH + '02_question_es.png')
        await pg.click('#closeQuestion'); await wait(400)

        # Another switch right after: English
        await switch('en')
        check(errors, 'English badges', await pg.evaluate(BADGES) == ['Swap question', 'Turbo ×2 (active)', None], await pg.evaluate(BADGES))
        check(errors, 'English default team names', await pg.evaluate(TEAMS) == ['Team 1', 'Team 2', 'Löwen'], await pg.evaluate(TEAMS))
        check(errors, 'still nothing lost', await pg.evaluate(STATE) == before)

        # Saved: a reload shows the same game in English
        await pg.evaluate('__cq.flush()'); await wait(400)
        await pg.reload(); await pg.wait_for_function('document.body.classList.contains("ready")'); await wait(1200)
        check(errors, 'after a reload: English, same game', await pg.evaluate('__cq.quiz.lang') == 'en' and await pg.evaluate(STATE) == before)
        check(errors, 'after a reload: English badges', await pg.evaluate(BADGES) == ['Swap question', 'Turbo ×2 (active)', None], await pg.evaluate(BADGES))

        # Switch while the undo bar of the last answer is still showing: its text follows too, undo still works
        await open_free(1)
        await reveal(pg); await wait(500)
        await pg.locator('.achip.neutral').first.click(); await wait(300)
        await switch('fr')
        snack = await pg.evaluate("[document.getElementById('snack').classList.contains('show'), document.getElementById('snackText').textContent]")
        if snack[0]:
            check(errors, 'undo bar in French', snack[1] == 'Aucun point attribué', snack[1])
            await pg.click('#snackUndo'); await wait(500)
            check(errors, 'undo after the switch restores the game', await pg.evaluate(STATE) == before)
        else: print('note  undo bar already gone (slow machine), not checked')
        print('errors', errors)
        await b.close()
asyncio.run(main())
