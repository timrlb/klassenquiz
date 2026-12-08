import asyncio
from playwright.async_api import async_playwright
from _common import URL, SHOTS, CHROME, check
SH = SHOTS + 'joker_distribution_'
errors = []
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        pg = await (await b.new_context(viewport={'width':1366,'height':1024})).new_page()
        pg.on('pageerror', lambda e: errors.append(str(e)))
        await pg.goto(URL); await pg.wait_for_function('document.body.classList.contains("ready")'); await pg.wait_for_timeout(500)
        dist = await pg.evaluate('''(()=>{const q=__cq.quiz,rows=q.points.length,cols=q.categories.length;const rc=new Array(rows).fill(0);let maxR=0,maxC=0,twoCol=0,top=0,low=0,N=4000;
          const pos=new Map();q.categories.forEach((c,ci)=>c.items.forEach((it,ri)=>pos.set(it.id,[ci,ri])));
          for(let i=0;i<N;i++){const g={jokers:[],played:{}};__cq.ensureJokers(q,g);const r=new Array(rows).fill(0),c=new Array(cols).fill(0);
            g.jokers.forEach(id=>{const [ci,ri]=pos.get(id);r[ri]++;c[ci]++;rc[ri]++;});maxR=Math.max(maxR,...r);maxC=Math.max(maxC,...c);if(Math.max(...c)>1)twoCol++;if(r[rows-1])top++;if(r.slice(0,3).reduce((a,b)=>a+b,0)===g.jokers.length)low++;}
          return {perRowAvg:rc.map(x=>+(x/N).toFixed(2)),maxR,maxC,gamesWithTwoInAColumn:+(twoCol/N).toFixed(2),gamesWithTopJoker:+(top/N).toFixed(2),gamesAllOn100to300:+(low/N).toFixed(2)};})()''')
        print('distribution', dist)
        check(errors, 'at most 2 jokers per row, one per category', dist['maxR'] <= 2 and dist['maxC'] <= 1, dist['maxR'], dist['maxC'])
        avg = dist['perRowAvg']
        check(errors, 'jokers lean a little towards low values', all(avg[i] > avg[i + 1] for i in range(len(avg) - 1)), avg)
        check(errors, 'spread evenly: the highest value gets about half as many as the lowest', 0.4 <= avg[-1] / avg[0] <= 0.62, avg)
        check(errors, 'rarely all on 100-300 (Tim: "alle bei 100-300")', dist['gamesAllOn100to300'] <= 0.2, dist['gamesAllOn100to300'])
        mid = await pg.evaluate('''(()=>{const q=__cq.quiz;const ids=q.categories.flatMap(c=>c.items.map(i=>i.id));const out={};
          for(const played of [0,10,15,20,25,28]){const g={jokers:[],played:{}};ids.slice(0,played).forEach(id=>g.played[id]={alloc:{}});
            const g2=JSON.parse(JSON.stringify(g));__cq.ensureJokers(q,g,true);__cq.ensureJokers(q,g2);out[played]=[g.jokers.length,g2.jokers.length];}
          return out;})()''')
        print('switch on mid-game (played: [deal, plain reload])', mid)
        for played, (deal, plain) in mid.items():
            n = int(played); want = int(5 * (30 - n) / 30 + 0.5)   # Math.round: in proportion to the open fields
            check(errors, f'{n} of 30 played: switching on deals {want}, reload adds {5 if n == 0 else 0}', deal == want and plain == (5 if n == 0 else 0), [deal, plain])
        await pg.click('#menuBtn'); await pg.wait_for_timeout(450); await pg.screenshot(path=SH+'01_menu.png')
        await pg.locator('.mitem', has_text='Spielmodus & Joker').click(); await pg.wait_for_timeout(450); await pg.screenshot(path=SH+'02_jokers.png')
        await pg.locator('#drawerBody .mitem.pu', has_text='Joker').click(); await pg.wait_for_timeout(450); await pg.screenshot(path=SH+'03_jokers_off.png')
        check(errors, 'off removes open jokers', await pg.evaluate('[__cq.settings.jokers,__cq.game.jokers.length]') == [False, 0])
        await pg.locator('#drawerBody .mitem.pu', has_text='Joker').click(); await pg.wait_for_timeout(300)
        check(errors, 'on deals them again', await pg.evaluate('[__cq.settings.jokers,__cq.game.jokers.length]') == [True, 5])
        # Small quiz (10 fields, 2 jokers): switching on late only adds jokers in proportion to the open fields.
        small = await pg.evaluate('''(()=>{const q={points:[100,200,300,400,500],categories:[0,1].map(c=>({id:'c'+c,items:[0,1,2,3,4].map(r=>({id:'s'+c+r}))}))};
          const ids=q.categories.flatMap(c=>c.items.map(i=>i.id));const out={};
          for(const played of [0,5,7,8,9,10]){const g={jokers:[],played:{}};ids.slice(0,played).forEach(id=>g.played[id]={alloc:{}});__cq.ensureJokers(q,g,true);out[played]=g.jokers.length;}
          return out;})()''')
        print('10 fields, switch on after n played', small)
        check(errors, '10 fields: switching on after 0/5/7/8/9/10 played hides 2/1/1/0/0/0', [small[k] for k in ('0', '5', '7', '8', '9', '10')] == [2, 1, 1, 0, 0, 0], small)
        # Off and on again restores the very same open jokers (more than the proportional share of 1 for 5 open fields).
        await pg.evaluate('''(()=>{const g=__cq.game,jk=g.jokers.slice(),rest=__cq.quiz.categories.flatMap(c=>c.items.map(i=>i.id)).filter(id=>!jk.includes(id));
          jk.slice(0,3).forEach(id=>g.played[id]={alloc:{},jk:true});rest.slice(0,22).forEach(id=>g.played[id]={alloc:{}});})()''')
        before = await pg.evaluate('__cq.game.jokers.filter(id=>!__cq.game.played[id]).sort()')
        await pg.locator('#drawerBody .mitem.pu', has_text='Joker').click(); await pg.wait_for_timeout(300)
        await pg.locator('#drawerBody .mitem.pu', has_text='Joker').click(); await pg.wait_for_timeout(300)
        after = await pg.evaluate('__cq.game.jokers.filter(id=>!__cq.game.played[id]).sort()')
        check(errors, '25 of 30 played: off and on again keeps the same 2 open jokers', len(before) == 2 and after == before, before, after)
        # Too few open fields: the switch is on, no joker is added, and the message says why.
        await pg.locator('#drawerBody .mitem.pu', has_text='Joker').click(); await pg.wait_for_timeout(300)
        # play the two parked jokers first: a parked joker that is still open comes back on purpose, which is not what this checks
        await pg.evaluate('''(parked)=>{const g=__cq.game,open=__cq.quiz.categories.flatMap(c=>c.items.map(i=>i.id)).filter(id=>!g.played[id]);parked.concat(open.filter(id=>!parked.includes(id))).slice(0,3).forEach(id=>g.played[id]={alloc:{}});}''', after)
        await pg.locator('#drawerBody .mitem.pu', has_text='Joker').click(); await pg.wait_for_timeout(400)
        late = await pg.evaluate('[__cq.settings.jokers, __cq.game.jokers.filter(id=>!__cq.game.played[id]).length, document.getElementById("toast").textContent]')
        await pg.screenshot(path=SH+'04_too_few_open.png')
        check(errors, '28 of 30 played: switching on adds none and says so', late[0] is True and late[1] == 0 and 'zu wenige Fragen offen' in late[2], late)
        counts = await pg.evaluate('[4,6,9,12,20,25,30,36,48,64].map(n=>__cq.jokerCount(n))')
        check(errors, 'joker count = round(fields / 6), at most 10', counts == [1, 1, 2, 2, 3, 4, 5, 6, 8, 10], counts)
        print('errors', errors); await b.close()
asyncio.run(main())
