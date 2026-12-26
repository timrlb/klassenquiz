"""Passing a question on and answering by tapping options (Etappe 7): options are buttons with one team on turn (keys A–F),
a wrong tap strikes the option and offers "Weitergeben", the draw lands on a team that has not tried yet, the countdown
restarts with half the time, a right tap books the points at once and turns the card, the board follows when the card
closes; true/false ends after one wrong tap; open questions pass every other team once; undo for every step; second chance
only before the first pass; nothing of it with "all teams answer"."""
import asyncio
from playwright.async_api import async_playwright
from _common import URL, SHOTS, CHROME, check, start_game, open_tile, idle, reveal, at_speed
SH = SHOTS + 'pass_'
errors = []

SETUP = '''(() => { const q = __cq.quiz, g = __cq.game;
  __cq.settings.jokers = false; __cq.settings.powerUps = false; __cq.settings.timer = 30; g.jokers = [];
  const [mc, tf, op, mc3] = [q.categories[0].items[0], q.categories[1].items[0], q.categories[2].items[0], q.categories[3].items[0]];
  mc.type = 'mc'; mc.q = 'Welches Verkehrsmittel fährt auf Schienen?'; mc.a = 'Straßenbahnen fahren auf Gleisen.';
  mc.opts = [{ t: 'Bus', ok: false }, { t: 'Straßenbahn', ok: true }, { t: 'Fähre', ok: false }, { t: 'Fahrrad', ok: false }];
  tf.type = 'tf'; tf.q = 'Die Erde ist eine Scheibe.'; tf.tf = false; tf.a = '';
  op.type = 'open'; op.q = 'Hauptstadt von Frankreich?'; op.a = 'Paris';
  mc3.type = 'mc'; mc3.q = 'Wie viele Beine hat eine Spinne?'; mc3.a = '';
  mc3.opts = [{ t: 'Sechs', ok: false }, { t: 'Acht', ok: true }, { t: 'Zehn', ok: false }, { t: 'Vier', ok: false }];
  while (g.teams.length < 3) g.teams.push({ id: 'tx' + g.teams.length, name: 'Team ' + (g.teams.length + 1), adjust: 0 });
  __cq.render(); return [mc.id, tf.id, op.id, mc3.id]; })()'''

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 1366, 'height': 1024}, locale='de-DE')
        pg = await ctx.new_page()
        pg.on('pageerror', lambda e: errors.append(('pageerror', str(e))))
        pg.on('console', lambda m: errors.append((m.type, m.text)) if m.type == 'error' and '404' not in m.text else None)
        await pg.goto(URL); await pg.wait_for_function('document.body.classList.contains("ready")')
        mc, tf, op, mc3 = await pg.evaluate(SETUP)
        await start_game(pg)
        teams = await pg.evaluate('__cq.game.teams.map(t => t.id)')
        await pg.evaluate('id => { __cq.game.turn = id; __cq.render(); }', teams[0])
        frame = lambda: pg.evaluate('(() => { const c = document.getElementById("qcard"); return c.classList.contains("framed") ? getComputedStyle(c).getPropertyValue("--tc").trim() : null; })()')
        scores = lambda: pg.evaluate('__cq.game.teams.map(t => __cq.teamScore(t))')
        tile = lambda id: pg.locator('#board .tile[data-id="%s"]' % id)
        opts = pg.locator('#questionOpts .qopt')

        # --- multiple choice: wrong tap, undo, wrong again, pass, right tap
        await open_tile(pg, tile(mc))
        check(errors, 'options are buttons that can be tapped', await pg.locator('#questionOpts.taps button.qopt:not([disabled])').count() == 4)
        check(errors, 'no "Weitergeben" before an answer', await pg.locator('#passBtn.hidden').count() == 1)
        check(errors, 'tapping first: no "Antwort zeigen" yet, "Keine Antwort" only after the time', await pg.locator('#revealBtn.hidden').count() == 1 and await pg.locator('#noAnsBtn.hidden').count() == 1)
        check(errors, 'card frame in the colour of the team on turn', await frame() == '#f25c54', await frame())
        await pg.keyboard.press('a')
        check(errors, 'key A taps option A: wrong, struck, team cannot tap again', await pg.evaluate('__cq.game.pass && __cq.game.pass.struck.join()') == '0'
              and 'struck' in await opts.nth(0).get_attribute('class') and await pg.locator('#questionOpts button.qopt:not([disabled])').count() == 0,
              await pg.evaluate('JSON.stringify(__cq.game.pass)'), await opts.nth(0).get_attribute('class'), await pg.locator('#questionOpts button.qopt:not([disabled])').count())
        check(errors, '"Weitergeben" appears, undo bar names the miss', await pg.locator('#passBtn:not(.hidden)').count() == 1 and 'falsch' in await pg.inner_text('#snackText'), await pg.inner_text('#snackText'))
        check(errors, 'no points for a wrong tap', await scores() == [0, 0, 0])
        check(errors, 'after the wrong tap: "Antwort zeigen" appears, "Keine Antwort" goes', await pg.locator('#revealBtn:not(.hidden)').count() == 1 and await pg.locator('#noAnsBtn.hidden').count() == 1)
        await pg.screenshot(path=SH + '01_mc_struck.png')
        await pg.keyboard.press('z'); await idle(pg)
        check(errors, 'undo takes the strike back', await pg.evaluate('__cq.game.pass === null || __cq.game.pass.struck.length === 0')
              and await pg.locator('#questionOpts button.qopt:not([disabled])').count() == 4 and await pg.locator('#passBtn.hidden').count() == 1)
        await opts.nth(2).click()
        await at_speed(pg, 1)
        await pg.click('#passBtn')
        await pg.wait_for_timeout(900)
        check(errors, 'the draw: team names run through a reel over the card, the frame is off', await pg.locator('#qreel:not(.hidden) .qreel-name').count() >= 4 and await frame() is None,
              await pg.locator('#qreel .qreel-name').count(), await frame())
        await pg.screenshot(path=SH + '02_draw.png')
        await idle(pg)
        check(errors, 'reel gone after the draw', await pg.locator('#qreel.hidden').count() == 1)
        target = await pg.evaluate('__cq.game.pass.teams[0]')
        tname = await pg.evaluate('id => __cq.game.teams.find(t => t.id === id).name', target)
        check(errors, 'frame in the colour of the team that got it', await frame() == await pg.evaluate('id => ["#f25c54","#3b9bf5","#4cb944"][__cq.game.teams.findIndex(t => t.id === id)]', target), await frame())
        check(errors, 'passed to another team, the card names it', target != teams[0] and tname.lower() in (await pg.inner_text('#turnNotice')).lower(), target, await pg.inner_text('#turnNotice'))
        half = await pg.evaluate('id => Math.max(10, Math.ceil(__cq.timerSeconds(id) / 2))', mc)
        clock = int(await pg.inner_text('#qclock') or 0); await at_speed(pg)
        check(errors, 'countdown again with half the time (at least 10 s)', half - 3 <= clock <= half, clock, half)
        check(errors, 'struck stays struck, the others can be tapped', await pg.locator('#questionOpts button.qopt:not([disabled])').count() == 3 and 'struck' in await opts.nth(2).get_attribute('class'))
        check(errors, '4 options: one more pass only after another wrong tap', await pg.locator('#passBtn.hidden').count() == 1)
        await pg.screenshot(path=SH + '03_passed.png')
        await opts.nth(1).click()
        check(errors, 'right tap: points booked at once for the team that got it', await pg.evaluate('id => __cq.teamScore(__cq.game.teams.find(t => t.id === id))', target) == 100)
        await pg.wait_for_function('document.querySelector("#qcard").classList.contains("flipped")')
        await idle(pg)
        done = await pg.inner_text('#awardBar')
        check(errors, 'the back says who got what and shows the explanation', '+100' in done and tname in done and 'Gleisen' in await pg.inner_text('#answerNote'), done)
        await pg.screenshot(path=SH + '04_right_back.png')
        await pg.keyboard.press('Enter')
        await pg.wait_for_function('!document.querySelector("#quizOverlay.active")'); await idle(pg)
        e = await pg.evaluate('id => __cq.game.played[id]', mc)
        check(errors, 'recorded: turn of the team on turn, passed to the target', e['turn'] == teams[0] and e['ps'] == [target] and e['alloc'].get(target) == 100, e)
        check(errors, 'next team after the one on turn', await pg.evaluate('__cq.game.turn') == teams[1])
        check(errors, 'the team card shows the points after closing', '100' in await pg.inner_text('#scorebar [data-team="%s"]' % target))
        check(errors, 'pass state gone with the answer', await pg.evaluate('__cq.game.pass') is None)

        # --- true/false: one wrong tap ends it with no points
        await at_speed(pg, 1); await open_tile(pg, tile(tf))
        check(errors, '"Keine Antwort" not before the time is up', await pg.locator('#noAnsBtn.hidden').count() == 1); await at_speed(pg)
        await pg.wait_for_selector('#qclock.c-over', timeout=40000); await idle(pg)
        check(errors, 'time up: "Keine Antwort" appears, the options can still be tapped', await pg.locator('#noAnsBtn:not(.hidden)').count() == 1
              and await pg.locator('#questionOpts button.qopt:not([disabled])').count() == 2)
        await pg.keyboard.press('a')   # "wahr" is wrong
        await pg.wait_for_function('document.querySelector("#qcard").classList.contains("flipped")'); await idle(pg)
        check(errors, 'true/false: wrong tap turns the card with "Keine Punkte"', 'Keine Punkte' in await pg.inner_text('#awardBar'))
        await pg.screenshot(path=SH + '05_tf_none.png')
        await pg.click('.award-done-go'); await idle(pg)
        e = await pg.evaluate('id => __cq.game.played[id]', tf)
        check(errors, 'true/false recorded without points and without passing', e is not None and all(v == 0 for v in e['alloc'].values()) and 'ps' not in e, e)

        # --- open question: every other team once, then the award goes to the last team
        before = await scores()
        await open_tile(pg, tile(op))
        await pg.click('#passBtn'); await idle(pg)
        await at_speed(pg, 1); await pg.click('#passBtn'); await pg.wait_for_timeout(500)
        one = await pg.evaluate('''() => ({ names: [...document.querySelectorAll('#qreel .qreel-name')].map(x => x.textContent),
          moving: document.querySelector('#qreel .qreel-strip').getAnimations().length })''')
        left = await pg.evaluate('__cq.game.teams.filter(t => t.id !== __cq.game.turn && !__cq.game.pass.teams.slice(0, 1).includes(t.id))[0].name')
        check(errors, 'only one team left: no draw, its name shows at once', one['moving'] == 0 and [n for n in one['names'] if n] == [left], one, left)
        await pg.screenshot(path=SH + '05b_pass_one.png'); await at_speed(pg)
        await idle(pg)
        check(errors, 'open question: passed to both other teams, then no more', await pg.evaluate('__cq.game.pass.teams.length') == 2 and await pg.locator('#passBtn.hidden').count() == 1)
        last = await pg.evaluate('__cq.game.pass.teams[1]')
        await reveal(pg); await idle(pg)
        main = pg.locator('#awardBar .award-main .award-btn')
        lname = await pg.evaluate('id => __cq.game.teams.find(t => t.id === id).name', last)
        check(errors, 'answer side: the main button is for the team that has it', await main.count() == 1 and lname in await main.inner_text(), await main.inner_text())
        await pg.screenshot(path=SH + '06_open_award.png')
        await main.click(); await idle(pg)
        after = await scores()
        i = teams.index(last)
        check(errors, 'full value for the team after two passes', after[i] - before[i] == 100 and await pg.evaluate('id => __cq.game.played[id].ps.length', op) == 2, before, after)

        # --- undo of a right tap goes back to the question
        await pg.evaluate('id => { __cq.game.turn = id; __cq.render(); }', teams[0])
        await open_tile(pg, tile(mc3))
        await pg.keyboard.press('b'); await pg.wait_for_function('document.querySelector("#qcard").classList.contains("flipped")')
        await pg.keyboard.press('z'); await idle(pg)
        check(errors, 'undo after a right tap: back on the question, points gone, options tappable',
              await pg.evaluate('id => !__cq.game.played[id]', mc3) and not await pg.evaluate('document.querySelector("#qcard").classList.contains("flipped")')
              and await pg.locator('#questionOpts button.qopt:not([disabled])').count() == 4 and await pg.evaluate('__cq.layerOpen("question")'))

        # --- second chance: after a wrong tap, before the first pass
        await pg.evaluate('id => { __cq.settings.powerUps = true; __cq.game.pu[id] = "second"; __cq.render(); }', teams[0])
        await pg.keyboard.press('Escape'); await idle(pg)
        await open_tile(pg, tile(mc3))
        check(errors, 'second chance not before the team answered (options)', await pg.locator('#puAction .qpu-act').count() == 0)
        await pg.keyboard.press('a')
        check(errors, 'after a wrong tap: second chance and "Weitergeben"', await pg.locator('#puAction .qpu-act.pk-second').count() == 1 and await pg.locator('#passBtn:not(.hidden)').count() == 1)
        await pg.screenshot(path=SH + '07_second_or_pass.png')
        await pg.click('#puAction .qpu-act'); await pg.locator('.modal .btn.primary').click()
        await idle(pg)
        check(errors, 'second chance used: the same team taps again, no pass meanwhile',
              await pg.locator('#questionOpts button.qopt:not([disabled])').count() == 3 and await pg.locator('#passBtn.hidden').count() == 1 and await pg.evaluate('__cq.game.second !== null'),
              await pg.locator('#questionOpts button.qopt:not([disabled])').count(), await pg.locator('#passBtn.hidden').count(), await pg.evaluate('JSON.stringify([__cq.game.second, __cq.game.pass])'))
        await pg.keyboard.press('c'); await idle(pg)
        check(errors, 'second wrong tap: one pass left (4 options + second chance)', await pg.locator('#passBtn:not(.hidden)').count() == 1)
        await pg.keyboard.press('w'); await idle(pg)
        check(errors, 'key W passes on; no second chance button after a pass', await pg.evaluate('__cq.game.pass.teams.length') == 1 and await pg.locator('#puAction .qpu-act').count() == 0)
        await pg.keyboard.press('d'); await pg.wait_for_function('document.querySelector("#qcard").classList.contains("flipped")'); await idle(pg)
        e = await pg.evaluate('id => __cq.game.played[id]', mc3)
        check(errors, 'last option wrong: no points, second chance and pass recorded', e['sc'] == teams[0] and len(e['ps']) == 1 and all(v == 0 for v in e['alloc'].values()), e)
        await pg.keyboard.press('Enter'); await idle(pg)

        # --- "Keine Antwort": nothing struck, the question can go on; undo takes it back
        await pg.evaluate('__cq.settings.timer = 0')   # without a countdown "Keine Antwort" is there from the start
        na = await pg.evaluate('(() => { const it = __cq.quiz.categories[4].items[0]; it.type = "mc"; it.opts = [{t:"X",ok:true},{t:"Y",ok:false},{t:"Z",ok:false}]; __cq.render(); return it.id; })()')
        await open_tile(pg, tile(na))
        await pg.click('#noAnsBtn')
        check(errors, '"Keine Antwort": nothing struck, no more taps, "Weitergeben" and "Antwort zeigen" appear',
              await pg.evaluate('__cq.game.pass && __cq.game.pass.miss && __cq.game.pass.struck.length === 0') and await pg.locator('#questionOpts button.qopt:not([disabled])').count() == 0
              and await pg.locator('#passBtn:not(.hidden)').count() == 1 and await pg.locator('#revealBtn:not(.hidden)').count() == 1 and 'keine Antwort' in await pg.inner_text('#snackText'))
        await pg.screenshot(path=SH + '08_no_answer.png')
        await pg.keyboard.press('z'); await idle(pg)
        check(errors, 'undo: options tappable again', await pg.locator('#questionOpts button.qopt:not([disabled])').count() == 3 and await pg.locator('#noAnsBtn:not(.hidden)').count() == 1)
        await pg.keyboard.press('Escape'); await idle(pg)

        # --- true/false after "Keine Antwort": it can be passed on, but a held second chance is not offered (Tim, 26.12.2026)
        two = await pg.evaluate('(() => { const it = __cq.quiz.categories[4].items[1]; it.type = "tf"; it.tf = true; __cq.game.pu[__cq.game.turn] = "second"; __cq.render(); return it.id; })()')
        await open_tile(pg, tile(two))
        await pg.click('#noAnsBtn'); await idle(pg)
        check(errors, 'true/false, "Keine Antwort": "Weitergeben", no second chance, the team keeps it', await pg.locator('#passBtn:not(.hidden)').count() == 1
              and await pg.locator('#puAction .qpu-act').count() == 0 and await pg.evaluate('__cq.game.pu[__cq.game.turn]') == 'second')
        await pg.screenshot(path=SH + '09_tf_no_answer.png')
        await pg.keyboard.press('z'); await idle(pg)
        await pg.evaluate('delete __cq.game.pu[__cq.game.turn]; __cq.render()')
        await pg.keyboard.press('Escape'); await idle(pg)
        await pg.evaluate('__cq.settings.timer = 30')

        # --- "all teams answer": options stay plain, no passing
        await pg.evaluate('__cq.settings.allAnswer = true')
        rest = await pg.evaluate('(() => { const it = __cq.quiz.categories[0].items[1]; it.type = "mc"; it.opts = [{t:"X",ok:true},{t:"Y",ok:false},{t:"Z",ok:false}]; __cq.render(); return it.id; })()')
        await open_tile(pg, tile(rest))
        check(errors, '"all teams answer": no tapping, no passing, no team frame', await pg.locator('#questionOpts.taps').count() == 0 and await pg.locator('#passBtn.hidden').count() == 1
              and await frame() is None and await pg.locator('#revealBtn:not(.hidden)').count() == 1)
        await pg.keyboard.press('Escape'); await idle(pg)
        await pg.evaluate('__cq.settings.allAnswer = false')

        # --- narrow screen
        await pg.set_viewport_size({'width': 600, 'height': 900})
        await open_tile(pg, tile(rest))
        await pg.keyboard.press('b'); await idle(pg)
        await pg.screenshot(path=SH + '08_narrow.png')
        await b.close()
    print('errors', errors)
    if errors: raise SystemExit(1)

asyncio.run(main())
