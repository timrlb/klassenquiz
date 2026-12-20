"""Category labels on the board (Tim, 20.12.2026): a long word that would make its label much smaller breaks once, at its best
syllable in the quiz language with at least 4 letters on each side ("Naturwissen-schaften", never "Actionfil-me"); a word
that fits stays whole; a hyphen typed in the name ("KI-Tools") is where it breaks if needed, otherwise it stays on one line."""
import asyncio, json, os, tempfile
from playwright.async_api import async_playwright
from _common import URL, SHOTS, CHROME, check
SH = SHOTS + 'category_labels_'
errors = []
NAMES = ['Naturwissenschaften', 'KI-Tools', 'Actionfilme', 'Musik', 'Allgemeinwissen', 'Lieblings-essen', 'Weltgeschichte', 'Sport & Gesundheit']

async def main():
    path = os.path.join(tempfile.mkdtemp(), 'labels.json')
    json.dump({'app': 'classroom-quiz', 'format': 2, 'quiz': {'topic': 'Kategorien', 'lang': 'de', 'points': [100, 200, 300],
               'categories': [{'name': n, 'items': [{'q': 'Frage', 'a': 'Antwort'}] * 3} for n in NAMES]}}, open(path, 'w'))
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        pg = await (await b.new_context(viewport={'width': 1366, 'height': 1024}, locale='de-DE')).new_page()
        pg.on('pageerror', lambda e: errors.append(('pageerror', str(e))))
        await pg.goto(URL); await pg.wait_for_function('document.body.classList.contains("ready")'); await pg.wait_for_timeout(500)
        # the break points themselves, in all four languages
        pts = await pg.evaluate('''() => { const w = { de: ['Naturwissenschaften', 'Actionfilme', 'Weltgeschichte', 'Wirtschaftslehre', 'Rechtschreibung', 'Vokabeltraining', 'Allgemeinwissen', 'Erdkunde'],
            en: ['Entertainment', 'Television', 'Christmas'], fr: ['Mathématiques', 'Montagnes', 'Littérature'], es: ['Matemáticas', 'Castellano', 'Ferrocarriles'] }, out = {};
          for (const l in w) out[l] = w[l].map(x => { const p = __cq.hyphenPoint(x, l); return p ? x.slice(0, p) + '-' + x.slice(p) : x; }); return out; }''')
        print(pts)
        check(errors, 'German: at the joint of compound words', pts['de'][:7] == ['Naturwissen-schaften', 'Action-filme', 'Welt-geschichte', 'Wirtschafts-lehre', 'Recht-schreibung', 'Vokabel-training', 'Allgemein-wissen'], pts['de'])
        check(errors, 'short words (fewer than 4 + 4 letters) and words without a good break stay whole', pts['de'][7] == 'Erdkunde' and pts['en'][2] == 'Christmas', pts)
        check(errors, 'English, French, Spanish: their syllables ("ll" and "rr" stay together in Spanish, "gn" in French)',
              pts['en'][:2] == ['Enter-tainment', 'Tele-vision'] and pts['fr'] == ['Mathé-matiques', 'Monta-gnes', 'Litté-rature'] and pts['es'] == ['Mate-máticas', 'Caste-llano', 'Ferro-carriles'], pts)
        allp = await pg.evaluate('''() => { const bad = []; for (const l of ['de', 'en', 'fr', 'es']) for (const w of ['Naturwissenschaften', 'Actionfilme', 'Abcdefghijklmnop', 'Aeiouaeiouaeiou', 'Strumpfhosen', 'Lieblingsessen'])
            { const p = __cq.hyphenPoint(w, l); if (p && (p < 4 || w.length - p < 4)) bad.push([l, w, p]); } return bad; }''')
        check(errors, 'never fewer than 4 letters on either side', allp == [], allp)
        # on the board (8 categories on the iPad)
        await pg.set_input_files('#importInput', path); await pg.wait_for_timeout(600)
        if await pg.locator('#drawerClose:visible').count(): await pg.click('#drawerClose')
        await pg.wait_for_timeout(600)
        lab = await pg.evaluate('''() => [...document.querySelectorAll('#board .category')].map(e => { const s = e.firstElementChild, lh = parseFloat(getComputedStyle(e).fontSize) * 1.14;
            return { t: s.textContent.replace(/\\u00ad/g, '|'), lines: Math.round(s.getBoundingClientRect().height / lh), size: parseFloat(getComputedStyle(e).fontSize), fits: s.scrollWidth <= s.clientWidth + 1 }; })''')
        print(lab)
        L = {NAMES[i]: x for i, x in enumerate(lab)}
        base = L['Musik']['size']
        check(errors, '"Naturwissenschaften" on two lines, about as big as the others', L['Naturwissenschaften']['t'] == 'Naturwissen|schaften' and L['Naturwissenschaften']['lines'] == 2 and L['Naturwissenschaften']['size'] >= base * 0.9, L['Naturwissenschaften'], base)
        check(errors, '"KI-Tools" stays on one line', L['KI-Tools']['lines'] == 1 and L['KI-Tools']['t'] == 'KI-Tools', L['KI-Tools'])
        check(errors, '"Musik" untouched', L['Musik']['t'] == 'Musik' and L['Musik']['lines'] == 1, L['Musik'])
        check(errors, 'every label fits its head', all(x['fits'] for x in lab), lab)
        check(errors, 'no label shrinks to less than 80 % of the others', all(x['size'] >= base * 0.8 for x in lab), [x['size'] for x in lab], base)
        await pg.screenshot(path=SH + '01_ipad.png', clip={'x': 0, 'y': 0, 'width': 1366, 'height': 520})
        # narrow screen: a typed hyphen is where "Lieblings-essen" breaks, no extra break in it
        await pg.set_viewport_size({'width': 640, 'height': 900}); await pg.wait_for_timeout(700)
        lab = await pg.evaluate('''() => [...document.querySelectorAll('#board .category')].map(e => [e.firstElementChild.textContent.replace(/\\u00ad/g, '|'), e.firstElementChild.scrollWidth <= e.firstElementChild.clientWidth + 1])''')
        print(lab)
        check(errors, 'narrow: own hyphen kept as the only break, all labels fit', lab[5][0] == 'Lieblings-essen' and all(x[1] for x in lab), lab)
        await pg.screenshot(path=SH + '02_narrow.png')
        print('errors', errors); await b.close()
asyncio.run(main())
