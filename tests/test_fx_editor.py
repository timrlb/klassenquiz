"""Editor tool bar (13b-fxedit.js, 13c-moledit.js): every text field has a bar with Formel, Chemie, Code, Sonderzeichen.
Insert a formula (MathLive), a chemical equation, a structure from the list (tab of "Chemie"), code (language and inline/block
worked out) and special characters into question, answer and MC option; tap a part in the preview to correct or remove exactly
that part. Every molecule of the list renders. Screenshots of every window go to shots/fxedit_*.png."""
import asyncio
from playwright.async_api import async_playwright
from _common import URL, SHOTS, CHROME, check
SH = SHOTS + 'fxedit_'
errors = []

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 1366, 'height': 1024}, locale='de-DE')
        pg = await ctx.new_page()
        pg.on('pageerror', lambda e: errors.append(('pageerror', str(e))))
        pg.on('console', lambda m: errors.append((m.type, m.text)) if m.type == 'error' and '404' not in m.text else None)
        wait = pg.wait_for_timeout
        await pg.goto(URL); await pg.wait_for_function('document.body.classList.contains("ready")'); await wait(500)

        # Structures: every list entry renders
        r = await pg.evaluate('''() => { const bad = []; let n = 0;
          for (const [, items] of __cq.MOL_LIST) for (const [name, s] of items) { n++;
            const d = document.createElement('div'); d.append(__cq.fx('\\\\smiles{' + s + '}'));
            if (d.querySelector('.fx-err') || !d.querySelector('svg')) bad.push(name); }
          return { bad, n }; }''')
        check(errors, 'all list molecules render', not r['bad'] and r['n'] >= 100, r['n'], r['bad'][:8])
        # Code language guessed (Java and Python first)
        g = await pg.evaluate('''() => [
          'for i in range(3):\\n    print(i)',
          'public class A {\\n  public static void main(String[] args) {\\n    System.out.println("Hi");\\n  }\\n}',
          'SELECT name FROM schueler\\nWHERE klasse = \\'8a\\';',
          'int x = 5;\\nif (x > 3) {\\n    x++;\\n}'].map(__cq.fxCodeGuess)''')
        check(errors, 'code language guessed: Python, Java, SQL, Java for a C-like snippet', g == ['python', 'java', 'sql', 'java'], g)

        # Editor of the first question
        await pg.evaluate('__cq.settings.jokers = false; __cq.settings.powerUps = false')
        await pg.click('#menuBtn'); await wait(400)
        await pg.locator('.mitem', has_text='Quiz bearbeiten').click(); await wait(500)
        await pg.locator('.qsum').first.click(); await wait(500)
        ta = pg.locator('.qedit textarea').first
        await ta.fill('Gleichung: '); await wait(300)
        end = lambda f: f.evaluate('t => { t.focus(); t.setSelectionRange(t.value.length, t.value.length); t.blur(); }')
        await end(ta)
        tools = await pg.locator('.qedit .fx-bar').first.inner_text()
        check(errors, 'every text field has the tool bar with four tools, no subjects', await pg.locator('.qedit .fx-bar').count() >= 2 and tools.split() == ['√x', 'Formel', 'H₂O', 'Chemie', '</>', 'Code', 'Ωé', 'Sonderzeichen'], tools.split())
        async def tool(name, n=0):
            await pg.locator('.qedit .fx-bar').nth(n).locator('.fx-tool', has_text=name).click(); await wait(700)
        async def ok():
            await pg.locator('.modal-actions .btn.primary').click(); await wait(500)
        q = lambda: pg.evaluate('__cq.quiz.categories[0].items[0].q')
        await pg.screenshot(path=SH + '01_toolbar.png')

        # Chemistry
        await tool('Chemie')
        check(errors, 'chemistry: two tabs, equation first', await pg.locator('.fxe-seg .segbtn').all_inner_texts() == ['Formel & Reaktion', 'Strukturformel'] and await pg.locator('.fxe-chem').is_visible())
        inp = pg.locator('.fxe-chem')
        await inp.type('2H2 + O2'); await pg.locator('.fxe-key', has_text='→').first.click(); await inp.type('2H2O'); await wait(300)
        check(errors, 'chemistry: live preview with subscripts and arrow', await pg.locator('.fxe-prev .katex').count() == 1 and await pg.locator('.fxe-prev .katex svg').count() >= 1 and await pg.locator('.fxe-prev .msupsub').count() >= 2)
        await pg.screenshot(path=SH + '02_chem.png')
        await ok()
        check(errors, 'chemistry inserted at the cursor', await q() == 'Gleichung: \\ce{2H2 + O2 -> 2H2O}', await q())

        # Formula with MathLive
        await end(ta)
        await tool('Formel')
        check(errors, 'formula: MathLive field and on-screen keyboard', await pg.locator('.fxe-mf math-field').count() == 1 and await pg.evaluate('!!(window.mathVirtualKeyboard && window.mathVirtualKeyboard.visible)'))
        await pg.locator('.fxe-mf math-field').click(); await wait(200)
        await pg.keyboard.type('x='); await wait(100)
        await pg.evaluate('() => { const mf = document.querySelector(".fxe-mf math-field"); mf.executeCommand(["insert", "\\\\frac{1}{2}"]); }'); await wait(300)
        prev = await pg.locator('.fxe-prev .katex .mfrac').count()
        src = await pg.locator('.fxe-src').input_value()
        check(errors, 'formula: preview shows the fraction, source follows', prev == 1 and src.replace(' ', '') == 'x=\\frac{1}{2}', prev, src)
        await pg.screenshot(path=SH + '03_formula.png')
        await ok()
        check(errors, 'formula inserted as \\( … \\)', (await q()).endswith('\\(x=\\frac{1}{2}\\)'), await q())
        check(errors, 'keyboard hidden after the window', not await pg.evaluate('window.mathVirtualKeyboard.visible'))

        # Structure from the list (tab of Chemie)
        await end(ta)
        await tool('Chemie')
        await pg.locator('.fxe-seg .segbtn', has_text='Strukturformel').click(); await wait(300)
        check(errors, 'structure tab: list only (no drawing, no SMILES field)', await pg.locator('.mol-list').is_visible() and await pg.locator('.mol-canvas, .fxe-smiles').count() == 0)
        await pg.locator('.mol-pane input[type=search]').fill('ethanol'); await wait(200)
        lt = await pg.locator('.mol-list').inner_text()
        check(errors, 'search shows only matching groups, no stray text', 'null' not in lt and 'alkohole' in lt.lower(), lt)
        await pg.locator('.mol-chip:text-is("Ethanol")').click(); await wait(400)
        check(errors, 'structure: preview', await pg.locator('.fxe-prev svg.fx-mol').count() == 1)
        await pg.screenshot(path=SH + '04_mol_list.png')
        await ok()
        check(errors, 'structure inserted', (await q()).endswith(' \\smiles{CCO}'), await q())

        # Correct the structure: tapping opens the list tab, another substance replaces only it
        await pg.locator('.fx-prev .fx-s.fx-tap').click(); await wait(700)
        check(errors, 'tapping a structure opens the structure tab with it chosen', await pg.locator('.mol-list').is_visible() and await pg.locator('.mol-chip.on').inner_text() == 'Ethanol')
        await pg.locator('.mol-pane input[type=search]').fill('methanol'); await wait(200)
        await pg.locator('.mol-chip:text-is("Methanol")').click(); await wait(300)
        await pg.locator('.modal-actions .btn.primary', has_text='Übernehmen').click(); await wait(500)
        qq = await q()
        check(errors, 'only that part replaced', qq == 'Gleichung: \\ce{2H2 + O2 -> 2H2O} \\(x=\\frac{1}{2}\\) \\smiles{CO}', qq)

        # Code: short line in the sentence, several lines as a block with the language found
        a = pg.locator('.qedit textarea').nth(1)
        await a.fill('Lösung: '); await end(a)
        await tool('Code', 1)
        await pg.locator('.fxe-code').fill('print(x)'); await wait(200)
        check(errors, 'code: short line goes into the sentence', 'im Satz' in await pg.locator('.fxe-found').inner_text())
        await ok()
        await a.fill(await pg.evaluate('__cq.quiz.categories[0].items[0].a') + ' gibt aus:'); await end(a)
        await tool('Code', 1)
        await pg.locator('.fxe-code').fill('for i in range(3):\n    print(i)'); await wait(300)
        found = await pg.locator('.fxe-found').inner_text()
        check(errors, 'code: coloured preview, language and block named', await pg.locator('.fxe-prev .hljs-keyword').count() >= 1 and 'Python' in found and 'Block' in found, found)
        await pg.screenshot(path=SH + '05_code.png')
        await ok()
        ans = await pg.evaluate('__cq.quiz.categories[0].items[0].a')
        check(errors, 'code: inline and block', ans == 'Lösung: `print(x)` gibt aus:\n```python\nfor i in range(3):\n    print(i)\n```', ans)

        # Special characters into the answer
        await tool('Sonderzeichen', 1)
        await pg.locator('.fxe-tabs .segbtn', has_text='Lautschrift').click(); await wait(100)
        for c in ['ð', 'ə']:
            await pg.locator('.fxe-key', has_text=c).first.click()
        await pg.screenshot(path=SH + '06_chars.png')
        await ok()
        ans = await pg.evaluate('__cq.quiz.categories[0].items[0].a')
        check(errors, 'characters inserted as they are', ans.endswith('```\nðə'), ans)

        # Tap the formula in the preview: MathLive with the formula, apply a change, only it changes
        await pg.locator('.fx-prev-part').first.locator('.fx-m.fx-tap').nth(1).click(); await wait(800)
        val = await pg.evaluate('document.querySelector(".fxe-mf math-field").value')
        check(errors, 'tapping a formula opens it filled in', val.replace(' ', '') == 'x=\\frac{1}{2}', val)
        await pg.evaluate('() => { const mf = document.querySelector(".fxe-mf math-field"); mf.value = "x=\\\\frac{1}{4}"; mf.dispatchEvent(new Event("input")); }'); await wait(300)
        await pg.locator('.modal-actions .btn.primary', has_text='Übernehmen').click(); await wait(500)
        qq = await q()
        check(errors, 'formula corrected in place', qq == 'Gleichung: \\ce{2H2 + O2 -> 2H2O} \\(x=\\frac{1}{4}\\) \\smiles{CO}', qq)
        # Remove the chemistry part
        await pg.locator('.fx-prev-part').first.locator('.fx-m.fx-tap').first.click(); await wait(500)
        check(errors, 'chemistry opens with its text', await pg.locator('.fxe-chem').input_value() == '2H2 + O2 -> 2H2O')
        await pg.locator('.modal-actions .btn', has_text='Entfernen').click(); await wait(400)
        qq = await q()
        check(errors, 'remove takes out only that part', qq.startswith('Gleichung: \\(x=\\frac{1}{4}\\)'), qq)

        # An older unit part (\pu) opens in the chemistry window and keeps its command
        await ta.fill('g = \\pu{9,81 m/s^2}'); await wait(600)
        await pg.locator('.fx-prev .fx-m.fx-tap').first.click(); await wait(500)
        check(errors, 'unit part opens with its text', await pg.locator('.fxe-chem').input_value() == '9,81 m/s^2')
        await pg.locator('.fxe-chem').fill('9,8 m/s^2'); await wait(200)
        await pg.locator('.modal-actions .btn.primary', has_text='Übernehmen').click(); await wait(500)
        check(errors, 'unit part stays \\pu', await q() == 'g = \\pu{9,8 m/s^2}', await q())

        # A broken formula: red in the preview, opens with its source
        await ta.fill('Kaputt: \\(\\frac{1}{\\)'); await wait(600)
        check(errors, 'broken formula marked and tappable', await pg.locator('.fx-prev .fx-err.fx-tap').count() == 1 and 'reparieren' in (await pg.locator('.fx-prev').inner_text()).lower())
        await pg.locator('.fx-prev .fx-err.fx-tap').click(); await wait(700)
        check(errors, 'repair opens the source', await pg.locator('.fxe-details[open] .fxe-src').count() == 1 and await pg.locator('.fxe-src').input_value() == '\\frac{1}{')
        await pg.locator('.fxe-src').fill('\\frac{1}{3}'); await wait(300)
        await pg.locator('.modal-actions .btn.primary').click(); await wait(500)
        check(errors, 'repaired', await q() == 'Kaputt: \\(\\frac{1}{3}\\)', await q())

        # MC option: the bar above the options goes into the option touched last; code there stays inline
        await pg.locator('.qedit .typebar .segbtn', has_text='Multiple Choice').click(); await wait(400)
        opt = pg.locator('.qedit .mcopt input').nth(1)
        await opt.fill('Wasser '); await opt.focus(); await opt.evaluate('t => t.blur()')
        await tool('Chemie', 1)
        await pg.locator('.fxe-chem').fill('H2O'); await ok()
        o1 = await pg.evaluate('__cq.quiz.categories[0].items[0].opts[1].t')
        check(errors, 'MC option got the formula', o1 == 'Wasser \\ce{H2O}', o1)
        opt = pg.locator('.qedit .mcopt input').nth(2)
        await opt.fill(''); await opt.focus(); await opt.evaluate('t => t.blur()')
        await tool('Code', 1)
        await pg.locator('.fxe-code').fill('System.out.println("Hallo Welt");'); await ok()
        o2 = await pg.evaluate('__cq.quiz.categories[0].items[0].opts[2].t')
        check(errors, 'code in an option is inline even when long', o2 == '`System.out.println("Hallo Welt");`', o2)
        await pg.screenshot(path=SH + '07_editor_preview.png')
        pt = await pg.locator('.fx-prev').inner_text()
        check(errors, 'preview has no stray "null" text', 'null' not in pt, pt[:200])

        # Narrow screen
        await pg.set_viewport_size({'width': 600, 'height': 900}); await wait(300)
        await pg.screenshot(path=SH + '08_narrow_editor.png')
        bar = await pg.evaluate('(() => { const b = document.querySelector(".qedit .fx-bar"); return b.getBoundingClientRect().right <= document.querySelector(".qedit").getBoundingClientRect().right + 1; })()')
        check(errors, 'narrow: tool bar stays inside the editor', bar)
        await tool('Chemie')
        await pg.locator('.fxe-seg .segbtn', has_text='Strukturformel').click(); await wait(300)
        await pg.screenshot(path=SH + '09_narrow_chem.png')
        wide = await pg.evaluate('document.querySelector(".modal-box").scrollWidth <= document.querySelector(".modal-box").clientWidth + 1')
        check(errors, 'narrow: nothing sticks out sideways', wide)
        await pg.locator('.modal-actions .btn', has_text='Abbrechen').click(); await wait(300)
        print('errors', errors)
        await b.close()
asyncio.run(main())
