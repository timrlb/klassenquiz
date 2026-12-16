"""A3 (Etappe 6, Dec 2026): the explanation as its own field. Open questions keep it in `ex` next to their solution `a`,
multiple choice and true/false in `a` (as before). Checks the card (under the solution, not bold), the editor ("+ Erklärung
hinzufügen", type switch keeps solution and explanation), the teacher key, export and import of a file."""
import asyncio, json
from playwright.async_api import async_playwright
from _common import URL, SHOTS, CHROME, check, start_game, open_tile, idle, reveal
SH = SHOTS + 'explanation_'
errors = []
SETUP = r'''(() => { const q = __cq.quiz, c0 = q.categories[0].items;
  Object.assign(c0[0], { type: 'open', q: 'Warum ist der Himmel blau?', a: 'Rayleigh-Streuung', ex: 'Blaues Licht wird stärker gestreut als rotes: \\(I \\sim \\frac{1}{\\lambda^4}\\)' });
  Object.assign(c0[1], { type: 'mc', q: 'Welcher Stoff ist ein Alkohol?', a: 'Alkohole tragen eine OH-Gruppe.', ex: '', opts: [{ t: '\\smiles{CCO}', ok: true }, { t: '\\smiles{CC(=O)O}', ok: false }, { t: 'Wasser', ok: false }] });
  Object.assign(c0[2], { type: 'open', q: 'Hauptstadt von Frankreich?', a: 'Paris', ex: '' });
  __cq.flush(); __cq.render(); })()'''
