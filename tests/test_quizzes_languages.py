import asyncio, json
from playwright.async_api import async_playwright
from _common import URL, SHOTS, CHROME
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
        print('lang', await pg.evaluate('document.documentElement.lang'), 'timer', await pg.evaluate('__cq.settings.timer'))
        print('quizzes', await pg.evaluate('__cq.store.order.map(id=>__cq.quizzes[id].topic)'), 'active', await pg.evaluate('__cq.quiz.topic'))
        await pg.screenshot(path=SH+'01_board_de.png')
        # menu: quizzes page, no sample link
        await pg.click('#menuBtn'); await pg.wait_for_timeout(400); await pg.locator('.mitem', has_text='Meine Quizze').click(); await pg.wait_for_timeout(400)
        print('sample link', await pg.locator('#drawerBody .linkbtn').count())
        await pg.screenshot(path=SH+'02_quizzes.png')
        async with pg.expect_download() as dl:
            await pg.locator('#drawerBody .qz .sbtn').first.click()
        d = await dl.value; print('export name', d.suggested_filename)
        data = json.loads(open(await d.path(), encoding='utf-8').read()); print('export app', data['app'], data['quiz']['topic'])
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
        print('old install ->', await pg2.evaluate('__cq.store.order.map(id=>__cq.quizzes[id].topic)'), 'active', await pg2.evaluate('__cq.quiz.topic'), 'timer kept', await pg2.evaluate('__cq.settings.timer'))
        await pg2.reload(); await ready(pg2)
        print('after reload (no duplicates)', len(await pg2.evaluate('__cq.store.order')))
        print('errors', errors)
        await b.close()
asyncio.run(main())
