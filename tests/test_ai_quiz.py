import asyncio, json
from playwright.async_api import async_playwright
from _common import URL, SHOTS, CHROME, check, start_game, open_tile, idle
SH = SHOTS + 'ai_quiz_'
errors = []
async def _started(pg): await start_game(pg)
ANSWER = """| Kategorie | Punkte | Typ | Frage | Antwort | Erklärung |
|---|---|---|---|---|---|
| Animals | 100 | open | What do bees make? | Honey | Bees turn nectar into honey. |
| Animals | 200 | mc | Largest mammal? | *Blue whale; Elephant; Giraffe; Hippo | Blue whales weigh up to 150 t. |
| Animals | 300 | wf | Spiders are insects. | falsch | Spiders have eight legs, insects six. |
| Food | 100 | open | Main ingredient of guacamole? | Avocado | |
| Food | 200 | open | Country of origin of pizza? | Italy | Naples. |
| Food | 300 | mc | Which is a fruit? | *Tomato; Carrot; Potato; Onion | |
"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width':1366,'height':1024}, locale='de-DE', accept_downloads=True)
        await ctx.grant_permissions(['clipboard-read','clipboard-write'], origin='http://localhost:8765')
        pg = await ctx.new_page()
        pg.on('pageerror', lambda e: errors.append(('pageerror', str(e))))
        pg.on('console', lambda m: errors.append((m.type, m.text)) if m.type == 'error' and '404' not in m.text else None)
        await pg.goto(URL); await _started(pg); await pg.wait_for_timeout(600)
        print('jokers setting', await pg.evaluate('__cq.settings.jokers'), 'count', await pg.evaluate('__cq.game.jokers.length'), 'cells', await pg.evaluate('__cq.quiz.categories.length*__cq.quiz.points.length'))
        print('jokerCount table', await pg.evaluate('[4,6,9,12,20,25,30,36,48,64].map(n=>n+":"+__cq.jokerCount(n)).join(" ")'))
        # distribution of joker rows over many fresh games
        dist = await pg.evaluate('''(()=>{const q=__cq.quiz,rows=q.points.length,cols=q.categories.length;const rc=new Array(rows).fill(0);let maxR=0,maxC=0,N=3000;
          const pos=new Map();q.categories.forEach((c,ci)=>c.items.forEach((it,ri)=>pos.set(it.id,[ci,ri])));
          for(let i=0;i<N;i++){const g={jokers:[],played:{}};__cq.ensureJokers(q,g);const r=new Array(rows).fill(0),c=new Array(cols).fill(0);
            g.jokers.forEach(id=>{const [ci,ri]=pos.get(id);r[ri]++;c[ci]++;rc[ri]++;});maxR=Math.max(maxR,...r);maxC=Math.max(maxC,...c);}
          return {perRowAvg:rc.map(x=>+(x/N).toFixed(2)),topRowGames:0,maxR,maxC};})()''')
        print('distribution', dist)
        topshare = await pg.evaluate('''(()=>{const q=__cq.quiz,rows=q.points.length;const top=new Set(q.categories.map(c=>c.items[rows-1].id));let n=0;for(let i=0;i<3000;i++){const g={jokers:[],played:{}};__cq.ensureJokers(q,g);if(g.jokers.some(id=>top.has(id)))n++;}return n/3000;})()''')
        print('share of games with a joker on the highest value', round(topshare, 3))
        # menu
        await pg.click('#menuBtn'); await pg.wait_for_timeout(450)
        await pg.screenshot(path=SH+'01_menu.png')
        print('menu item', await pg.locator('.mitem', has_text='Spielregeln').inner_text())
        await pg.locator('.mitem', has_text='Spielregeln').click(); await pg.wait_for_timeout(450)
        await pg.screenshot(path=SH+'02_jokers_on.png')
        await pg.locator('#drawerBody .mitem.pu', has_text='Joker').click(); await pg.wait_for_timeout(450)
        check(errors, 'jokers off', await pg.evaluate('[__cq.settings.jokers, __cq.game.jokers.length]') == [False, 0])
        await pg.screenshot(path=SH+'03_jokers_off.png')
        await pg.locator('#drawerBody .mitem.pu', has_text='Joker').click(); await pg.wait_for_timeout(450)
        check(errors, 'jokers on again', await pg.evaluate('[__cq.settings.jokers, __cq.game.jokers.length]') == [True, 5])
        await pg.click('#drawerBack'); await pg.wait_for_timeout(350)
        # quizzes page
        await pg.locator('.mitem', has_text='Neues Quiz').click(); await pg.wait_for_timeout(400)
        check(errors, 'menu row "Neues Quiz" offers the same three ways, each with a short line', [x.split('\n') for x in await pg.locator('#drawerBody .create-way').all_inner_texts()] == [['Mit KI erstellen', 'Thema und Klasse eingeben, die KI schreibt die Fragen.'], ['Selbst erstellen', 'Leeres Quiz, die Fragen tippst du selbst ein.'], ['Datei öffnen', 'Gespeichertes Quiz oder Tabelle (CSV), z. B. von Kolleginnen und Kollegen.']])
        await pg.click('#drawerBack'); await pg.wait_for_timeout(350)
        await pg.locator('.mitem', has_text='Meine Quizze').click(); await pg.wait_for_timeout(400)
        await pg.screenshot(path=SH+'04_quizzes.png')
        check(errors, 'new quiz: "Mit KI erstellen" first, then "Selbst erstellen", "Datei öffnen"', await pg.locator('#drawerBody .tilebtn').all_inner_texts() == ['Mit KI erstellen', 'Selbst erstellen', 'Datei öffnen'])
        await pg.locator('.tilebtn', has_text='Mit KI erstellen').click(); await pg.wait_for_timeout(450)
        await pg.screenshot(path=SH+'05_ai_empty.png', full_page=True)
        copy = pg.locator('#drawerBody .ai-copy')
        claude, chatgpt = pg.locator('#drawerBody [data-ai="claude"]'), pg.locator('#drawerBody [data-ai="chatgpt"]')
        check(errors, 'copy and AI buttons disabled until topic and class are set', await copy.is_disabled() and await claude.is_disabled() and await chatgpt.is_disabled())
        check(errors, 'ChatGPT button comes first, both the same size and look', await pg.evaluate("""(() => { const b = [...document.querySelectorAll('#drawerBody [data-ai]')].map(x => [x.dataset.ai, x.getBoundingClientRect()]);
          return b.length === 2 && b[0][0] === 'chatgpt' && document.querySelectorAll('#drawerBody [data-ai].primary').length === 0 && Math.abs(b[0][1].width - b[1][1].width) < 1 && Math.abs(b[0][1].height - b[1][1].height) < 1; })()"""))
        inputs = pg.locator('#drawerBody input.inp')
        await inputs.nth(0).fill('Animals and food')
        await inputs.nth(1).fill('Klasse 6')
        check(errors, 'language, size and types closed behind one row that names the values', not await pg.locator('#drawerBody .langbtn').first.is_visible() and await pg.inner_text('#drawerBody .ai-more .mdetail') == 'Deutsch · 6 Kategorien · 100–500 · alle Fragetypen')
        await pg.click('#drawerBody .ai-more'); await pg.wait_for_timeout(150)
        await pg.locator('#drawerBody .langbtn').nth(1).click()
        for _ in range(4): await pg.locator('#drawerBody .stepper-row .sbtn').first.click()
        await inputs.nth(2).fill('100,200 , 300')
        await pg.locator('#drawerBody textarea').first.fill('Bezug zu Unit 3\nkeine Jahreszahlen')
        check(errors, 'the row shows the new values', await pg.inner_text('#drawerBody .ai-more .mdetail') == 'Englisch · 2 Kategorien · 100–300 · alle Fragetypen', await pg.inner_text('#drawerBody .ai-more .mdetail'))
        check(errors, 'copy enabled after filling in', not await copy.is_disabled())
        await copy.click(); await pg.wait_for_timeout(400)
        prompt = await pg.evaluate('navigator.clipboard.readText()')
        print('PROMPT:\n' + prompt)
        check(errors, 'prompt asks for an explanation column and distractors from misconceptions', '| Erklärung' in prompt and 'Denkfehler' in prompt and 'sechs Spalten' in prompt and 'nicht umfangreicher' in prompt)
        base = '{ topic: "T", audience: "Klasse 6", lang: "de", cats: 2, points: "100, 200", notes: "" }'
        p_old = await pg.evaluate('__cq.aiPrompt(Object.assign(%s, { mixed: false }))' % base)
        p_mc = await pg.evaluate('__cq.aiPrompt(Object.assign(%s, { types: ["mc"] }))' % base)
        p_ot = await pg.evaluate('__cq.aiPrompt(Object.assign(%s, { types: ["open", "tf"] }))' % base)
        check(errors, 'top values: second highest much harder, highest expert questions (3+ values)', '200 erheblich schwerer, 300 Expertenfragen' in prompt and 'nicht umfangreicher' in prompt)
        check(errors, 'fewer than three values: only "higher = harder"', 'Höhere Punktwerte bedeuten schwierigere Fragen, also anspruchsvoller' in p_old and 'Expertenfragen' not in p_old)
        check(errors, 'old draft "Nur offene": open questions only, five columns', 'fünf Spalten' in p_old and '„mc“' not in p_old)
        check(errors, 'only multiple choice: one type, distractors, no true/false', 'Verwende nur diesen Fragetyp: Multiple Choice' in p_mc and 'Denkfehler und Fehlvorstellungen' in p_mc and 'an zufälliger Stelle' in p_mc and 'nicht durch bloße Logik erraten' in p_mc and '„wf“' not in p_mc and '„offen“' not in p_mc)
        check(errors, 'open + true/false: both named, misconceptions as statements, no mc', 'offene Fragen (Typ „offen“) und Wahr/Falsch (Typ „wf“)' in p_ot and 'Irrtümer' in p_ot and '„mc“' not in p_ot)
        types = pg.locator('#drawerBody .ai-type')
        check(errors, 'question types: three ticks, all on by default', await types.count() == 3 and await pg.locator('#drawerBody .ai-type.active').count() == 3)
        await types.nth(1).click(); await types.nth(2).click(); await types.nth(0).click()
        check(errors, 'the last tick stays on', await pg.evaluate('[...document.querySelectorAll("#drawerBody .ai-type.active")].map(b => b.dataset.type)') == ['open'])
        await types.nth(1).click(); await types.nth(2).click()
        # B3: the buttons open the AI with the prompt in the link and copy it as well
        await pg.evaluate('window.__opened = []; window.open = (u, n, f) => { window.__opened.push([u, n, f]); return null; }; navigator.clipboard.writeText("")')
        await claude.click(); await chatgpt.click(); await pg.wait_for_timeout(300)
        opened = await pg.evaluate('window.__opened')
        from urllib.parse import unquote
        check(errors, 'Claude and ChatGPT open with the prompt', len(opened) == 2 and opened[0][0].startswith('https://claude.ai/new?q=') and opened[1][0].startswith('https://chatgpt.com/?q=')
              and unquote(opened[0][0].split('?q=', 1)[1]) == prompt and unquote(opened[1][0].split('?q=', 1)[1]) == prompt and opened[0][1] == '_blank', [o[0][:40] for o in opened], len(opened[0][0]) if opened else 0)
        check(errors, 'opening also copies the prompt', await pg.evaluate('navigator.clipboard.readText()') == prompt)
        await pg.screenshot(path=SH+'06_ai_filled.png')
        before = await pg.evaluate('__cq.store.order.length')
        await pg.locator('#drawerBody textarea.ai-paste').fill(ANSWER); await pg.wait_for_timeout(200)
        print('status', await pg.locator('.parse-status').inner_text())
        await pg.locator('#drawerBody .drawer-body, #drawerBody').first.evaluate('el=>el.scrollTop=1e5')
        await pg.screenshot(path=SH+'07_ai_pasted.png')
        await pg.locator('#drawerBody .btn', has_text='Quiz erstellen').click(); await pg.wait_for_timeout(600)
        q = await pg.evaluate('({topic:__cq.quiz.topic, lang:__cq.quiz.lang, points:__cq.quiz.points, cats:__cq.quiz.categories.map(c=>c.name), types:__cq.quiz.categories.flatMap(c=>c.items.map(i=>i.type)), jokersKey: "jokers" in __cq.quiz, gameJokers: __cq.game.jokers.length, n: __cq.store.order.length})')
        print('new quiz', q, 'before', before)
        check(errors, 'pasted table becomes a new quiz', q['n'] == before + 1 and q['topic'] == 'Animals and food' and q['lang'] == 'en' and q['points'] == [100, 200, 300] and q['cats'] == ['Animals', 'Food'])
        check(errors, 'question types recognised', q['types'] == ['open', 'mc', 'tf', 'open', 'open', 'mc'], q['types'])
        ex = await pg.evaluate('__cq.quiz.categories.flatMap(c => c.items.map(i => [i.a, i.ex]))')
        check(errors, 'explanation column: open -> ex next to the solution, mc/tf -> a', ex == [['Honey', 'Bees turn nectar into honey.'], ['Blue whales weigh up to 150 t.', ''], ['Spiders have eight legs, insects six.', ''], ['Avocado', ''], ['Italy', 'Naples.'], ['', '']], ex)
        check(errors, 'no per-quiz joker field, 1 joker for 6 questions', not q['jokersKey'] and q['gameJokers'] == 1)
        print('drawer title', await pg.locator('.drawer-head h2').inner_text(), '| joker section in edit:', await pg.locator('#drawerBody', has_text='Anzahl').count())
        await pg.screenshot(path=SH+'08_edit.png')
        print('draft', await pg.evaluate("localStorage.getItem('klassenquiz-ai-draft')"))
        await pg.click('#drawerClose'); await pg.wait_for_timeout(600)
        await pg.screenshot(path=SH+'09_board_new.png')
        # teacher key text
        await pg.click('#menuBtn'); await pg.wait_for_timeout(400)
        await pg.locator('.mitem', has_text='Lehrerschlüssel').click(); await pg.wait_for_timeout(500)
        print('key meta', await pg.locator('#printable .k-meta').inner_text())
        print('key joker tags', await pg.locator('#keylist .k-tags', has_text='JOKER').count())
        # key as a file for the phone: plain HTML, no scripts, all answers, readable on a phone
        await pg.screenshot(path=SH+'10_key_overlay.png')
        async with pg.expect_download() as dl:
            await pg.click('#shareKeyBtn')
        d = await dl.value; html = open(await d.path(), encoding='utf-8').read()
        check(errors, 'key file name', d.suggested_filename == 'Klassenquiz - Lösung - Animals and food.html', d.suggested_filename)
        answers = await pg.evaluate('__cq.quiz.categories.flatMap(c=>c.items.filter(i=>i.type==="open").map(i=>i.a))')
        check(errors, 'key file: topic and every open answer, no script', 'Animals and food' in html and all(a in html for a in answers) and '<script' not in html.lower(), answers)
        check(errors, 'key file: explanations of open and mc/tf questions', all(x in html for x in ('Bees turn nectar into honey.', 'Blue whales weigh up to 150 t.', 'Spiders have eight legs, insects six.', 'Naples.')))
        ph = await (await b.new_context(viewport={'width':390,'height':844}, device_scale_factor=2, java_script_enabled=False)).new_page()
        await ph.set_content(html); await ph.wait_for_timeout(300); await ph.screenshot(path=SH+'11_key_phone.png', full_page=True)
        check(errors, 'key file fits a phone (no sideways scrolling)', await ph.evaluate('document.documentElement.scrollWidth') <= 390, await ph.evaluate('document.documentElement.scrollWidth'))
        check(errors, 'key file uses the paper layout', await ph.evaluate('getComputedStyle(document.querySelector("#printable .k-sol")).borderLeftStyle') == 'solid' and await ph.evaluate('getComputedStyle(document.querySelector("#printable .k-q")).boxShadow') == 'none')
        await ph.context.close()
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(300)
        # reload: settings and quiz persisted
        await pg.evaluate('__cq.flush()'); await pg.wait_for_timeout(300)
        await pg.reload(); await pg.wait_for_function('document.body.classList.contains("ready")'); await pg.wait_for_timeout(400)
        check(errors, 'new quiz survives a reload', await pg.evaluate('[__cq.settings.jokers, __cq.quiz.topic, __cq.quiz.lang, __cq.game.jokers.length]') == [True, 'Animals and food', 'en', 1])
        # export: no jokers field
        await pg.click('#menuBtn'); await pg.wait_for_timeout(400); await pg.locator('.mitem', has_text='Meine Quizze').click(); await pg.wait_for_timeout(400)
        async with pg.expect_download() as dl:
            await pg.locator('#drawerBody .qz.active .sbtn').first.click(); await pg.locator('.popmenu .popitem', has_text='Als Datei sichern').click()   # "…" menu (Etappe 9)
        d = await dl.value; data = json.loads(open(await d.path(), encoding='utf-8').read())
        check(errors, 'export format', data.get('app') == 'classroom-quiz' and data.get('format') == 2 and sorted(data['quiz'].keys()) == ['categories', 'lang', 'points', 'topic'], sorted(data['quiz'].keys()))
        check(errors, 'export file name', d.suggested_filename == 'Klassenquiz - Animals and food.json', d.suggested_filename)
        # AI page again: class kept, topic cleared
        await pg.locator('.tilebtn', has_text='Mit KI erstellen').click(); await pg.wait_for_timeout(400)
        print('reopen values', await pg.locator('#drawerBody input.inp').evaluate_all('els=>els.map(e=>e.value)'))
        # CSV import path → new quiz
        await pg.evaluate('''(()=>{const f=new File(["Kategorie;Punkte;Frage;Antwort\\nTiere;100;Frage A;Antwort A\\nTiere;200;Frage B;Antwort B"],"Klassenquiz - Mein Test.csv",{type:"text/csv"});const dt=new DataTransfer();dt.items.add(f);const inp=document.getElementById("importInput");inp.files=dt.files;inp.dispatchEvent(new Event("change"));})()''')
        await pg.wait_for_timeout(700)
        check(errors, 'CSV file becomes a new quiz', await pg.evaluate('[__cq.quiz.topic, __cq.quiz.points, __cq.quiz.categories.length, __cq.store.order.length]') == ['Mein Test', [100, 200], 1, 8])
        print('errors', errors)
        await b.close()
asyncio.run(main())
