import asyncio, json
from playwright.async_api import async_playwright
from _common import URL, SHOTS, CHROME
SH = SHOTS + 'ai_quiz_'
errors = []
async def _started(pg):
    await pg.wait_for_function('document.body.classList.contains("ready")')
    if await pg.evaluate("window.__cq && !__cq.game.started && (__cq.startGame(), true)"):
        await pg.wait_for_timeout(4300)
ANSWER = """| Kategorie | Punkte | Typ | Frage | Antwort |
|---|---|---|---|---|
| Animals | 100 | open | What do bees make? | Honey |
| Animals | 200 | mc | Largest mammal? | *Blue whale; Elephant; Giraffe; Hippo |
| Animals | 300 | wf | Spiders are insects. | falsch |
| Food | 100 | open | Main ingredient of guacamole? | Avocado |
| Food | 200 | open | Country of origin of pizza? | Italy |
| Food | 300 | mc | Which is a fruit? | *Tomato; Carrot; Potato; Onion |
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
        print('menu item', await pg.locator('.mitem', has_text='Joker & Power-Ups').inner_text())
        await pg.locator('.mitem', has_text='Joker & Power-Ups').click(); await pg.wait_for_timeout(450)
        await pg.screenshot(path=SH+'02_jokers_on.png')
        await pg.locator('#drawerBody .mitem.pu', has_text='Joker').click(); await pg.wait_for_timeout(450)
        print('after off', await pg.evaluate('[__cq.settings.jokers, __cq.game.jokers.length]'))
        await pg.screenshot(path=SH+'03_jokers_off.png')
        await pg.locator('#drawerBody .mitem.pu', has_text='Joker').click(); await pg.wait_for_timeout(450)
        print('after on', await pg.evaluate('[__cq.settings.jokers, __cq.game.jokers.length]'))
        await pg.click('#drawerBack'); await pg.wait_for_timeout(350)
        # quizzes page
        await pg.locator('.mitem', has_text='Meine Quizze').click(); await pg.wait_for_timeout(400)
        await pg.screenshot(path=SH+'04_quizzes.png')
        await pg.locator('.tilebtn', has_text='Neues Quiz mit KI').click(); await pg.wait_for_timeout(450)
        await pg.screenshot(path=SH+'05_ai_empty.png', full_page=True)
        copy = pg.locator('#drawerBody .btn', has_text='KI-Auftrag kopieren')
        print('copy disabled initially', await copy.is_disabled(), '| hint:', await pg.locator('.ai-hint').inner_text())
        inputs = pg.locator('#drawerBody input.inp')
        await inputs.nth(0).fill('Animals and food')
        await inputs.nth(1).fill('Klasse 6')
        await pg.locator('#drawerBody .langbtn').nth(1).click()
        for _ in range(4): await pg.locator('#drawerBody .stepper-row .sbtn').first.click()
        await inputs.nth(2).fill('100,200 , 300')
        await pg.locator('#drawerBody textarea').first.fill('Bezug zu Unit 3\nkeine Jahreszahlen')
        print('copy disabled after fill', await copy.is_disabled(), '| hint:', await pg.locator('.ai-hint').inner_text())
        await copy.click(); await pg.wait_for_timeout(400)
        print('PROMPT:\n' + await pg.evaluate('navigator.clipboard.readText()'))
        await pg.screenshot(path=SH+'06_ai_filled.png')
        before = await pg.evaluate('__cq.store.order.length')
        await pg.locator('#drawerBody textarea.ai-paste').fill(ANSWER); await pg.wait_for_timeout(200)
        print('status', await pg.locator('.parse-status').inner_text())
        await pg.locator('#drawerBody .drawer-body, #drawerBody').first.evaluate('el=>el.scrollTop=1e5')
        await pg.screenshot(path=SH+'07_ai_pasted.png')
        await pg.locator('#drawerBody .btn', has_text='Quiz erstellen').click(); await pg.wait_for_timeout(600)
        q = await pg.evaluate('({topic:__cq.quiz.topic, lang:__cq.quiz.lang, points:__cq.quiz.points, cats:__cq.quiz.categories.map(c=>c.name), types:__cq.quiz.categories.flatMap(c=>c.items.map(i=>i.type)), jokersKey: "jokers" in __cq.quiz, gameJokers: __cq.game.jokers.length, n: __cq.store.order.length})')
        print('new quiz', q, 'before', before)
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
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(300)
        # reload: settings and quiz persisted
        await pg.evaluate('__cq.flush()'); await pg.wait_for_timeout(300)
        await pg.reload(); await pg.wait_for_function('document.body.classList.contains("ready")'); await pg.wait_for_timeout(400)
        print('after reload', await pg.evaluate('[__cq.settings.jokers, __cq.quiz.topic, __cq.quiz.lang, __cq.game.jokers.length]'))
        # export: no jokers field
        await pg.click('#menuBtn'); await pg.wait_for_timeout(400); await pg.locator('.mitem', has_text='Meine Quizze').click(); await pg.wait_for_timeout(400)
        async with pg.expect_download() as dl:
            await pg.locator('#drawerBody .qz.active .sbtn').first.click()
        d = await dl.value; data = json.loads(open(await d.path(), encoding='utf-8').read())
        print('export keys', sorted(data['quiz'].keys()))
        # AI page again: class kept, topic cleared
        await pg.locator('.tilebtn', has_text='Neues Quiz mit KI').click(); await pg.wait_for_timeout(400)
        print('reopen values', await pg.locator('#drawerBody input.inp').evaluate_all('els=>els.map(e=>e.value)'))
        # CSV import path → new quiz
        await pg.evaluate('''(()=>{const f=new File(["Kategorie;Punkte;Frage;Antwort\\nTiere;100;Frage A;Antwort A\\nTiere;200;Frage B;Antwort B"],"Klassenquiz - Mein Test.csv",{type:"text/csv"});const dt=new DataTransfer();dt.items.add(f);const inp=document.getElementById("importInput");inp.files=dt.files;inp.dispatchEvent(new Event("change"));})()''')
        await pg.wait_for_timeout(700)
        print('csv import', await pg.evaluate('[__cq.quiz.topic, __cq.quiz.points, __cq.quiz.categories.length, __cq.store.order.length]'))
        print('errors', errors)
        await b.close()
asyncio.run(main())
