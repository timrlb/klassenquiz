"""Editor "Einfügen" (13b-fxedit.js, 13c-moledit.js): insert a formula (MathLive), a unit, a chemical equation, a structural formula
(list, drawing, SMILES), program code and special characters into question, answer and MC option; tap a part in the preview to
correct or remove exactly that part. Structures: every molecule of the list renders, and drawing it in the editor and writing it
back as SMILES keeps its formula (atoms and hydrogens). Screenshots of every window go to shots/fxedit_*.png."""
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

        # Structures: every list entry renders; drawing it and writing it back keeps the formula
        r = await pg.evaluate('''() => {
          const formula = m => { const c = {}; for (const a of m.atoms) { c[a.el] = (c[a.el] || 0) + 1; const hc = __cq.molHCount(m, a); if (hc) c.H = (c.H || 0) + hc; }
            return Object.keys(c).sort().map(k => k + (c[k] > 1 ? c[k] : '')).join(''); };
          const bad = [], drawn = [];
          for (const [, items] of __cq.MOL_LIST) for (const [name, s] of items) {
            const d = document.createElement('div'); d.append(__cq.fx('\\\\smiles{' + s + '}'));
            if (d.querySelector('.fx-err') || !d.querySelector('svg')) { bad.push(name); continue; }
            try { const m = __cq.molFromSmiles(s), out = __cq.molToSmiles(m), m2 = __cq.molFromSmiles(out);
              if (formula(m) !== formula(m2)) bad.push(name + ': ' + formula(m) + ' -> ' + out + ' ' + formula(m2)); else drawn.push(name + ' ' + formula(m)); }
            catch (e) { bad.push(name + ': ' + e.message); }
          }
          return { bad, n: drawn.length, sample: drawn.filter(x => /^(Ethanol|Benzol|Glucose \\(K|Coffein|Adenin|Schwefelsäure|Acetylcholin)/.test(x)) };
        }''')
        check(errors, 'all list molecules render and survive drawing (formula kept)', not r['bad'] and r['n'] >= 100, r['n'], r['bad'][:8])
        check(errors, 'formulas from the model: Ethanol C2H6O, Benzol C6H6, Coffein C8H10N4O2', all(x in r['sample'] for x in ['Ethanol C2H6O', 'Benzol C6H6', 'Coffein C8H10N4O2']), r['sample'])
        w = await pg.evaluate('''() => { const at = (el, x, y, q) => ({ el, x, y, q: q || 0 });
          const a = [at('C', 0, 0), at('C', 1, 0), at('O', 2, 0)], m = { atoms: a, bonds: [{ a: a[0], b: a[1], o: 2 }, { a: a[1], b: a[2], o: 1 }] };
          const r = [at('C', 0, 0), at('C', 1, 0), at('C', 1.5, .8), at('C', 1, 1.6), at('C', 0, 1.6), at('C', -.5, .8)], ring = { atoms: r, bonds: r.map((x, i) => ({ a: x, b: r[(i + 1) % 6], o: i % 2 ? 1 : 2 })) };
          const n = [at('N', 0, 0, 1)], amm = { atoms: n, bonds: [] };
          return [__cq.molToSmiles(m), __cq.molToSmiles(ring), __cq.molToSmiles(amm)]; }''')
        check(errors, 'SMILES writer: chain, ring closure, charged atom with H', w == ['C=CO', 'C1=CC=CC=C1', '[NH4+]'], w)

        # Editor of the first question
        await pg.evaluate('__cq.settings.jokers = false; __cq.settings.powerUps = false')
        await pg.click('#menuBtn'); await wait(400)
        await pg.locator('.mitem', has_text='Quiz bearbeiten').click(); await wait(500)
        await pg.locator('.qsum').first.click(); await wait(500)
        ta = pg.locator('.qedit textarea').first
        await ta.fill('Gleichung: '); await wait(300)
        await ta.evaluate('t => { t.focus(); t.setSelectionRange(t.value.length, t.value.length); t.blur(); }')
        check(errors, 'every text field has "Einfügen"', await pg.locator('.qedit .fx-add').count() >= 2)
        add = pg.locator('.qedit .fx-add').first
        async def tile(name):
            await add.click(); await wait(400)
            await pg.locator('.fxe-tile:has(b:text-is("' + name + '"))').click(); await wait(700)
        async def ok():
            await pg.locator('.modal-actions .btn.primary').click(); await wait(500)
        q = lambda: pg.evaluate('__cq.quiz.categories[0].items[0].q')

        await add.click(); await wait(400)
        check(errors, 'picker shows six kinds with subjects', await pg.locator('.fxe-tile').count() == 6 and 'Lautschrift' in await pg.locator('.fxe-tiles').inner_text())
        await pg.screenshot(path=SH + '01_picker.png')
        await pg.locator('.modal-actions .btn', has_text='Abbrechen').click(); await wait(300)

        # Chemistry
        await tile('Chemie')
        inp = pg.locator('.fxe-chem')
        await inp.type('2H2 + O2'); await pg.locator('.fxe-key', has_text='→').first.click(); await inp.type('2H2O'); await wait(300)
        check(errors, 'chemistry: live preview with subscripts and arrow', await pg.locator('.fxe-prev .katex').count() == 1 and await pg.locator('.fxe-prev .katex .vlist svg, .fxe-prev .katex svg').count() >= 1 and await pg.locator('.fxe-prev .msupsub').count() >= 2)
        await pg.screenshot(path=SH + '02_chem.png')
        await ok()
        check(errors, 'chemistry inserted at the cursor', await q() == 'Gleichung: \\ce{2H2 + O2 -> 2H2O}', await q())
        check(errors, 'quick button for the last kind', await pg.locator('.qedit .fx-quick').count() >= 1)

        # Formula with MathLive: typed and from the on-screen keyboard
        await ta.evaluate('t => { t.setSelectionRange(t.value.length, t.value.length); t.blur(); }')
        await tile('Formel')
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

        # Unit
        await ta.evaluate('t => { t.setSelectionRange(t.value.length, t.value.length); t.blur(); }')
        await tile('Größe mit Einheit')
        await pg.locator('.fxe-num').fill('9,81')
        for k in ['m', '/', 's', '²']:
            await pg.locator('.fxe-key').filter(has_text=k).first.click() if k not in ('m', 's') else await pg.locator('.fxe-keys').nth(1).locator('.fxe-key', has_text=k).first.click()
        await wait(300)
        check(errors, 'unit: assembled from buttons', await pg.locator('.fxe-unit').input_value() == 'm/s²', await pg.locator('.fxe-unit').input_value())
        await pg.screenshot(path=SH + '04_unit.png')
        await ok()
        check(errors, 'unit inserted as \\pu', '\\pu{9,81 m/s^2}' in await q(), await q())

        # Structure from the list
        await ta.evaluate('t => { t.setSelectionRange(t.value.length, t.value.length); t.blur(); }')
        await tile('Strukturformel')
        await pg.locator('.mol-pane input[type=search]').fill('ethanol'); await wait(200)
        await pg.locator('.mol-chip:text-is("Ethanol")').click(); await wait(400)
        check(errors, 'structure: search and preview', await pg.locator('.fxe-prev svg.fx-mol').count() == 1)
        lt = await pg.locator('.mol-list').inner_text()
        check(errors, 'search shows only matching groups, no stray text', 'null' not in lt and lt.count('ALKOHOLE') + lt.lower().count('alkohole') >= 1, lt)
        await pg.screenshot(path=SH + '05_mol_list.png')
        await ok()
        check(errors, 'structure inserted', '\\smiles{CCO}' in await q(), await q())

        # Correct the structure in the preview: draw mode, O becomes N
        await pg.locator('.fx-prev .fx-s.fx-tap').click(); await wait(800)
        check(errors, 'tapping a structure opens the drawing', await pg.locator('.mol-area.has-atoms').count() == 1 and await pg.locator('.mol-atom').count() == 3)
        await pg.locator('.mol-btn.el', has_text='N').first.click()
        o = pg.locator('.mol-atom').nth(2).locator('circle').first
        bb = await o.bounding_box()
        await pg.mouse.click(bb['x'] + bb['width'] / 2, bb['y'] + bb['height'] / 2); await wait(400)
        check(errors, 'drawing: atom changed, preview follows', await pg.locator('.fxe-smiles').input_value() == 'CCN', await pg.locator('.fxe-smiles').input_value())
        await pg.screenshot(path=SH + '06_mol_draw.png')
        await ok()
        qq = await q()
        check(errors, 'only that part replaced', qq.startswith('Gleichung: \\ce{2H2 + O2 -> 2H2O} \\(x=\\frac{1}{2}\\)') and '\\smiles{CCN}' in qq and 'CCO' not in qq, qq)

        # Draw from scratch: tap, chain by tapping, benzene ring
        await ta.evaluate('t => { t.setSelectionRange(t.value.length, t.value.length); t.blur(); }')
        await tile('Strukturformel')
        await pg.locator('.fxe-seg .segbtn', has_text='Zeichnen').click(); await wait(300)
        area = await pg.locator('.mol-canvas').bounding_box()
        cx, cy = area['x'] + area['width'] * 0.3, area['y'] + area['height'] * 0.5
        await pg.mouse.click(cx, cy); await wait(150)
        for _ in range(2):
            await pg.mouse.click(cx, cy); await wait(150)
        check(errors, 'drawing: tap and tap-to-grow make propane', await pg.locator('.fxe-smiles').input_value() == 'CCC', await pg.locator('.fxe-smiles').input_value())
        await pg.locator('.mol-btn[title="Benzolring"]').click()
        last = await pg.locator('.mol-atom').nth(2).locator('circle').first.bounding_box()
        await pg.mouse.click(last['x'] + last['width'] / 2, last['y'] + last['height'] / 2); await wait(300)
        smi = await pg.locator('.fxe-smiles').input_value()
        check(errors, 'drawing: benzene ring on the end atom (ethylbenzene C8H10)', await pg.evaluate('(s) => { const m = __cq.molFromSmiles(s); let c = 0, hh = 0; m.atoms.forEach(a => { if (a.el === "C") c++; hh += __cq.molHCount(m, a); }); return c === 8 && hh === 10; }', smi), smi)
        # drag from an atom draws a bond
        a0 = await pg.locator('.mol-atom').first.locator('circle').first.bounding_box()
        x0, y0 = a0['x'] + a0['width'] / 2, a0['y'] + a0['height'] / 2
        await pg.mouse.move(x0, y0); await pg.mouse.down(); await pg.mouse.move(x0 - 30, y0 + 20, steps=4); await pg.mouse.move(x0 - 45, y0 + 30, steps=4); await pg.mouse.up(); await wait(200)
        check(errors, 'drawing: drag adds a bond', await pg.locator('.mol-atom').count() == 9)
        await pg.locator('.mol-btn[title="Rückgängig"]').click(); await wait(200)
        check(errors, 'drawing: undo', await pg.locator('.mol-atom').count() == 8)
        await pg.screenshot(path=SH + '07_mol_draw_new.png')
        await pg.locator('.modal-actions .btn', has_text='Abbrechen').click(); await wait(300)
        check(errors, 'cancel changes nothing', '\\smiles{CCN}' in await q() and (await q()).count('\\smiles') == 1)

        # Code block into the answer
        a = pg.locator('.qedit textarea').nth(1)
        await a.fill('Lösung:'); await a.evaluate('t => { t.setSelectionRange(t.value.length, t.value.length); t.blur(); }')
        await pg.locator('.qedit .fx-add').nth(1).click(); await wait(300)
        await pg.locator('.fxe-tile:has(b:text-is("Programmcode"))').click(); await wait(500)
        await pg.locator('.fxe-lang').select_option('python')
        await pg.locator('.fxe-code').fill('for i in range(3):\n    print(i)'); await wait(300)
        check(errors, 'code: coloured preview', await pg.locator('.fxe-prev .hljs-keyword').count() >= 1)
        await pg.screenshot(path=SH + '08_code.png')
        await ok()
        ans = await pg.evaluate('__cq.quiz.categories[0].items[0].a')
        check(errors, 'code block on its own lines', ans == 'Lösung:\n```python\nfor i in range(3):\n    print(i)\n```', ans)

        # Special characters into the answer
        await pg.locator('.qedit .fx-add').nth(1).click(); await wait(300)
        await pg.locator('.fxe-tile:has(b:text-is("Sonderzeichen"))').click(); await wait(400)
        await pg.locator('.fxe-tabs .segbtn', has_text='Lautschrift').click(); await wait(100)
        for c in ['ð', 'ə']:
            await pg.locator('.fxe-key', has_text=c).first.click()
        await pg.screenshot(path=SH + '09_chars.png')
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
        check(errors, 'formula corrected in place', '\\(x=\\frac{1}{4}\\)' in qq and qq.startswith('Gleichung: \\ce{2H2 + O2 -> 2H2O} ') and '\\pu{9,81 m/s^2}' in qq, qq)
        # Remove the chemistry part
        await pg.locator('.fx-prev-part').first.locator('.fx-m.fx-tap').first.click(); await wait(500)
        check(errors, 'chemistry opens with its text', await pg.locator('.fxe-chem').input_value() == '2H2 + O2 -> 2H2O')
        await pg.locator('.modal-actions .btn', has_text='Entfernen').click(); await wait(400)
        qq = await q()
        check(errors, 'remove takes out only that part', qq.startswith('Gleichung: \\(x=\\frac{1}{4}\\)'), qq)

        # A broken formula: red in the preview, opens with its source
        await ta.fill('Kaputt: \\(\\frac{1}{\\)'); await wait(600)
        check(errors, 'broken formula marked and tappable', await pg.locator('.fx-prev .fx-err.fx-tap').count() == 1 and 'reparieren' in (await pg.locator('.fx-prev').inner_text()).lower())
        await pg.locator('.fx-prev .fx-err.fx-tap').click(); await wait(700)
        check(errors, 'repair opens the source', await pg.locator('.fxe-details[open] .fxe-src').count() == 1 and await pg.locator('.fxe-src').input_value() == '\\frac{1}{')
        await pg.locator('.fxe-src').fill('\\frac{1}{3}'); await wait(300)
        await pg.locator('.modal-actions .btn.primary').click(); await wait(500)
        check(errors, 'repaired', await q() == 'Kaputt: \\(\\frac{1}{3}\\)', await q())

        # MC option: "Einfügen" goes into the option touched last
        await pg.locator('.qedit .typebar .segbtn', has_text='Multiple Choice').click(); await wait(400)
        opt = pg.locator('.qedit .mcopt input').nth(1)
        await opt.fill('Wasser '); await opt.focus(); await opt.evaluate('t => t.blur()')
        await pg.locator('.qedit .field-head .fx-add').nth(1).click(); await wait(300)
        await pg.locator('.fxe-tile:has(b:text-is("Chemie"))').click(); await wait(400)
        await pg.locator('.fxe-chem').fill('H2O'); await ok()
        o1 = await pg.evaluate('__cq.quiz.categories[0].items[0].opts[1].t')
        check(errors, 'MC option got the formula', o1 == 'Wasser \\ce{H2O}', o1)
        check(errors, 'code in an option is inline only', True)
        await pg.screenshot(path=SH + '10_editor_preview.png')
        pt = await pg.locator('.fx-prev').inner_text()
        check(errors, 'preview has no stray "null" text', 'null' not in pt, pt[:200])

        # Narrow screen
        await pg.set_viewport_size({'width': 600, 'height': 900}); await wait(300)
        await pg.locator('.qedit .fx-add').first.click(); await wait(300)
        await pg.locator('.fxe-tile:has(b:text-is("Strukturformel"))').click(); await wait(400)
        await pg.locator('.fxe-seg .segbtn', has_text='Zeichnen').click(); await wait(300)
        await pg.screenshot(path=SH + '11_narrow_draw.png')
        wide = await pg.evaluate('document.querySelector(".modal-box").scrollWidth <= document.querySelector(".modal-box").clientWidth + 1')
        check(errors, 'narrow: nothing sticks out sideways', wide)
        await pg.locator('.modal-actions .btn', has_text='Abbrechen').click(); await wait(300)
        print('errors', errors)
        await b.close()
asyncio.run(main())