ITEM = '(i => { const it = __cq.quiz.categories[0].items[i]; return [it.type, it.a, it.ex]; })'
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 1366, 'height': 1024}, locale='de-DE', accept_downloads=True)
        pg = await ctx.new_page()
        pg.on('pageerror', lambda e: errors.append(('pageerror', str(e))))
        await pg.goto(URL); await pg.wait_for_function('document.body.classList.contains("ready")'); await pg.wait_for_timeout(500)
        seed = await pg.evaluate('(() => { const it = __cq.quiz.categories[2].items[2]; return [__cq.quiz.topic, it.a, it.ex]; })()')
        check(errors, 'sample quiz on a new device: solution and explanation apart', seed[1] == 'Er ist zur Schule gelaufen.' and seed[2].startswith('Bei Bewegung'), seed)
        await pg.evaluate(SETUP); await start_game(pg)
        n = await pg.evaluate('__cq.quiz.categories.length')
        tiles = pg.locator('#board .tile')
        # card: open question, explanation under the solution, smaller and not bold, the formula in it drawn
        await open_tile(pg, tiles.nth(0)); await reveal(pg); await idle(pg)
        st = await pg.evaluate('''(() => { const n = document.getElementById('answerNote'), a = document.getElementById('answerText'), cs = getComputedStyle(n);
          return { shown: !n.classList.contains('hidden'), text: n.textContent, katex: !!n.querySelector('.katex'), w: +cs.fontWeight, fs: parseFloat(cs.fontSize), afs: parseFloat(getComputedStyle(a).fontSize),
            below: n.getBoundingClientRect().top >= a.getBoundingClientRect().bottom }; })()''')
        check(errors, 'open question: explanation shown under the solution', st['shown'] and st['below'] and st['text'].startswith('Blaues Licht') and st['katex'], st)
        check(errors, 'explanation smaller and not bold', st['w'] <= 500 and st['fs'] < st['afs'], st['w'], st['fs'], st['afs'])
        await pg.screenshot(path=SH + '01_open_back.png')
        await pg.click('#closeQuestion'); await idle(pg)
        await open_tile(pg, tiles.nth(n)); await reveal(pg); await idle(pg)
        st = await pg.evaluate('[!document.getElementById("answerNote").classList.contains("hidden"), document.getElementById("answerNote").textContent]')
        check(errors, 'multiple choice: explanation from a', st == [True, 'Alkohole tragen eine OH-Gruppe.'], st)
        await pg.screenshot(path=SH + '02_mc_back.png')
        await pg.click('#closeQuestion'); await idle(pg)
        await open_tile(pg, tiles.nth(2 * n)); await reveal(pg); await idle(pg)
        check(errors, 'no explanation: nothing under the solution', await pg.evaluate('document.getElementById("answerNote").classList.contains("hidden")'))
        await pg.click('#closeQuestion'); await idle(pg)
        # editor
        await pg.click('#menuBtn'); await pg.wait_for_timeout(400)
        await pg.locator('.mitem', has_text='Quiz bearbeiten').click(); await pg.wait_for_timeout(500)
        sums = pg.locator('#drawerBody .qsum')
        await sums.nth(2).click(); await pg.wait_for_timeout(400)
        check(errors, 'empty explanation: only "+ Erklärung hinzufügen"', await pg.locator('#drawerBody .qe-addex').count() == 1 and await pg.locator('#drawerBody .qsec-ex').count() == 0)
        await pg.locator('#drawerBody .qe-addex').click(); await pg.wait_for_timeout(200)
        await pg.keyboard.type('Seit dem Mittelalter.')
        await pg.wait_for_timeout(200)
        check(errors, 'typing in the new field fills ex, the solution stays', await pg.evaluate(ITEM + '(2)') == ['open', 'Paris', 'Seit dem Mittelalter.'], await pg.evaluate(ITEM + '(2)'))
        w = await pg.evaluate('+getComputedStyle(document.querySelector("#drawerBody .qsec-ex .fx-rich")).fontWeight')
        check(errors, 'explanation field not bold in the editor', w <= 500, w)
        await pg.screenshot(path=SH + '03_editor.png')
        # type switch keeps solution and explanation
        await pg.select_option('#drawerBody .qe-type-sel', 'mc'); await pg.wait_for_timeout(250)
        mid = await pg.evaluate(ITEM + '(2)')
        check(errors, 'open -> mc: explanation moves to a', mid == ['mc', 'Seit dem Mittelalter.', ''], mid)
        check(errors, 'mc shows the explanation section', await pg.locator('#drawerBody .qsec-ex').count() == 1)
        await pg.select_option('#drawerBody .qe-type-sel', 'open'); await pg.wait_for_timeout(250)
        back = await pg.evaluate(ITEM + '(2)')
        check(errors, 'mc -> open: solution back, explanation in ex', back == ['open', 'Paris', 'Seit dem Mittelalter.'], back)
        await pg.click('#drawerClose'); await idle(pg)
        # teacher key: both explanations
        await pg.click('#menuBtn'); await pg.wait_for_timeout(400)
        await pg.locator('.mitem', has_text='Lehrerschlüssel').click(); await pg.wait_for_timeout(500)
        notes = await pg.locator('#printable .k-note').all_inner_texts()
        check(errors, 'teacher key (paper) has the explanations', any('Blaues Licht' in x for x in notes) and 'Alkohole tragen eine OH-Gruppe.' in notes and 'Seit dem Mittelalter.' in notes, notes)
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(300)
        # export and import keep ex
        await pg.click('#menuBtn'); await pg.wait_for_timeout(400); await pg.locator('.mitem', has_text='Meine Quizze').click(); await pg.wait_for_timeout(400)
        async with pg.expect_download() as dl:
            await pg.locator('#drawerBody .qz.active .sbtn').first.click(); await pg.locator('.popmenu .popitem', has_text='Als Datei sichern').click()   # "…" menu (Etappe 9)
        d = await dl.value; data = json.loads(open(await d.path(), encoding='utf-8').read())
        its = data['quiz']['categories'][0]['items']
        check(errors, 'export: ex only where there is one', its[0].get('ex', '').startswith('Blaues Licht') and its[2].get('ex') == 'Seit dem Mittelalter.' and 'ex' not in its[1], [i.get('ex') for i in its[:3]])
        before = await pg.evaluate('__cq.store.order.length')
        await pg.evaluate('''(t) => { const f = new File([t], "x.json", { type: "application/json" }); const dt = new DataTransfer(); dt.items.add(f);
          const inp = document.getElementById("importInput"); inp.files = dt.files; inp.dispatchEvent(new Event("change")); }''', json.dumps(data))
        await pg.wait_for_function('__cq.store.order.length === %d' % (before + 1))
        got = await pg.evaluate('__cq.quiz.categories[0].items.slice(0, 3).map(i => [i.type, i.a, i.ex])')
        check(errors, 'import reads ex back', got[2] == ['open', 'Paris', 'Seit dem Mittelalter.'] and got[1][1] == 'Alkohole tragen eine OH-Gruppe.' and got[0][2].startswith('Blaues Licht'), got)
        print('errors', errors)
        await b.close()
asyncio.run(main())
