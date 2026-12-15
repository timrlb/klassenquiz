"""Editor (13b-fxedit.js, 13c-moledit.js), variant C: formulas, structures, code and notes appear finished in the text field (fxRich)
and are tapped there to change them; the value stays the source text. Every field has a quiet bar with Formel, Chemie, Code, Noten,
Bild and an undo arrow. Insert into question, answer and MC option; correct or remove exactly one part; notes (abcjs); pictures
pasted into the field; undo; pasted code/formulas are offered for conversion. Every molecule of the list renders.
Screenshots go to shots/fxedit_*.png."""
import asyncio, base64, struct, zlib
from playwright.async_api import async_playwright
from _common import URL, SHOTS, CHROME, check
SH = SHOTS + 'fxedit_'
errors = []


def png(w=64, h=40):  # a small orange picture
    raw = b''.join(b'\x00' + bytes([240, 140, 60]) * w for _ in range(h))
    c = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    return base64.b64encode(b'\x89PNG\r\n\x1a\n' + c(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)) + c(b'IDAT', zlib.compress(raw)) + c(b'IEND', b'')).decode()


# paste text or a picture into a field the way the browser does
PASTE = r"""(args) => { const [sel, n, text, b64] = args; const el = document.querySelectorAll(sel)[n]; el.focus(); const dt = new DataTransfer();
  if (b64) { const bin = atob(b64), a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); dt.items.add(new File([a], 'p.png', { type: 'image/png' })); }
  else dt.setData('text/plain', text);
  el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); }"""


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
        r = await pg.evaluate(r'''() => { const bad = []; let n = 0;
          for (const [, items] of __cq.MOL_LIST) for (const [name, s] of items) { n++;
            const d = document.createElement('div'); d.append(__cq.fx('\\smiles{' + s + '}'));
            if (d.querySelector('.fx-err') || !d.querySelector('svg')) bad.push(name); }
          return { bad, n }; }''')
        check(errors, 'all list molecules render', not r['bad'] and r['n'] >= 100, r['n'], r['bad'][:8])
        # Code language guessed (Java and Python first)
        g = await pg.evaluate(r'''() => [
          'for i in range(3):\n    print(i)',
          'public class A {\n  public static void main(String[] args) {\n    System.out.println("Hi");\n  }\n}',
          'SELECT name FROM schueler\nWHERE klasse = \'8a\';',
          'int x = 5;\nif (x > 3) {\n    x++;\n}'].map(__cq.fxCodeGuess)''')
        check(errors, 'code language guessed: Python, Java, SQL, Java for a C-like snippet', g == ['python', 'java', 'sql', 'java'], g)
        # Pasted text: only clear cases are offered for conversion
        k = await pg.evaluate(r'''() => ['Wie heißt die Hauptstadt von Frankreich?', 'Beispiel:\nDas ist ein Satz.\nNoch einer.', 'Hinweis: Lies genau!\nAntwort: 5', 'x = 5',
          'Die Reaktion A -> B ist schnell', "print('Hallo')", 'for i in range(3):\n    print(i)', '\\frac{1}{2} + \\sqrt{x}', 'a^2 + b^2 = c^2', '2H2 + O2 -> 2H2O', 'CaCO3 → CaO + CO2']
          .map(s => { const g = __cq.fxPasteKind(s, false); return g ? g.kind : '-'; })''')
        check(errors, 'paste: sentences left alone, code/formula/reaction recognised', k == ['-', '-', '-', '-', '-', 'code', 'code', 'formula', 'formula', 'chem', 'chem'], k)
        # Notes render as a picture; broken notes are reported
        r = await pg.evaluate(r'''() => { const d = document.createElement('div'); document.body.append(d);
          d.append(__cq.fx('Lied:\n```abc\nM:3/4\nL:1/4\nK:G\nD | G G A | B2 |]\n```'));
          const ok = !!d.querySelector('.fx-abc svg.fx-mol') && !d.querySelector('.fx-err') && !d.querySelector('style');
          const bad = __cq.fxErrors('```abc\nK:C\nC D x{ |\n```').length; d.remove(); return [ok, bad]; }''')
        check(errors, 'notes drawn as SVG (no page-wide style), broken notes reported', r == [True, 1], r)

        # Editor of the first question
        await pg.evaluate('__cq.settings.jokers = false; __cq.settings.powerUps = false')
        await pg.click('#menuBtn'); await wait(400)
        await pg.locator('.mitem', has_text='Quiz bearbeiten').click(); await wait(500)
        await pg.locator('.qsum').first.click(); await wait(500)
        RICH = '.qedit .fx-rich'
        qf, af = pg.locator(RICH).nth(0), pg.locator(RICH).nth(1)

        async def setv(n, v):  # whole value, cursor at the end
            await pg.evaluate('([s, n, v]) => { const t = document.querySelectorAll(s)[n]; t.value = v; t.setSelectionRange(v.length, v.length); t.dispatchEvent(new Event("input", { bubbles: true })); }', [RICH, n, v])

        async def end(n):
            await pg.evaluate('([s, n]) => { const t = document.querySelectorAll(s)[n]; t.setSelectionRange(t.value.length, t.value.length); }', [RICH, n])

        async def tool(name, n=None):  # one bar for the whole card; it works in the field touched last
            if n is not None:
                await pg.evaluate('([s, n]) => document.querySelectorAll(s)[n].focus()', [RICH, n])
            await pg.locator('.qedit .fx-bar .fx-tool', has_text=name).click(); await wait(700)

        async def ok():
            await pg.locator('.fxp-done').click(); await wait(500)
        q = lambda: pg.evaluate('__cq.quiz.categories[0].items[0].q')
        a = lambda: pg.evaluate('__cq.quiz.categories[0].items[0].a')

        # Typing goes into the quiz as plain text, Enter is a line break
        await qf.click(); await pg.keyboard.press('Control+a'); await pg.keyboard.press('Delete')
        await pg.keyboard.type('Gleichung:'); await pg.keyboard.press('Enter'); await pg.keyboard.type('Zeile 2'); await wait(300)
        check(errors, 'typing in the field: text and line break in the quiz', await q() == 'Gleichung:\nZeile 2', await q())
        check(errors, 'no browser markup in the field', await qf.evaluate('t => !t.querySelector("div,p,b,i,font,span:not(.fx-chip):not(.fx-chip *)")'))
        await setv(0, 'Gleichung: ')
        tools = await pg.locator('.qedit .fx-bar').first.inner_text()
        check(errors, 'one bar for the whole card: Formel, Chemie, Code, Noten, Bild, no subjects', await pg.locator('.qedit .fx-bar').count() == 1 and tools.split() == ['Formel', 'Chemie', 'Code', 'Noten', 'Bild'], tools.split())
        check(errors, 'tools have line icons, no short help', await pg.locator('.qedit .fx-bar .fx-tool .ico').count() == 5 and await pg.locator('.qedit .fx-help, .qedit .qhelp').count() == 0)
        check(errors, 'question type is a select', await pg.locator('.qedit .qe-type-sel').count() == 1 and await pg.locator('.qedit .typebar').count() == 0)
        check(errors, 'no separate picture rows under the fields any more', await pg.locator('.qedit .imgrow').count() == 0)
        await pg.screenshot(path=SH + '01_toolbar.png')

        # Chemistry
        await tool('Chemie')
        check(errors, 'chemistry: two tabs, equation first', await pg.locator('.fxe-seg .segbtn').all_inner_texts() == ['Formel & Reaktion', 'Strukturformel'] and await pg.locator('.fxe-chem').is_visible())
        inp = pg.locator('.fxe-chem')
        await inp.type('2H2 + O2'); await pg.locator('.fxe-key', has_text='→').first.click(); await inp.type('2H2O'); await wait(300)
        check(errors, 'chemistry: shown live in the field with subscripts and arrow', await pg.locator('.fx-editing .katex').count() == 1 and await pg.locator('.fx-editing .katex svg').count() >= 1 and await pg.locator('.fx-editing .msupsub').count() >= 2)
        await pg.screenshot(path=SH + '02_chem.png')
        await ok()
        check(errors, 'chemistry inserted at the cursor', await q() == 'Gleichung: \\ce{2H2 + O2 -> 2H2O}', await q())
        check(errors, 'it shows finished in the field as a chip', await qf.locator('.fx-chip .katex').count() == 1)

        # Formula with MathLive
        await end(0)
        await tool('Formel')
        check(errors, 'formula: MathLive field and on-screen keyboard', await pg.locator('.fxe-mf math-field').count() == 1 and await pg.evaluate('!!(window.mathVirtualKeyboard && window.mathVirtualKeyboard.visible)'))
        await pg.locator('.fxe-mf math-field').click(); await wait(200)
        await pg.keyboard.type('x='); await wait(100)
        await pg.evaluate('() => { const mf = document.querySelector(".fxe-mf math-field"); mf.executeCommand(["insert", "\\\\frac{1}{2}"]); }'); await wait(300)
        prev = await pg.locator('.fx-editing .katex .mfrac').count()
        src = await pg.locator('.fxe-src').input_value()
        check(errors, 'formula: preview shows the fraction, source follows', prev == 1 and src.replace(' ', '') == 'x=\\frac{1}{2}', prev, src)
        await pg.screenshot(path=SH + '03_formula.png')
        await ok()
        check(errors, 'formula inserted as \\( … \\)', (await q()).endswith('\\(x=\\frac{1}{2}\\)'), await q())
        check(errors, 'keyboard hidden after the window', not await pg.evaluate('window.mathVirtualKeyboard.visible'))

        # Structure from the list (tab of Chemie)
        await end(0)
        await tool('Chemie')
        await pg.locator('.fxe-chem').fill('C6H12O6')
        await pg.locator('.fxe-seg .segbtn', has_text='Strukturformel').click(); await wait(300)
        chips = await pg.locator('.mol-chip').all_inner_texts()
        check(errors, 'sum formula typed: the list shows the substances with it (Tim, 15.12.2026)', sorted(chips) == sorted(['Glucose (Kettenform)', 'α-D-Glucose', 'β-D-Glucose', 'Fructose (Kettenform)'])
              and 'Passend zu C₆H₁₂O₆' in await pg.inner_text('.mol-filter'), chips)
        await pg.screenshot(path=SH + '04a_mol_filter.png')
        await pg.locator('.mol-filter-btn').click(); await wait(200)
        check(errors, '"Alle zeigen": the whole list again', await pg.locator('.mol-chip').count() > 50)
        await pg.locator('.mol-filter-btn').click(); await wait(200)
        check(errors, '"Nur passende": filtered again', await pg.locator('.mol-chip').count() == 4)
        check(errors, 'formulas of the list are right (caffeine, guanine, nicotine, saccharose)', await pg.evaluate('''() => ['Cn1cnc2c1c(=O)n(C)c(=O)n2C', 'Nc1nc2[nH]cnc2c(=O)[nH]1', 'CN1CCCC1c1cccnc1', 'OC[C@H]1O[C@@](CO)(O[C@H]2O[C@H](CO)[C@@H](O)[C@H](O)[C@H]2O)[C@@H](O)[C@@H]1O']
              .map(s => __cq.smilesFormula(s)).map(f => Object.keys(f).sort().map(k => k + f[k]).join(''))''') == ['C8H10N4O2', 'C5H5N5O1', 'C10H14N2', 'C12H22O11'])
        check(errors, 'structure tab: list only (no drawing, no SMILES field)', await pg.locator('.mol-list').is_visible() and await pg.locator('.mol-canvas, .fxe-smiles').count() == 0)
        await pg.locator('.mol-pane input[type=search]').fill('ethanol'); await wait(200)
        lt = await pg.locator('.mol-list').inner_text()
        check(errors, 'search shows only matching groups, no stray text', 'null' not in lt and 'alkohole' in lt.lower(), lt)
        await pg.locator('.mol-chip:text-is("Ethanol")').click(); await wait(400)
        check(errors, 'structure: shown live in the field', await pg.locator('.fx-editing svg.fx-mol').count() == 1)
        await pg.screenshot(path=SH + '04_mol_list.png')
        await ok()
        check(errors, 'structure inserted', (await q()).endswith(' \\smiles{CCO}'), await q())

        # Correct the structure: tapping its chip opens the list tab, another substance replaces only it
        await qf.locator('.fx-chip').nth(2).click(); await wait(700)
        check(errors, 'tapping a structure opens the structure tab with it chosen', await pg.locator('.mol-list').is_visible() and await pg.locator('.mol-chip.on').inner_text() == 'Ethanol')
        await pg.locator('.mol-pane input[type=search]').fill('methanol'); await wait(200)
        await pg.locator('.mol-chip:text-is("Methanol")').click(); await wait(300)
        await pg.locator('.fxp-done').click(); await wait(500)
        qq = await q()
        check(errors, 'only that part replaced', qq == 'Gleichung: \\ce{2H2 + O2 -> 2H2O} \\(x=\\frac{1}{2}\\) \\smiles{CO}', qq)

        # Code: short line in the sentence, several lines as a block with the language found
        await setv(1, 'Lösung: ')
        await tool('Code', 1)
        await pg.locator('.fxe-code').fill('print(x)'); await wait(200)
        check(errors, 'code: short line goes into the sentence', 'im Satz' in await pg.locator('.fxe-found').inner_text())
        await ok()
        await setv(1, await a() + ' gibt aus:')
        await tool('Code', 1)
        await pg.locator('.fxe-code').fill('for i in range(3):\n    print(i)'); await wait(300)
        found = await pg.locator('.fxe-found').inner_text()
        check(errors, 'code: coloured in the field, language and block named', await pg.locator('.fx-editing .hljs-keyword').count() >= 1 and 'Python' in found and 'Block' in found, found)
        await pg.screenshot(path=SH + '05_code.png')
        await ok()
        ans = await a()
        check(errors, 'code: inline and block', ans == 'Lösung: `print(x)` gibt aus:\n```python\nfor i in range(3):\n    print(i)\n```', ans)

        # Notes: keyboard with German names, length, bar line; drawn in the field
        await end(1)
        await tool('Noten', 1)
        keys = pg.locator('.fxe-pkey')
        check(errors, 'notes: keyboard c\' … c\'\'\' (German names)', (await keys.all_inner_texts())[:7] == ["c'", "d'", "e'", "f'", "g'", "a'", "h'"] and await keys.count() == 15)
        for i in [0, 2, 4]:
            await keys.nth(i).click()
        await pg.locator('.fxe-key[title="Taktstrich"]').click()
        await pg.locator('.fxe-seg .segbtn', has_text='½').click()
        await pg.locator('.fxe-tog[title^="Kreuz"]').click(); await keys.nth(3).click()
        await pg.locator('.fxe-seg .segbtn', has_text='⅛').click()
        for i in [7, 8]:
            await keys.nth(i).click()
        await pg.locator('.fxe-key[title="Schlussstrich"]').click(); await wait(400)
        check(errors, 'notes: shown live in the field', await pg.locator('.fx-editing .fx-abc svg').count() == 1)
        await pg.screenshot(path=SH + '06_notes.png')
        await ok()
        ans = await a()
        check(errors, 'notes inserted as an abc block (eighths beamed)', ans.endswith('```\n```abc\nM:4/4\nL:1/4\nK:C\nC E G | ^F2 c/d/ |]\n```'), ans[-80:])
        check(errors, 'notes shown in the field', await af.locator('.fx-chip.block .fx-abc svg').count() == 1)
        # tapping the notes opens them with the settings of the tune
        await af.locator('.fx-chip.block').nth(1).click(); await wait(600)
        check(errors, 'notes open filled in', await pg.locator('.fxe-sel').nth(2).input_value() == '4/4' and 'C E G' in await pg.locator('.fxe-details .fxe-src').input_value())
        await pg.locator('.fxe-sel').nth(0).select_option('bass'); await wait(200)
        check(errors, 'bass clef: keyboard moves down (C … c\')', (await keys.all_inner_texts())[0] == 'C' and (await keys.all_inner_texts())[-1] == "c'")
        await pg.locator('.fxp-x').click(); await wait(300)

        # Undo: the arrow in the bar takes back the last change of that field (here the notes)
        await af.focus(); await wait(100)
        check(errors, 'undo arrow active after a change', await pg.locator('.qedit .fx-bar .fx-undo').is_enabled())
        await pg.locator('.qedit .fx-bar .fx-undo').click(); await wait(300)
        check(errors, 'undo takes out the notes only', await a() == 'Lösung: `print(x)` gibt aus:\n```python\nfor i in range(3):\n    print(i)\n```', await a())
        await af.focus(); await pg.keyboard.press('Control+Shift+z'); await wait(300)
        check(errors, 'redo (Ctrl+Shift+Z) brings them back', '```abc' in await a())
        await pg.keyboard.press('Control+z'); await wait(300)
        check(errors, 'Ctrl+Z undoes as well', '```abc' not in await a())

        # Pictures: pasted straight into the field, shown there, removable, undoable
        await pg.evaluate(PASTE, [RICH, 0, '', png()]); await wait(800)
        img = await pg.evaluate('__cq.quiz.categories[0].items[0].img')
        check(errors, 'picture pasted into the question field becomes the question picture', img.startswith('data:image/'), img[:30])
        check(errors, 'picture shown inside the question section', await pg.locator('.qedit .qsec').first.locator('.fx-img img').count() == 1)
        await pg.screenshot(path=SH + '07_picture.png')
        await pg.locator('.qedit .qsec').first.locator('.fx-img-btn.bad').click(); await wait(300)
        check(errors, 'picture removed', await pg.evaluate('__cq.quiz.categories[0].items[0].img') == '')
        await qf.focus(); await pg.locator('.qedit .fx-bar .fx-undo').click(); await wait(300)
        check(errors, 'undo brings the picture back', await pg.evaluate('__cq.quiz.categories[0].items[0].img') == img)
        await pg.evaluate(PASTE, [RICH, 1, '', png(30, 30)]); await wait(800)
        check(errors, 'picture pasted into the answer field becomes the answer picture', (await pg.evaluate('__cq.quiz.categories[0].items[0].aimg')).startswith('data:image/'))
        await pg.locator('.qedit .qsec').last.locator('.fx-img-btn.bad').click(); await wait(300)

        # Pasted code is offered for conversion; typing on leaves it as text
        await end(1)
        await pg.evaluate(PASTE, [RICH, 1, ' System.out.println("Hallo");', '']); await wait(300)
        check(errors, 'paste: question shows under the field', 'Code darstellen' in await pg.locator('.qedit .fx-ask').inner_text())
        await pg.screenshot(path=SH + '08_paste_ask.png')
        await pg.locator('.qedit .fx-ask-yes').click(); await wait(400)
        check(errors, 'paste: converted to inline code (own line after a code block)', (await a()).endswith('```\n`System.out.println("Hallo");`'), (await a())[-50:])
        await pg.evaluate(PASTE, [RICH, 1, ' \\frac{1}{3}', '']); await wait(300)
        await af.press('End'); await pg.keyboard.type('!'); await wait(300)
        check(errors, 'paste: typing on keeps the text and hides the question', await pg.locator('.qedit .fx-ask').count() == 0 and (await a()).endswith(' \\frac{1}{3}!'), (await a())[-20:])

        # Tap the formula in the field: MathLive with the formula, apply a change, only it changes
        await qf.locator('.fx-chip').nth(1).click(); await wait(800)
        val = await pg.evaluate('document.querySelector(".fxe-mf math-field").value')
        check(errors, 'tapping a formula opens it filled in', val.replace(' ', '') == 'x=\\frac{1}{2}', val)
        await pg.evaluate('() => { const mf = document.querySelector(".fxe-mf math-field"); mf.value = "x=\\\\frac{1}{4}"; mf.dispatchEvent(new Event("input")); }'); await wait(300)
        await pg.locator('.fxp-done').click(); await wait(500)
        qq = await q()
        check(errors, 'formula corrected in place', qq == 'Gleichung: \\ce{2H2 + O2 -> 2H2O} \\(x=\\frac{1}{4}\\) \\smiles{CO}', qq)
        # Remove the chemistry part
        await qf.locator('.fx-chip').first.click(); await wait(500)
        check(errors, 'chemistry opens with its text', await pg.locator('.fxe-chem').input_value() == '2H2 + O2 -> 2H2O')
        await pg.locator('.fxp-rm').click(); await wait(400)
        qq = await q()
        check(errors, 'remove takes out only that part', qq.startswith('Gleichung: \\(x=\\frac{1}{4}\\)'), qq)

        # An older unit part (\pu) opens in the chemistry window and keeps its command
        await setv(0, 'g = \\pu{9,81 m/s^2}'); await wait(300)
        await qf.locator('.fx-chip').first.click(); await wait(500)
        check(errors, 'unit part opens with its text', await pg.locator('.fxe-chem').input_value() == '9,81 m/s^2')
        await pg.locator('.fxe-chem').fill('9,8 m/s^2'); await wait(200)
        await pg.locator('.fxp-done').click(); await wait(500)
        check(errors, 'unit part stays \\pu', await q() == 'g = \\pu{9,8 m/s^2}', await q())

        # A broken formula: red in the field, note below, opens with its source
        await setv(0, 'Kaputt: \\(\\frac{1}{\\)'); await wait(600)
        check(errors, 'broken formula marked red and explained', await qf.locator('.fx-chip.bad').count() == 1 and 'reparieren' in (await pg.locator('.fx-prev').inner_text()).lower())
        await qf.locator('.fx-chip.bad').click(); await wait(700)
        check(errors, 'repair opens the source', await pg.locator('.fxe-details[open] .fxe-src').count() == 1 and await pg.locator('.fxe-src').input_value() == '\\frac{1}{')
        await pg.locator('.fxe-src').fill('\\frac{1}{3}'); await wait(300)
        await pg.locator('.fxp-done').click(); await wait(500)
        check(errors, 'repaired', await q() == 'Kaputt: \\(\\frac{1}{3}\\)', await q())
        check(errors, 'error note gone', await pg.locator('.fx-prev.hidden').count() == 1)

        # MC option: the bar above the options goes into the option touched last; code there stays inline; no notes, no picture
        await pg.locator('.qedit .qe-type-sel').select_option('mc'); await wait(400)
        OPT = '.qedit .mcopt .fx-rich'
        await pg.locator(OPT).nth(0).focus(); await wait(200)
        dim = await pg.evaluate('[...document.querySelectorAll(".qedit .fx-bar .fx-tool")].filter(b => b.disabled).map(b => b.textContent.trim())')
        check(errors, 'in an MC option: notes and picture switched off', dim == ['Noten', 'Bild'], dim)
        await pg.evaluate('([s]) => { const t = document.querySelectorAll(s)[1]; t.value = "Wasser "; t.setSelectionRange(7, 7); t.dispatchEvent(new Event("input", { bubbles: true })); t.focus(); t.blur(); }', [OPT])
        await tool('Chemie')
        await pg.locator('.fxe-chem').fill('H2O'); await ok()
        o1 = await pg.evaluate('__cq.quiz.categories[0].items[0].opts[1].t')
        check(errors, 'MC option got the formula', o1 == 'Wasser \\ce{H2O}', o1)
        await pg.locator(OPT).nth(2).click(); await pg.keyboard.press('Control+a'); await pg.keyboard.press('Delete')
        await tool('Code')
        await pg.locator('.fxe-code').fill('System.out.println("Hallo Welt");'); await ok()
        o2 = await pg.evaluate('__cq.quiz.categories[0].items[0].opts[2].t')
        check(errors, 'code in an option is inline even when long', o2 == '`System.out.println("Hallo Welt");`', o2)
        await pg.locator(OPT).nth(3).click(); await pg.keyboard.press('End'); await pg.keyboard.press('Enter'); await pg.keyboard.type('x'); await wait(200)
        o3 = await pg.evaluate('__cq.quiz.categories[0].items[0].opts[3].t')
        check(errors, 'Enter in an option adds no line break', '\n' not in o3, o3)
        await pg.screenshot(path=SH + '09_editor_mc.png')
        summ = await pg.locator('.qitem.open .qsum').inner_text()
        check(errors, 'summary line shows readable text, no "null"', 'null' not in summ and 'frac' not in summ, summ)

        # Typed arithmetic: after a short pause the field offers a formula with real fractions (Tim: "1/3 + 3/8" got no suggestion)
        pk = await pg.evaluate('[__cq.fxPasteKind("1/3 + 3/8"), __cq.fxPasteKind("Klasse 5/6"), __cq.fxPasteKind("24/12/2026")]')
        check(errors, 'pasted "1/3 + 3/8" is offered as a formula, "Klasse 5/6" and dates not', pk[0] and pk[0]['src'] == '\\(\\frac{1}{3} + \\frac{3}{8}\\)' and pk[1] is None and pk[2] is None, pk)
        await setv(0, ''); await qf.focus(); await wait(100)
        await pg.keyboard.type('Berechne 1/3 + 3/8'); await wait(1800)
        check(errors, 'typed "1/3 + 3/8": the field asks about a formula', await pg.locator('.qedit .fx-ask').count() == 1)
        await pg.screenshot(path=SH + '13_typed_math.png')
        await pg.locator('.qedit .fx-ask-yes').click(); await wait(400)
        check(errors, 'converted to real fractions', await q() == 'Berechne \\(\\frac{1}{3} + \\frac{3}{8}\\)', await q())
        await qf.focus(); await end(0); await pg.keyboard.type(' für Klasse 5/6'); await wait(1800)
        check(errors, 'no question for words or a lone fraction', await pg.locator('.qedit .fx-ask').count() == 0)
        # Marked text goes straight into the window and is replaced by the result
        await setv(0, 'Rechne 2/5 + 1/5 aus')
        await pg.evaluate('([s]) => { const t = document.querySelectorAll(s)[0]; t.focus(); t.setSelectionRange(7, 16); }', [RICH]); await wait(100)
        await tool('Formel')
        mv = await pg.evaluate('document.querySelector(".fxe-mf math-field").value')
        check(errors, 'marked "2/5 + 1/5" opens in the formula window as fractions', mv.replace(' ', '') == '\\frac{2}{5}+\\frac{1}{5}', mv)
        await ok()
        check(errors, 'the marking is replaced by the formula', (await q()).replace(' ', '') == 'Rechne\\(\\frac{2}{5}+\\frac{1}{5}\\)aus', await q())
        # Pasting "1/3" into the formula window gives a fraction, not 1/3 side by side
        await tool('Formel', 0)
        await pg.evaluate('(() => { const mf = document.querySelector(".fxe-mf math-field"); mf.focus(); const dt = new DataTransfer(); dt.setData("text/plain", "1/3"); mf.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true, composed: true })); })()'); await wait(300)
        mv = await pg.evaluate('document.querySelector(".fxe-mf math-field").value')
        check(errors, 'pasted "1/3" in the formula window is a fraction', '\\frac{1}{3}' in mv, mv)
        # Every window has the same input box height
        await pg.locator('.fxp-x').click(); await wait(300)
        await tool('Formel', 0)
        hs = await pg.evaluate('document.querySelector(".fxe-mf math-field").getBoundingClientRect().height')
        await pg.locator('.fxp-x').click(); await wait(300)
        for k, sel in [('Chemie', '.fxe-chem'), ('Code', '.fxe-code')]:
            await tool(k, 0)
            hs = [hs, await pg.evaluate(f'document.querySelector("{sel}").getBoundingClientRect().height')] if not isinstance(hs, list) else hs + [await pg.evaluate(f'document.querySelector("{sel}").getBoundingClientRect().height')]
            await pg.locator('.fxp-x').click(); await wait(300)
        check(errors, 'formula, chemistry and code windows: input boxes of the same height', max(hs) - min(hs) <= 4, hs)

        # The editor opens right under its field, changes show in the text at once, × and Escape take them back
        await setv(0, 'Rechne \\(\\frac{1}{2}\\) aus')
        await qf.locator('.fx-chip').first.click(); await wait(1200)
        check(errors, 'editor opens right under the question field, no window', await pg.evaluate('(() => { const p = document.querySelector(".fxp"); return !!p && p.previousElementSibling === document.querySelectorAll(".qedit .fx-rich")[0] && !document.querySelector(".modal.show, .modal.open"); })()'))
        check(errors, 'the part being edited is outlined', await qf.locator('.fx-chip.fx-editing').count() == 1)
        await pg.locator('.fxe-details summary').click(); await wait(200)
        await pg.locator('.fxe-src').fill('\\frac{1}{4}'); await wait(300)
        check(errors, 'change shows in the question at once', await q() == 'Rechne \\(\\frac{1}{4}\\) aus', await q())
        await pg.locator('.fxp-x').click(); await wait(300)
        check(errors, '× takes the change back', await q() == 'Rechne \\(\\frac{1}{2}\\) aus' and await pg.locator('.fxp').count() == 0, await q())
        # a real keyboard: the first typed key hides the on-screen keys, and next time they stay hidden
        await pg.evaluate('localStorage.removeItem("klassenquiz-hw-keyboard")')
        await qf.locator('.fx-chip').first.click(); await wait(1200)
        vis1 = await pg.evaluate('window.mathVirtualKeyboard.visible')
        await pg.keyboard.type('+1'); await wait(400)
        vis2 = await pg.evaluate('window.mathVirtualKeyboard.visible')
        live = await q()
        await pg.keyboard.press('Escape'); await wait(400)
        check(errors, 'typed in the window: shows in the text; Escape takes it back', '+1' in live and await q() == 'Rechne \\(\\frac{1}{2}\\) aus', [live, await q()])
        await qf.locator('.fx-chip').first.click(); await wait(1200)
        vis3 = await pg.evaluate('window.mathVirtualKeyboard.visible')
        await pg.locator('.fxp-x').click(); await wait(300)
        check(errors, 'on-screen keys: shown, hidden after a real key, stay hidden next time', [vis1, vis2, vis3] == [True, False, False], [vis1, vis2, vis3])
        await pg.evaluate('localStorage.removeItem("klassenquiz-hw-keyboard")')

        # Narrow screen
        await pg.set_viewport_size({'width': 600, 'height': 900}); await wait(300)
        await pg.screenshot(path=SH + '10_narrow_editor.png')
        bar = await pg.evaluate('(() => { const b = document.querySelector(".qedit .fx-bar"); return b.getBoundingClientRect().right <= document.querySelector(".qedit").getBoundingClientRect().right + 1; })()')
        check(errors, 'narrow: tool bar stays inside the editor', bar)
        await tool('Chemie')
        await pg.locator('.fxe-seg .segbtn', has_text='Strukturformel').click(); await wait(300)
        await pg.screenshot(path=SH + '11_narrow_chem.png')
        check(errors, 'narrow: the editor is a sheet from below', await pg.evaluate('getComputedStyle(document.querySelector(".fxp")).position') == 'fixed')
        wide = await pg.evaluate('document.querySelector(".fxp").scrollWidth <= document.querySelector(".fxp").clientWidth + 1')
        check(errors, 'narrow: nothing sticks out sideways', wide)
        await pg.locator('.fxp-x').click(); await wait(300)
        await tool('Noten', 0)
        await pg.screenshot(path=SH + '12_narrow_notes.png')
        wide = await pg.evaluate('document.querySelector(".fxp").scrollWidth <= document.querySelector(".fxp").clientWidth + 1')
        check(errors, 'narrow: notes window fits', wide)
        await pg.locator('.fxp-x').click(); await wait(300)
        print('errors', errors)
        await b.close()
asyncio.run(main())
