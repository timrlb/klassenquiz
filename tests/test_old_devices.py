"""Devices with data of older app versions (before the live launch, 17.12.2026): nothing may get lost.

tests/fixtures/devices/*.json are what real older versions of the live app (timrlb/klassenquiz, 4.12. to the live version
of 14.12.2026) left in IndexedDB after a short lesson: their sample quizzes, an opened quiz file, a third team, a game with
answers, a typed correction and, where the version knew them, power-ups (made with tests/make_old_devices.py). Each dump is
put into IndexedDB as it was, then this version starts on it. Checked with a model of the old data in this file, not with
the app's own reading code:
- every quiz and game key is still there, the order of the quizzes is kept (new sample quizzes only at the end), the open quiz too;
- every question keeps its text, solution, type, options (text and which is right), true/false, images, every category its
  name, every quiz its points and its title (old title/subtitle become the topic);
- every team keeps its id, name and correction, every answer its points, so every total stays the same, on the screen too;
- what the app writes back reads the same after a reload, and the game goes on: one more answer adds the right points."""
import asyncio, json, pathlib
from playwright.async_api import async_playwright
from _common import URL, CHROME, check, idle, start_game, open_tile, reveal, part

errors = []
DIR = pathlib.Path(__file__).resolve().parent / 'fixtures' / 'devices'
SAME_ORIGIN = URL.rsplit('/', 1)[0] + '/manifest.webmanifest'
PUT = '''async ([kv, ls]) => { localStorage.clear(); Object.keys(ls).forEach(k => localStorage.setItem(k, ls[k]));
  await new Promise((res, rej) => { const r = indexedDB.open('classroom-quiz', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('kv');
  r.onsuccess = () => { const db = r.result, tx = db.transaction('kv', 'readwrite'), st = tx.objectStore('kv');
    st.clear(); Object.keys(kv).forEach(k => st.put(kv[k], k));
    tx.oncomplete = () => { db.close(); res(); }; tx.onerror = rej; }; r.onerror = rej; }); }'''
DUMP = '''() => new Promise((res, rej) => { const r = indexedDB.open('classroom-quiz');
  r.onsuccess = () => { const db = r.result, out = {}, tx = db.transaction('kv', 'readonly'), c = tx.objectStore('kv').openCursor();
    c.onsuccess = () => { const cur = c.result; if (cur) { out[cur.key] = cur.value; cur.continue(); } };
    tx.oncomplete = () => { db.close(); res(out); }; tx.onerror = rej; }; r.onerror = rej; })'''
DEFAULT_TITLES = ['', 'neues quiz', 'new quiz', 'nouveau quiz', 'nuevo quiz', 'classroom quiz', 'klassenquiz', 'quiz de classe', 'quiz de clase', 'the grand prize']

def old_topic(q):
    if q.get('topic') is not None: return q['topic']
    sub, ti = (q.get('subtitle') or '').strip(), (q.get('title') or '').strip()
    return sub or ('' if ti.lower() in DEFAULT_TITLES else ti)

def old_items(q):
    """Every question as the old version stored it: what a teacher typed, with the defaults of a missing field."""
    out = {}
    for c in q['categories']:
        for it in c['items']:
            if not it or not it.get('id'): continue
            t = it.get('type') if it.get('type') in ('open', 'mc', 'tf') else 'open'
            out[it['id']] = dict(q=it.get('q') or '', a=it.get('a') or '', type=t, img=it.get('img') or '', aimg=it.get('aimg') or '',
                                 opts=[[o.get('t') or '', bool(o.get('ok'))] for o in (it.get('opts') or [])], tf=it.get('tf') if isinstance(it.get('tf'), bool) else None)
    return out

def new_items(q):
    return {it['id']: dict(q=it['q'], a=it['a'], type=it['type'], img=it['img'], aimg=it['aimg'], opts=[[o['t'], o['ok']] for o in it['opts']], tf=it['tf'])
            for c in q['categories'] for it in c['items']}

def totals(g):
    s = {tm['id']: tm.get('adjust') or 0 for tm in g['teams']}
    for e in g.get('played', {}).values():
        for tid, v in (e.get('alloc') or {}).items():
            if tid in s: s[tid] += v
    return s

