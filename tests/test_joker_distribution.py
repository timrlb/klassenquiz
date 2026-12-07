import asyncio
from playwright.async_api import async_playwright
from _common import URL, SHOTS, CHROME
SH = SHOTS + 'joker_distribution_'
errors = []
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        pg = await (await b.new_context(viewport={'width':1366,'height':1024})).new_page()
        pg.on('pageerror', lambda e: errors.append(str(e)))
        await pg.goto(URL); await pg.wait_for_function('document.body.classList.contains("ready")'); await pg.wait_for_timeout(500)
        dist = await pg.evaluate('''(()=>{const q=__cq.quiz,rows=q.points.length,cols=q.categories.length;const rc=new Array(rows).fill(0);let maxR=0,maxC=0,twoCol=0,top=0,N=4000;
          const pos=new Map();q.categories.forEach((c,ci)=>c.items.forEach((it,ri)=>pos.set(it.id,[ci,ri])));
          for(let i=0;i<N;i++){const g={jokers:[],played:{}};__cq.ensureJokers(q,g);const r=new Array(rows).fill(0),c=new Array(cols).fill(0);
            g.jokers.forEach(id=>{const [ci,ri]=pos.get(id);r[ri]++;c[ci]++;rc[ri]++;});maxR=Math.max(maxR,...r);maxC=Math.max(maxC,...c);if(Math.max(...c)>1)twoCol++;if(r[rows-1])top++;}
          return {perRowAvg:rc.map(x=>+(x/N).toFixed(2)),maxR,maxC,gamesWithTwoInAColumn:+(twoCol/N).toFixed(2),gamesWithTopJoker:+(top/N).toFixed(2)};})()''')
        print('distribution', dist)
        mid = await pg.evaluate('''(()=>{const q=__cq.quiz;const ids=q.categories.flatMap(c=>c.items.map(i=>i.id));const out={};
          for(const played of [0,10,15,20,25,28]){const g={jokers:[],played:{}};ids.slice(0,played).forEach(id=>g.played[id]={alloc:{}});
            const g2=JSON.parse(JSON.stringify(g));__cq.ensureJokers(q,g,true);__cq.ensureJokers(q,g2);out[played]=[g.jokers.length,g2.jokers.length];}
          return out;})()''')
        print('switch on mid-game (played: [deal, plain reload])', mid)
        await pg.click('#menuBtn'); await pg.wait_for_timeout(450); await pg.screenshot(path=SH+'01_menu.png')
        await pg.locator('.mitem', has_text='Joker & Power-Ups').click(); await pg.wait_for_timeout(450); await pg.screenshot(path=SH+'02_jokers.png')
        await pg.locator('#drawerBody .mitem.pu', has_text='Joker').click(); await pg.wait_for_timeout(450); await pg.screenshot(path=SH+'03_jokers_off.png')
        print('off', await pg.evaluate('[__cq.settings.jokers,__cq.game.jokers.length]'))
        await pg.locator('#drawerBody .mitem.pu', has_text='Joker').click(); await pg.wait_for_timeout(300)
        print('on', await pg.evaluate('[__cq.settings.jokers,__cq.game.jokers.length]'))
        print('errors', errors); await b.close()
asyncio.run(main())
