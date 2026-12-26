"""The screen rests when nothing visibly moves (Dec 2026, docs/design.md "Flüssig und sparsam"). Every endless or stuck animation makes
the iPad draw picture after picture; behind the blur of an open question it even had the whole board blurred anew each time. Checked:
entry animations let go of their element, nothing runs behind an open layer and it comes back afterwards, moving parts of the big
power-up moments are pictures of their own (no endless animation inside a drawing), the countdown line is a layer of its own."""
import asyncio
from playwright.async_api import async_playwright
from _common import URL, CHROME, check, start_game, open_tile, idle, reveal
errors = []

NAMES = "a => (a.animationName || 'script') + ' @' + ((e => e ? e.id || e.getAttribute('class') || e.tagName : '')(a.effect.target)) + (a.effect.pseudoElement || '')"
# an animation that is over but still listed holds its last picture ("both"/"forwards"): the element stays a layer of its own for good
STUCK = "() => document.getAnimations().filter(a => a.playState === 'finished').map(%s)" % NAMES
BEHIND = "() => document.getAnimations().filter(a => a.effect.target && a.effect.target.closest('#app')).map(%s)" % NAMES
INSIDE = "() => document.getAnimations().filter(a => a.effect.target && a.effect.target.ownerSVGElement && a.effect.getComputedTiming().iterations === Infinity).map(%s)" % NAMES

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 1366, 'height': 1024}, locale='de-DE')
        pg = await ctx.new_page()
        pg.on('pageerror', lambda e: errors.append(('pageerror', str(e))))
        await pg.goto(URL); await start_game(pg)
        await pg.evaluate('() => { __cq.settings.timer = 0; __cq.game.jokers = []; }')
        stuck = await pg.evaluate(STUCK); check(errors, 'board after its entry: no stuck animation', stuck == [], stuck[:3])
        await pg.evaluate("() => { const g = __cq.game; g.pu = { [g.teams[0].id]: 'turbo', [g.teams[1].id]: 'extra' }; __cq.render(); }")
        # the flame of a streak, as the board shows it from 3 right answers on
        await pg.evaluate("() => { const s = document.querySelector('#scorebar .team-streak'); s.classList.remove('hidden'); s.querySelector('b').textContent = '3'; }")
        waves = await pg.evaluate(BEHIND)
        check(errors, 'board: badges pulse, the flame flickers', sum('pu-wave' in x for x in waves) == 2 and any('streak-flicker' in x for x in waves), waves)
        await open_tile(pg, pg.locator('#board .tile:not(.used)').first)
        behind = await pg.evaluate(BEHIND); check(errors, 'open question: nothing moves behind the blur', behind == [], behind)
        stuck = await pg.evaluate(STUCK); check(errors, 'open question: no stuck animation', stuck == [], stuck[:3])
        check(errors, 'the countdown line and the open layer are layers of their own', await pg.evaluate("() => [getComputedStyle(document.getElementById('qtimerBar')).willChange, getComputedStyle(document.getElementById('quizOverlay')).willChange]") == ['transform', 'opacity'])
        await reveal(pg); await idle(pg)
        behind = await pg.evaluate(BEHIND); check(errors, 'answer side: nothing moves behind the blur', behind == [], behind)
        await pg.keyboard.press('Escape'); await idle(pg)
        check(errors, 'card closed: the badges pulse again', sum('pu-wave' in x for x in await pg.evaluate(BEHIND)) == 2)
        for kind in ('turbo', 'second', 'swap', 'extra', 'radar'):
            await pg.evaluate("k => __cq.showPuReveal(k, 'Team 1', 'Text', { read: 60000 })", kind); await pg.wait_for_timeout(2500)
            inside = await pg.evaluate(INSIDE); check(errors, 'big moment %s: no endless animation inside a drawing' % kind, inside == [], inside)
        await pg.keyboard.press('Escape'); await idle(pg)
        for kind in ('turbo', 'second', 'swap', 'extra', 'radar'):
            await pg.evaluate("k => { const g = __cq.game; g.pu = { [g.teams[0].id]: k }; __cq.render(); document.querySelector('.pu-badge').click(); }", kind)
            await pg.wait_for_selector('.pu-modal .pu-emb.idle'); await pg.wait_for_timeout(800)
            inside = await pg.evaluate(INSIDE); moves = await pg.evaluate("() => document.querySelector('.pu-modal .pu-emb').getAnimations({ subtree: true }).length")
            check(errors, 'badge window %s: the symbol moves, nothing endless inside a drawing' % kind, inside == [] and moves > 0, inside, moves)
            await pg.keyboard.press('Escape'); await idle(pg)
        await b.close()
    print('errors', errors)

asyncio.run(main())
if errors: raise SystemExit(1)