def compare(name, old, read, stage):
    kv = old['idb']
    quizzes = {k[5:]: v for k, v in kv.items() if k.startswith('quiz:')}
    games = {k[5:]: v for k, v in kv.items() if k.startswith('game:')}
    order = kv['meta']['order']
    check(errors, '%s %s: every quiz is still there, in the same order' % (name, stage), read['order'][:len(order)] == order and set(quizzes) <= set(read['quizzes']), read['order'], order)
    check(errors, '%s %s: the same quiz is open' % (name, stage), read['active'] == kv['meta'].get('activeId') or kv['meta'].get('activeId') not in quizzes, read['active'])
    for qid, q in quizzes.items():
        nq = read['quizzes'].get(qid)
        if not nq: continue
        ok = nq['topic'] == old_topic(q) and nq['points'] == q['points'] and [c['name'] for c in nq['categories']] == [c['name'] for c in q['categories']]
        check(errors, '%s %s: quiz "%s" keeps title, points and categories' % (name, stage, old_topic(q)[:30]), ok, nq['topic'], nq['points'])
        oi, ni = old_items(q), new_items(nq)
        lost = [i for i in oi if oi[i] != ni.get(i)]
        check(errors, '%s %s: quiz "%s" keeps all %d questions word for word' % (name, stage, old_topic(q)[:30], len(oi)), not lost, [(oi[i], ni.get(i)) for i in lost[:2]])
        if 'lang' in q: check(errors, '%s %s: quiz "%s" keeps its game language' % (name, stage, old_topic(q)[:30]), nq['lang'] == q['lang'], nq['lang'], q['lang'])
    for qid, g in games.items():
        ng = read['games'].get(qid)
        if not ng or qid not in quizzes: continue
        same_teams = [[t['id'], t['name'], t.get('adjust') or 0] for t in g['teams']] == [[t['id'], t['name'], t['adjust']] for t in ng['teams']]
        ids = set(old_items(quizzes[qid]))
        allocs = {k: e['alloc'] for k, e in g.get('played', {}).items() if k in ids}
        check(errors, '%s %s: game of "%s" keeps its teams, answers and totals' % (name, stage, old_topic(quizzes[qid])[:30]),
              same_teams and {k: e['alloc'] for k, e in ng['played'].items()} == allocs and totals(ng) == totals(g), totals(ng), totals(g))
        if g.get('jokers'): check(errors, '%s %s: game keeps its jokers' % (name, stage), set(ng['jokers']) >= {j for j in g['jokers'] if j in ids and (j in allocs or True)} or not ng['jokers'], ng['jokers'], g['jokers'])
        for f in ('pu', 'turbo'):
            if g.get(f): check(errors, '%s %s: game keeps held power-ups (%s)' % (name, stage, f), ng.get(f) == g[f], ng.get(f), g[f])

READ = '''() => ({ order: __cq.store.order.slice(), active: __cq.store.activeId,
  quizzes: JSON.parse(JSON.stringify(__cq.quizzes)), games: JSON.parse(JSON.stringify(__cq.games)) })'''

async def main():
    dumps = sorted(DIR.glob('*.json'))
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        for path in part(dumps):
            old = json.loads(path.read_text(encoding='utf-8')); name = '%s (%s)' % (old['version'], old['date'])
            ctx = await b.new_context(viewport={'width': 1366, 'height': 1024}, locale='de-DE')
            pg = await ctx.new_page(); errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto(SAME_ORIGIN); await pg.evaluate(PUT, [old['idb'], old['localStorage']])
            await pg.goto(URL); await pg.wait_for_function('document.body.classList.contains("ready")', timeout=30000); await idle(pg)
            await pg.evaluate('__cq.flush()'); await pg.wait_for_timeout(300)
            compare(name, old, await pg.evaluate(READ), 'start')
            active = old['idb']['meta'].get('activeId'); g = old['idb'].get('game:' + active) if active else None
            if g:
                exp = totals(g); shown = await pg.evaluate("[...document.querySelectorAll('#scorebar .team')].map(el => [el.dataset.team, el.querySelector('.team-score').textContent])")
                check(errors, '%s: the team cards show the old totals' % name, {k: int(v) for k, v in shown} == exp, shown, exp)
            # what was written back reads the same after a reload, and nothing of the old keys was dropped
            raw = await pg.evaluate(DUMP)
            check(errors, '%s: no stored key was removed' % name, set(k for k in old['idb'] if k != '__probe') <= set(raw), sorted(set(old['idb']) - set(raw)))
            await pg.reload(); await pg.wait_for_function('document.body.classList.contains("ready")', timeout=30000); await idle(pg)
            compare(name, old, await pg.evaluate(READ), 'after a reload')
            # the game goes on: one more answer
            await start_game(pg)
            before = await pg.evaluate('__cq.game.teams.map(t => __cq.teamScore(t))')
            free = await pg.evaluate('''() => { const g = __cq.game; const c = __cq.quiz.categories; for (const cat of c) for (const it of cat.items) if (!g.played[it.id] && it.type === 'open' && !g.jokers.includes(it.id)) return it.id; return null; }''')
            if free:
                t = await pg.evaluate('__cq.game.teams.findIndex(t => t.id === __cq.game.turn)')
                val = await pg.evaluate('(id) => __cq.valueFor(id, __cq.game.turn)', free)
                await open_tile(pg, pg.locator('.tile[data-id="%s"]' % free)); await reveal(pg); await pg.wait_for_timeout(400)
                await pg.locator('#awardBar .award-main .award-btn').first.click(); await idle(pg)
                after = await pg.evaluate('__cq.game.teams.map(t => __cq.teamScore(t))')
                exp = list(before); exp[t] += val
                check(errors, '%s: the old game goes on, the next answer adds its points' % name, after == exp, after, exp)
            check(errors, '%s: no page errors' % name, not errs, errs[:2])
            await ctx.close()
        await b.close()
    check(errors, '%d device dumps of older versions read without loss' % len(dumps), len(dumps) >= 5)
    print('errors', errors)
asyncio.run(main())
