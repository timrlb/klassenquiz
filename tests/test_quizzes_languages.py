import asyncio, json
from playwright.async_api import async_playwright
from _common import URL, SHOTS, CHROME, check
SH = SHOTS + 'quizzes_languages_'
errors = []
async def _started(pg):
    await pg.wait_for_function('document.body.classList.contains("ready")')
    if await pg.evaluate("window.__cq && !__cq.game.started && (__cq.startGame(), true)"):
        await pg.wait_for_timeout(4300)

async def ready(pg): await _started(pg); await pg.wait_for_timeout(900)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width':1366,'height':1024}, locale='en-US', accept_downloads=True)
        pg = await ctx.new_page()
        pg.on('pageerror', lambda e: errors.append(('pageerror', str(e))))
        pg.on('console', lambda m: errors.append((m.type, m.text)) if m.type == 'error' and '404' not in m.text else None)
        await pg.goto(URL); await ready(pg)
        check(errors, 'new device: German menu, 30 s countdown', [await pg.evaluate('document.documentElement.lang'), await pg.evaluate('__cq.settings.timer')] == ['de', 30])
        check(errors, 'new device: five sample quizzes', len(await pg.evaluate('__cq.store.order')) == 5, await pg.evaluate('__cq.store.order.map(id=>__cq.quizzes[id].topic)'))
        await pg.screenshot(path=SH+'01_board_de.png')
        # menu: quizzes page, no sample link
        await pg.click('#menuBtn'); await pg.wait_for_timeout(400); await pg.locator('.mitem', has_text='Meine Quizze').click(); await pg.wait_for_timeout(400)
        print('sample link', await pg.locator('#drawerBody .linkbtn').count())
        shown = await pg.locator('#drawerBody .qz-title').all_inner_texts()
        check(errors, 'quizzes sorted by language (de, en, fr, es), then grade', [s.split('(')[-1] for s in shown] == ['Deutsch 6)', 'English 7)', 'English K2)', 'Français 8)', 'Español 9)'], shown)
        grades = await pg.evaluate('''() => ['Bruchrechnung Klasse 7', 'Brüche (7a)', 'Mix (5/6)', '8. Klasse Mathe', 'Weltkrieg (1914-1918)', 'Unit 3', 'Klassenarbeit 3',
          'Q2 Abitur', 'EF Vokabeln', 'Year 10 Biology', 'Top 10 (Englisch 7) (Kopie)', 'Kapitel 3 (Kl. 9)'].map(__cq.quizGrade)''')
        check(errors, 'grade read from the title', grades == [7, 7, 5, 8, None, None, None, 13, 11, 10, 7, 9], grades)
        # a quiz added later lands in its place: German without grade after the German ones with a grade, before English
        order = await pg.evaluate('''() => { const q = __cq.quizzes, ids = __cq.store.order.filter(id => q[id].lang !== 'de').slice(-2), keep = ids.map(id => [q[id].topic, q[id].lang]);
          q[ids[0]].topic = 'Ohne Klasse'; q[ids[1]].topic = 'Zahlen (Klasse 5)'; ids.forEach(id => q[id].lang = 'de');
          const out = __cq.sortedQuizIds().map(id => q[id].topic); ids.forEach((id, i) => { q[id].topic = keep[i][0]; q[id].lang = keep[i][1]; }); return out; }''')
        check(errors, 'German quizzes: grade 5, 6, then no grade; then English', order[:3] == ['Zahlen (Klasse 5)', 'Wortarten, Satzglieder & Kommata (Deutsch 6)', 'Ohne Klasse'] and 'English' in order[3], order)
        await pg.screenshot(path=SH+'02_quizzes.png')
        async with pg.expect_download() as dl:
            await pg.locator('#drawerBody .qz .sbtn').first.click()
        d = await dl.value; data = json.loads(open(await d.path(), encoding='utf-8').read())
        check(errors, 'export name', d.suggested_filename.startswith('Klassenquiz - ') and d.suggested_filename.endswith('.json'), d.suggested_filename)
        check(errors, 'export content', data['app'] == 'classroom-quiz' and data['format'] == 2 and data['quiz']['topic'] == await pg.evaluate('__cq.quiz.topic'))
        await pg.click('#drawerClose'); await pg.wait_for_timeout(300)
        # open some cards in each quiz
        topics = await pg.evaluate('__cq.store.order.map(id=>[id,__cq.quizzes[id].topic])')
        for k, (qid, topic) in enumerate(topics[:4]):
            if k:
                await pg.click('#menuBtn'); await pg.wait_for_timeout(400); await pg.locator('.mitem', has_text='Meine Quizze').click(); await pg.wait_for_timeout(300)
                await pg.locator('#drawerBody .qz-main').nth(k).click(); await pg.wait_for_timeout(300); await pg.click('#drawerClose'); await pg.wait_for_timeout(700)
                if await pg.evaluate('!__cq.game.started && (__cq.startGame(), true)'): await pg.wait_for_timeout(4300)
            await pg.screenshot(path=SH+f'03_board_{k}.png')
            # open an MC tile: find first mc item index on board
            idx = await pg.evaluate('(()=>{const q=__cq.quiz,cols=q.categories.length;for(let r=0;r<5;r++)for(let c=0;c<cols;c++){const it=q.categories[c].items[r];if(it.type==="mc"&&!__cq.game.jokers.includes(it.id)&&r>0)return r*cols+c}return 0})()')
            await pg.locator('.tile').nth(idx).click(); await pg.wait_for_timeout(1300)
            await pg.screenshot(path=SH+f'04_mc_{k}.png')
            await pg.click('#revealBtn'); await pg.wait_for_timeout(1000); await pg.screenshot(path=SH+f'05_mc_back_{k}.png')
            await pg.locator('.achip.neutral').first.click(); await pg.wait_for_timeout(900)
        # simulate an older installation: only English 7, meta without seed
        await pg.evaluate('''(async()=>{const id=Object.keys(__cq.quizzes).find(i=>__cq.quizzes[i].topic.startsWith('Passive'));
          const q=JSON.parse(JSON.stringify(__cq.quizzes[id]));
          await new Promise((res,rej)=>{const r=indexedDB.open('classroom-quiz');r.onsuccess=()=>{const db=r.result;const tx=db.transaction('kv','readwrite');const st=tx.objectStore('kv');st.clear();st.put({order:[id],activeId:id,lang:'de',sound:true,timer:0},'meta');st.put(q,'quiz:'+id);tx.oncomplete=()=>{db.close();res()};tx.onerror=rej};r.onerror=rej});})()''')
        pg2 = await ctx.new_page(); await pg.close()
        pg2.on('pageerror', lambda e: errors.append(('pageerror2', str(e))))
        await pg2.goto(URL); await ready(pg2)
        old = await pg2.evaluate('__cq.store.order.map(id=>__cq.quizzes[id].topic)')
        check(errors, 'old install keeps its quiz first and gets the missing samples once', len(old) == 5 and old[0].startswith('Passive'), old)
        check(errors, 'old install keeps active quiz and settings', (await pg2.evaluate('__cq.quiz.topic')).startswith('Passive') and await pg2.evaluate('__cq.settings.timer') == 0)
        await pg2.reload(); await ready(pg2)
        check(errors, 'no duplicates after a reload', len(await pg2.evaluate('__cq.store.order')) == 5)
        print('errors', errors)
        await b.close()
asyncio.run(main())
