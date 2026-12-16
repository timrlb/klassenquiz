"""Formulas, structures and code in quiz texts (01b-formula.js): the test quiz from tests/formeln-test.json on the question card,
in the teacher key (screen, PDF of the Home Screen app, file for the phone) and in the editor preview; the parser with its edge cases
($ as currency, escapes, broken formulas); table import with | and ; inside formulas and code, and tables copied from chat pages."""
import asyncio, json, pathlib
from playwright.async_api import async_playwright
from _common import URL, SHOTS, CHROME, check, start_game, open_tile, idle
SH = SHOTS + 'formulas_'
QUIZ = (pathlib.Path(__file__).parent / 'formeln-test.json').read_text(encoding='utf-8')
errors = []
PARTS = '(s) => __cq.fxParse(s).map(p => p.k === "t" ? "t:" + p.s : p.k === "m" ? (p.display ? "D:" : "m:") + p.tex : p.k === "mol" ? "mol:" + p.code : (p.block ? "B" : "c") + ":" + p.lang + ":" + p.code)'

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 1366, 'height': 1024}, locale='de-DE', accept_downloads=True)
        pg = await ctx.new_page()
        pg.on('pageerror', lambda e: errors.append(('pageerror', str(e))))
        pg.on('console', lambda m: errors.append((m.type, m.text)) if m.type == 'error' and '404' not in m.text else None)
        wait = pg.wait_for_timeout
        await pg.goto(URL); await pg.wait_for_function('document.body.classList.contains("ready")'); await wait(500)

        # Parser
        parts = lambda s: pg.evaluate(PARTS, s)
        check(errors, 'plain text stays one part', await parts('Was ist 5 + 3?') == ['t:Was ist 5 + 3?'])
        check(errors, 'inline and display formulas', await parts('a \\(\\frac{1}{2}\\) b \\[x^2\\] c') == ['t:a ', 'm:\\frac{1}{2}', 't: b ', 'D:x^2', 't: c'])
        check(errors, 'dollar formulas', await parts('$x+1$ und $$y$$') == ['m:x+1', 't: und ', 'D:y'])
        check(errors, 'dollar as currency stays text', await parts('Kostet 5 $ oder $10 und $5 oder $6.') == ['t:Kostet 5 $ oder $10 und $5 oder $6.'], await parts('Kostet 5 $ oder $10 und $5 oder $6.'))
        check(errors, 'escaped dollar', await parts('\\$5') == ['t:$5'])
        check(errors, 'chemistry without brackets, nested braces', await parts('\\ce{SO4^{2-}} ist') == ['m:\\ce{SO4^{2-}}', 't: ist'])
        check(errors, 'structure, also inside math brackets', await parts('\\smiles{CCO} \\(\\smiles{c1ccccc1}\\)') == ['mol:CCO', 't: ', 'mol:c1ccccc1'])
        check(errors, 'code inline and as block with language', await parts('`x = 1` und\n```Python\nprint(1)\n```') == ['c::x = 1', 't: und\n', 'B:python:print(1)'])
        check(errors, 'no formula inside code', await parts('`\\(x\\)`') == ['c::\\(x\\)'])
        check(errors, 'unclosed brackets stay text', await parts('Ein \\( ohne Ende und ` allein') == ['t:Ein \\( ohne Ende und ` allein'])
        check(errors, 'plain text of a formula', (await pg.evaluate('__cq.fxText("\\\\(\\\\frac{1}{25}\\\\)")')).strip() == '1/25', 'fractions read as 1/25')

        # Table import: | inside formulas and code in a Markdown table, ; inside formulas and code between options, a cell with <br>
        md = ('| Kategorie | Punkte | Typ | Frage | Antwort |\n|---|---|---|---|---|\n'
              '| Mathe | 100 | offen | Was ist \\(|-3|\\)? | \\(3\\) |\n'
              '| Mathe | 200 | mc | Welcher Term? | *\\(a\\;b\\); \\(x;y\\); `int x = 1;`; d |\n'
              '| Info | 100 | offen | Ausgabe?<br>```python<br>if a or b:<br>    print(1)<br>``` | `1` |\n'
              '| Info | 200 | offen | Was macht `a || b`? | oder &amp; mehr |\n')
        r = await pg.evaluate('(t) => { const p = __cq.parseTable(t); return p && p.cats.map(c => [...c.byPts.values()].map(i => i.type === "mc" ? i.opts.map(o => (o.ok ? "*" : "") + o.t).join(" ~ ") : i.q + " => " + i.a)); }', md)
        check(errors, 'markdown: | inside a formula', r and r[0][0] == 'Was ist \\(|-3|\\)? => \\(3\\)', r)
        check(errors, 'options: ; inside formulas and code', r and r[0][1] == '*\\(a\\;b\\) ~ \\(x;y\\) ~ `int x = 1;` ~ d', r)
        check(errors, 'markdown: code block with <br> and indentation', r and r[1][0] == 'Ausgabe?\n```python\nif a or b:\n    print(1)\n``` => `1`', r)
        check(errors, 'markdown: | inside code, entities', r and r[1][1] == 'Was macht `a || b`? => oder & mehr', r)
        html = ('<table><tr><th>Kategorie</th><th>Punkte</th><th>Frage</th><th>Antwort</th></tr><tr><td>Mathe</td><td>100</td>'
                '<td>Bruch <span class="katex"><span class="katex-mathml"><math><semantics><mrow><mfrac><mn>1</mn><mn>2</mn></mfrac></mrow>'
                '<annotation encoding="application/x-tex">\\frac{1}{2}</annotation></semantics></math></span><span class="katex-html">12</span></span>?</td>'
                '<td><code>python&lt;br&gt;print(1)&lt;br&gt;</code></td></tr></table>')
        tsv = await pg.evaluate('(h) => __cq.htmlTableToTsv(h)', html)
        check(errors, 'copied chat table: formula and code back to source', tsv.split('\n', 1)[1] == 'Mathe\t100\tBruch \\(\\frac{1}{2}\\)?\t"```python\nprint(1)\n```"', tsv)
        prompt = await pg.evaluate('__cq.aiPrompt({ topic: "Brüche", audience: "Klasse 6", lang: "de", cats: 6, points: "100, 200", mixed: true, notes: "" })')
        check(errors, 'AI prompt explains the notation, music too', all(x in prompt for x in ['\\(\\frac{1}{25}\\)', '\\ce{', '\\smiles{CCO}', '```python', '```abc<br>']), prompt[-400:])

        # Older quizzes look as before: no formula elements in the sample quiz
        await pg.evaluate('__cq.settings.timer = 0; __cq.settings.jokers = false; __cq.settings.powerUps = false')
        # Import the test quiz
        await pg.evaluate('(t) => { const f = new File([t], "Klassenquiz - Formeln, Chemie und Code (Test).json", { type: "application/json" }); const dt = new DataTransfer(); dt.items.add(f); const inp = document.getElementById("importInput"); inp.files = dt.files; inp.dispatchEvent(new Event("change")); }', QUIZ)
        await wait(800)
        check(errors, 'test quiz imported', await pg.evaluate('__cq.quiz.topic') == 'Formeln, Chemie und Code (Test)')
        await pg.click('#drawerClose'); await wait(500)
        await start_game(pg)
        await pg.screenshot(path=SH + '00_board.png')
        ids = await pg.evaluate('__cq.quiz.categories.map(c => c.items[0].id)')
        for n, qid in enumerate(ids):
            await pg.click('.tile[data-id="%s"]' % qid)
            await pg.wait_for_function("document.getElementById('quizOverlay').classList.contains('active')"); await wait(900)
            await pg.screenshot(path=SH + '%d_question.png' % (n + 1))
            front = await pg.evaluate('''() => { const q = document.getElementById('questionText'), o = document.getElementById('questionOpts');
              return { text: q.textContent, katex: q.querySelectorAll('.katex').length + o.querySelectorAll('.katex').length, mol: q.querySelectorAll('svg.fx-mol line').length,
                code: q.querySelectorAll('.fx-code .hljs-keyword').length, codeFont: (q.querySelector('.fx-code') ? getComputedStyle(q.querySelector('.fx-code')).fontFamily : ''),
                over: q.scrollWidth > q.clientWidth + 1 }; }''')
            check(errors, 'card %d: no LaTeX source visible' % (n + 1), '\\(' not in front['text'] and '\\frac' not in front['text'] and '```' not in front['text'] and '\\smiles' not in front['text'], front['text'][:80])
            check(errors, 'card %d: nothing wider than the card' % (n + 1), not front['over'])
            if n in (0, 1): check(errors, 'card %d: formula set by KaTeX' % (n + 1), front['katex'] >= 1, front)
            if n == 2: check(errors, 'card 3: structure drawn', front['mol'] >= 2, front)
            if n == 3: check(errors, 'card 4: code coloured in the code font', front['code'] >= 2 and 'KQ Mono' in front['codeFont'], front)
            await pg.click('#revealBtn'); await wait(900)
            await pg.screenshot(path=SH + '%d_answer.png' % (n + 1))
            back = await pg.evaluate('''() => { const a = document.getElementById('answerText'), n = document.getElementById('answerNote');
              return { text: a.textContent + n.textContent, fx: a.querySelectorAll('.katex,.fx-c').length + n.querySelectorAll('.katex').length }; }''')
            check(errors, 'answer %d: set, no source visible' % (n + 1), back['fx'] >= 1 and '\\(' not in back['text'] and '\\ce' not in back['text'], back)
            if n < 3: await pg.locator('.award-btn').first.click(); await wait(1300)
            else: await pg.click('#closeQuestion'); await wait(600)  # the last one stays open, so no ceremony starts
        # Valenzstrichformel (Tim, 15.12.2026): every atom written out, H included; chains on a right-angled grid
        hs = await pg.evaluate('''() => ['\\\\smiles{OC[C@H]1O[C@@H](O)[C@H](O)[C@@H](O)[C@@H]1O}', '\\\\smiles{[H]OC([H])([H])[H]}', '\\\\smiles{CCO}'].map(s => {
          const d = document.createElement('div'); d.append(__cq.fx(s)); const tx = [...d.querySelectorAll('text')].map(t => t.textContent);
          return [tx.filter(t => t === 'H').length, tx.filter(t => t === 'C').length]; })''')
        check(errors, 'valence formula: all H and C written (glucose, methanol, ethanol)', hs == [[12, 6], [4, 1], [6, 2]], hs)
        grid = await pg.evaluate('''() => { const d = document.createElement('div'); d.append(__cq.fx('\\\\smiles{CC(C)CO}')); const ls = [...d.querySelectorAll('line')];
          return ls.length > 10 && ls.every(l => l.getAttribute('x1') === l.getAttribute('x2') || l.getAttribute('y1') === l.getAttribute('y2')); }''')
        check(errors, 'valence formula: a chain is drawn at right angles (bonds and electron pairs)', grid)
        lp = await pg.evaluate('''() => ['O', 'N', 'Cl', 'C=O'].map(s => { const r = __cq.valenceMarkup(s); const d = document.createElement('div'); d.innerHTML = r.svg;
          return d.querySelectorAll('line').length - d.querySelectorAll('line[stroke="currentColor"]').length; })''')
        check(errors, 'valence formula: free electron pairs as strokes (water 2, ammonia 1, HCl 3, formaldehyde 2)', lp == [2, 1, 3, 2], lp)
        # A long reaction in a narrow line: smaller instead of cut off
        fit = await pg.evaluate('''() => { const d = document.createElement('h2'); d.className = 'qtext'; d.style.cssText = 'width:420px;position:fixed;left:0;top:0';
          d.append(__cq.fx('\\\\ce{C6H12O6 + 6O2 -> 6CO2 + 6H2O}')); document.body.append(d); const w0 = d.querySelector('.katex').getBoundingClientRect().width;
          __cq.fitFx(d); const r = d.querySelector('.katex').getBoundingClientRect(), out = [Math.round(w0), Math.round(r.width), d.querySelector('.fx-m').style.fontSize]; d.remove(); return out; }''')
        check(errors, 'long formula shrinks to fit its line', fit[0] > 420 and fit[1] <= 421 and fit[2].endswith('em'), fit)
        fonts = await pg.evaluate('[document.fonts.check("700 20px \\"KQ Mono\\""), document.fonts.check("20px KaTeX_Main"), document.fonts.check("bold 20px KaTeX_Main")]')
        check(errors, 'code and formula fonts embedded and loaded', all(fonts), fonts)

        # Teacher key on screen, as a PDF page and as the file for the phone
        await pg.click('#menuBtn'); await wait(400)
        await pg.locator('.mitem', has_text='Lehrerschlüssel').click(); await wait(600)
        await pg.screenshot(path=SH + '10_key.png')
        check(errors, 'key: formulas, structure and code', await pg.evaluate("[...['.katex', 'svg.fx-mol', '.fx-code'].map(s => document.querySelectorAll('#keylist ' + s).length)]") >= [3, 1, 1])
        info = await pg.evaluate('''async () => { const pages = await __cq.keyPages(1.5, cv => { const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let dark = 0;
            for (let i = 0; i < d.length; i += 4) if (d[i] < 120 && d[i + 1] < 120) dark++; return { url: cv.toDataURL('image/png'), dark }; }); return pages; }''')
        import base64
        open(SH + '11_key_pdf_page.png', 'wb').write(base64.b64decode(info[0]['url'].split(',')[1]))
        check(errors, 'PDF page painted', len(info) >= 1 and info[0]['dark'] > 5000, len(info), info[0]['dark'])
        ops = await pg.evaluate('''() => { const pr = document.getElementById('printable'); return [pr.querySelectorAll('.katex svg').length, pr.querySelectorAll('svg.fx-mol').length]; }''')
        check(errors, 'key has root signs and arrows (svg) and a structure to paint', ops[0] >= 2 and ops[1] >= 1, ops)
        async with pg.expect_download() as dl:
            await pg.click('#shareKeyBtn')
        d = await dl.value; html = open(await d.path(), encoding='utf-8').read()
        check(errors, 'phone file: formulas as MathML, structure as SVG, code coloured, no scripts', '<math' in html and 'katex-html' not in html and 'fx-mol' in html and 'hljs-keyword' in html and '<script' not in html, len(html))
        check(errors, 'phone file stays small (no fonts)', len(html) < 200000, len(html))
        kp = await ctx.new_page(); await kp.set_content(html); await wait(400)
        await kp.screenshot(path=SH + '12_phone_file.png', full_page=True); await kp.close()
        await pg.click('#closeTeacher'); await wait(400)

        # Editor: formulas finished in the field, note on a broken one
        await pg.click('#menuBtn'); await wait(400)
        await pg.locator('.mitem', has_text='Quiz bearbeiten').click(); await wait(500)
        await pg.locator('.qsum').first.click(); await wait(500)
        ta = pg.locator('.qedit .fx-rich').first
        check(errors, 'editor shows the formula in the field', await pg.locator('.qedit .fx-rich .fx-chip .katex').count() >= 2)
        await ta.fill('Kaputt: \\(\\frac{1}{\\) und \\smiles{C((C}'); await wait(600)
        await ta.evaluate('t => t.blur()'); await wait(200)
        errs = await pg.locator('.fx-prev-errs li').all_inner_texts()
        check(errors, 'editor names broken formula and structure', len(errs) == 2 and errs[0].startswith('Formel nicht lesbar') and errs[1].startswith('Strukturformel'), errs)
        check(errors, 'broken parts red in the field', await ta.locator('.fx-chip.bad').count() == 2)
        await pg.screenshot(path=SH + '20_editor.png')
        await ta.fill('Ohne Formel'); await wait(600)
        check(errors, 'notes gone with the formulas', await ta.locator('.fx-chip').count() == 0 and await pg.locator('.fx-prev.hidden').count() == 1)
        print('errors', errors)
        await b.close()
asyncio.run(main())
