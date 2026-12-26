"""Saved data on the teacher's devices must never get lost: old formats are still read, storage names stay the same,
scores survive reloads, and the localStorage fallback works when IndexedDB is missing."""
import asyncio, json
from playwright.async_api import async_playwright
from _common import URL, SHOTS, CHROME, check, idle, open_tile, reveal, SEED_VERSION
SH = SHOTS + 'storage_'
errors = []
SAME_ORIGIN = URL.rsplit('/', 1)[0] + '/manifest.webmanifest'   # a page of the same origin without the app

# An installation from an older version: quiz with title/subtitle and a per-quiz joker field,
# a category with fewer items than point values, a game from before the start screen (no "started", no jokers),
# one answer marked as "all answer" (newer field).
META = {'order': ['qOld', 'qNew'], 'activeId': 'qOld', 'sound': False, 'timer': 45, 'seed': SEED_VERSION}
Q_OLD = {'id': 'qOld', 'title': 'Klassenquiz', 'subtitle': 'Bruchrechnung 5b', 'points': [100, 200, '300'],
         'jokers': {'count': 3, 'factor': 3},
         'categories': [{'id': 'c1', 'name': 'Brüche', 'items': [{'id': 'i1', 'q': '1/2 + 1/4?', 'a': '3/4'}, {'id': 'i2', 'q': 'Frage 2', 'a': 'A2'}, {'id': 'i3', 'q': 'Frage 3', 'a': 'A3'}]},
                        {'id': 'c2', 'name': 'Dezimalzahlen', 'items': [{'id': 'i4', 'q': '0,5 = ?', 'a': '1/2'}]}]}
G_OLD = {'teams': [{'id': 'tA', 'name': 'Adler', 'adjust': 50}, {'id': 'tB', 'name': 'Bären'}],
         'played': {'i1': {'alloc': {'tA': 100, 'tB': 0}, 'at': 1700000000000}, 'i2': {'alloc': {'tA': 0, 'tB': 200}, 'all': True}}}
Q_NEW = {'id': 'qNew', 'topic': 'Les couleurs', 'lang': 'fr', 'points': [100], 'updated': 1700000000000,
         'categories': [{'id': 'c9', 'name': 'Couleurs', 'items': [{'id': 'i9', 'q': 'Le ciel est…', 'a': '', 'img': '', 'aimg': '', 'type': 'mc',
                                                                    'opts': [{'t': 'bleu', 'ok': True}, {'t': 'vert', 'ok': False}], 'tf': None}]}]}
# A game with catch-up power-ups (newer fields): held, switched on, swapped and seen questions, power-ups recorded on an answer.
# Unknown teams and kinds are dropped, everything else is kept. Saved before the round rule (Dec 2026): no puLast yet.
G_NEW = {'teams': [{'id': 'tX', 'name': 'Xénon'}, {'id': 'tY', 'name': 'Yack'}],
         'played': {'i9': {'alloc': {'tX': 200, 'tY': 0}, 'at': 1700000000000, 'tb': ['tX'], 'base': 100, 'sw': 'iGone', 'sc': 'tX', 'xt': True, 'turn': 'tX'}},
         'pu': {'tY': 'turbo', 'tZ': 'swap', 'tX': 'bogus'}, 'puDone': 2, 'turbo': ['tX', 'tZ'], 'extra': 'tY', 'seen': ['iGone'],
         'swap': {'from': 'iGone', 'to': 'i9', 'base': 100, 'team': 'tX'}, 'started': True, 'turn': 'tY'}
OLD_EXPORT = {'app': 'classroom-quiz', 'format': 1, 'quiz': {'title': 'Englisch', 'subtitle': 'Unit 4 Vokabeln', 'points': [100],
              'categories': [{'name': 'Food', 'items': [{'q': 'Apfel?', 'a': 'apple'}]}]}}

SEED_IDB = '''async ([meta, qOld, gOld, qNew, gNew]) => {
  await new Promise((res, rej) => { const r = indexedDB.open('classroom-quiz', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => { const db = r.result, tx = db.transaction('kv', 'readwrite'), st = tx.objectStore('kv');
      st.clear(); st.put(meta, 'meta'); st.put(qOld, 'quiz:qOld'); st.put(gOld, 'game:qOld'); st.put(qNew, 'quiz:qNew'); st.put(gNew, 'game:qNew');
      tx.oncomplete = () => { db.close(); res(); }; tx.onerror = rej; };
    r.onerror = rej; });
}'''
READ_IDB = '''async () => new Promise((res, rej) => { const r = indexedDB.open('classroom-quiz');
  r.onsuccess = () => { const db = r.result, out = {}, tx = db.transaction('kv', 'readonly'), c = tx.objectStore('kv').openCursor();
    c.onsuccess = () => { const cur = c.result; if (cur) { out[cur.key] = cur.value; cur.continue(); } };
    tx.oncomplete = () => { db.close(); res({ version: db.version, stores: [...db.objectStoreNames], data: out }); }; tx.onerror = rej; };
  r.onerror = rej; })'''

async def ready(pg):
    await pg.wait_for_function('document.body.classList.contains("ready")'); await pg.wait_for_timeout(500)

async def play_first_open(pg, row, col):
    """Opens the tile in (row, col), shows the answer and gives the points to the active team."""
    cols = await pg.evaluate('__cq.quiz.categories.length')
    await open_tile(pg, pg.locator('.tile').nth(row * cols + col))
    await reveal(pg); await pg.wait_for_timeout(700)
    await pg.locator('.award-btn').first.click(); await idle(pg)
    await pg.evaluate('__cq.flush()'); await pg.wait_for_timeout(300)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        # ---------------------------------------------------------------- IndexedDB
        ctx = await b.new_context(viewport={'width': 1366, 'height': 1024}, locale='de-DE')
        pg = await ctx.new_page()
        pg.on('pageerror', lambda e: errors.append(('pageerror', str(e))))
        pg.on('console', lambda m: errors.append((m.type, m.text)) if m.type == 'error' and '404' not in m.text else None)
        await pg.goto(SAME_ORIGIN)
        await pg.evaluate(SEED_IDB, [META, Q_OLD, G_OLD, Q_NEW, G_NEW])
        await pg.goto(URL); await ready(pg)
        await pg.screenshot(path=SH + '01_old_install.png')
        check(errors, 'storage mode is IndexedDB', await pg.evaluate('__cq.mode') == 'idb')
        check(errors, 'quiz order kept, no samples added (seed is current)', await pg.evaluate('__cq.store.order') == ['qOld', 'qNew'])
        check(errors, 'settings kept (an old countdown time means on), "all answer" off and power-ups on for old installs', await pg.evaluate('[__cq.settings.sound, __cq.settings.timer, __cq.settings.jokers, __cq.settings.allAnswer, __cq.settings.powerUps]') == [False, 30, True, False, True])
        q = await pg.evaluate('__cq.quizzes.qOld')
        check(errors, 'old title/subtitle becomes the topic', q['topic'] == 'Bruchrechnung 5b', q['topic'])
        check(errors, 'old quiz: points and texts kept', q['points'] == [100, 200, 300] and q['categories'][0]['items'][0]['q'] == '1/2 + 1/4?' and q['categories'][1]['items'][0]['a'] == '1/2')
        check(errors, 'short category filled up with empty questions', [len(c['items']) for c in q['categories']] == [3, 3])
        check(errors, 'old ids kept', [c['id'] for c in q['categories']] == ['c1', 'c2'] and q['categories'][0]['items'][2]['id'] == 'i3')
        g = await pg.evaluate('__cq.games.qOld')
        check(errors, 'old game: scores = adjust + awarded points', await pg.evaluate('__cq.game.teams.map(t=>__cq.teamScore(t))') == [150, 200])
        check(errors, 'old game counts as started, turn falls back to team 1', g['started'] is True and g['turn'] == 'tA')
        check(errors, 'reload of an old game adds no jokers', g['jokers'] == [], g['jokers'])
        check(errors, '"all answer" mark kept only where it was', g['played']['i2'].get('all') is True and 'all' not in g['played']['i1'])
        check(errors, 'old game: no power-ups', [g['pu'], g['puDone'], g['puLast'], g['turbo'], g['extra'], g['seen'], g['swap']] == [{}, 0, 0, [], None, [], None])
        gn = await pg.evaluate('__cq.games.qNew')
        check(errors, 'power-up game: held, switched on and seen kept, unknown teams and kinds dropped',
              [gn['pu'], gn['puDone'], gn['puLast'], gn['turbo'], gn['extra'], gn['seen'], gn['swap']] == [{'tY': 'turbo'}, 2, 0, ['tX'], 'tY', ['iGone'], {'from': 'iGone', 'to': 'i9', 'base': 100, 'team': 'tX'}], gn)
        e9 = gn['played']['i9']
        check(errors, 'power-up game: answer keeps turbo, swap value, second chance and extra turn', [e9.get('tb'), e9.get('base'), e9.get('sw'), e9.get('sc'), e9.get('xt'), e9['alloc']] == [['tX'], 100, 'iGone', 'tX', True, {'tX': 200, 'tY': 0}], e9)
        check(errors, 'new-format quiz kept', await pg.evaluate('[__cq.quizzes.qNew.lang, __cq.quizzes.qNew.categories[0].items[0].type, __cq.quizzes.qNew.categories[0].items[0].opts.length]') == ['fr', 'mc', 2])
        await pg.evaluate('__cq.flush()'); await pg.wait_for_timeout(400)
        raw = await pg.evaluate(READ_IDB)
        check(errors, 'database name, version and store unchanged', raw['version'] == 1 and raw['stores'] == ['kv'])
        check(errors, 'storage keys unchanged', sorted(raw['data'].keys()) == ['__probe', 'game:qNew', 'game:qOld', 'meta', 'quiz:qNew', 'quiz:qOld'], sorted(raw['data'].keys()))
        check(errors, 'meta fields', sorted(raw['data']['meta'].keys()) == ['activeId', 'allAnswer', 'finale', 'jokers', 'order', 'powerUps', 'seed', 'sound', 'timer'], sorted(raw['data']['meta'].keys()))

        # one more answer on the old game, then reload: everything still there (also the round of the last power-up)
        await pg.evaluate('() => { __cq.game.puDone = 3; __cq.game.puLast = 2; }')
        await play_first_open(pg, 2, 0)
        check(errors, 'points on the old game', await pg.evaluate('__cq.game.teams.map(t=>__cq.teamScore(t))') == [450, 200])
        await pg.reload(); await ready(pg)
        check(errors, 'scores survive a reload', await pg.evaluate('__cq.game.teams.map(t=>__cq.teamScore(t))') == [450, 200])
        raw = await pg.evaluate(READ_IDB)
        check(errors, 'answer stored under game:qOld', raw['data']['game:qOld']['played'].get('i3', {}).get('alloc') == {'tA': 300, 'tB': 0}, raw['data']['game:qOld']['played'].get('i3'))
        check(errors, '"all answer" mark stored', raw['data']['game:qOld']['played']['i2'].get('all') is True)
        check(errors, 'power-up rounds stored', [raw['data']['game:qOld'].get('puDone'), raw['data']['game:qOld'].get('puLast')] == [3, 2], raw['data']['game:qOld'].get('puLast'))

        # a change is saved by itself 0.3 s later, without closing the page (every other check here calls flush() itself)
        for d in (7, -7):
            t0 = await pg.evaluate('(d) => { __cq.game.teams[0].adjust += d; __cq.markGame(); return __cq.game.teams[0].adjust; }', d)
            saved = None
            for _ in range(20):
                await asyncio.sleep(0.1); saved = (await pg.evaluate(READ_IDB))['data']['game:qOld']['teams'][0]['adjust']
                if saved == t0: break
            check(errors, 'a change is saved by itself', saved == t0, saved, t0)

        # an export file from an older version is imported as a new quiz
        await pg.evaluate('''(txt)=>{const f=new File([txt],"Klassenquiz - Englisch.json",{type:"application/json"});const dt=new DataTransfer();dt.items.add(f);
          const inp=document.getElementById("importInput");inp.files=dt.files;inp.dispatchEvent(new Event("change"));}''', json.dumps(OLD_EXPORT))
        await pg.wait_for_timeout(800)
        order = await pg.evaluate('__cq.store.order')
        imp = await pg.evaluate('(id)=>__cq.quizzes[id]', order[-1]) if len(order) == 3 else None
        check(errors, 'old export imported as a new quiz', imp is not None and imp['topic'] == 'Unit 4 Vokabeln' and imp['categories'][0]['items'][0]['a'] == 'apple')
        check(errors, 'import keeps existing quizzes', order[:2] == ['qOld', 'qNew'])
        await ctx.close()

        # ------------------------------------------------- device from before a default quiz was renamed
        ctx = await b.new_context(viewport={'width': 1366, 'height': 1024}, locale='de-DE')
        pg = await ctx.new_page()
        pg.on('pageerror', lambda e: errors.append(('pageerror-seed', str(e))))
        await pg.goto(SAME_ORIGIN)
        q_k = {'id': 'qK', 'topic': 'Wortarten, Satzglieder & Kommas (Deutsch 6)', 'points': [100], 'categories': [{'id': 'cK', 'name': 'Kommasetzung', 'items': [{'id': 'iK', 'q': 'Setze die fehlenden Kommas', 'a': 'A'}]}]}
        await pg.evaluate('''async ([meta, q]) => { await new Promise((res, rej) => { const r = indexedDB.open('classroom-quiz', 1);
          r.onupgradeneeded = () => r.result.createObjectStore('kv');
          r.onsuccess = () => { const db = r.result, tx = db.transaction('kv', 'readwrite'), st = tx.objectStore('kv');
            st.clear(); st.put(meta, 'meta'); st.put(q, 'quiz:qK'); tx.oncomplete = () => { db.close(); res(); }; tx.onerror = rej; }; r.onerror = rej; }); }''',
                          [{'order': ['qK'], 'activeId': 'qK', 'seed': 1}, q_k])
        await pg.goto(URL); await ready(pg)
        topics = await pg.evaluate('__cq.store.order.map(id => __cq.quizzes[id].topic)')
        check(errors, 'renamed default quiz is not added a second time', topics[0] == q_k['topic'] and not any('Kommata' in t for t in topics), topics)
        check(errors, 'the other default quizzes are added once', len(topics) == len(set(topics)) and len(topics) > 1, topics)
        await ctx.close()

        # ---------------------------------------------------------------- localStorage fallback
        ctx = await b.new_context(viewport={'width': 1366, 'height': 1024}, locale='de-DE')
        await ctx.add_init_script("Object.defineProperty(window, 'indexedDB', { value: undefined, configurable: true });")
        pg = await ctx.new_page()
        pg.on('pageerror', lambda e: errors.append(('pageerror-ls', str(e))))
        await pg.goto(SAME_ORIGIN)
        await pg.evaluate('''([meta, qOld, gOld]) => { localStorage.setItem('classroom-quiz:meta', JSON.stringify(meta));
          localStorage.setItem('classroom-quiz:quiz:qOld', JSON.stringify(qOld)); localStorage.setItem('classroom-quiz:game:qOld', JSON.stringify(gOld)); }''',
                          [dict(META, order=['qOld']), Q_OLD, G_OLD])
        await pg.goto(URL); await ready(pg)
        check(errors, 'fallback: storage mode is localStorage', await pg.evaluate('__cq.mode') == 'ls')
        check(errors, 'fallback: old data read', await pg.evaluate('[__cq.quiz.topic, __cq.game.teams.map(t=>__cq.teamScore(t))]') == ['Bruchrechnung 5b', [150, 200]])
        await play_first_open(pg, 2, 0)
        await pg.reload(); await ready(pg)
        check(errors, 'fallback: scores survive a reload', await pg.evaluate('__cq.game.teams.map(t=>__cq.teamScore(t))') == [450, 200])
        keys = await pg.evaluate("Object.keys(localStorage).filter(k=>k.startsWith('classroom-quiz:')).sort()")
        check(errors, 'fallback: storage keys unchanged', keys == ['classroom-quiz:game:qOld', 'classroom-quiz:meta', 'classroom-quiz:quiz:qOld'], keys)

        # ------------------------------------------------- D1: a failed write is tried again
        ctx = await b.new_context(viewport={'width': 1366, 'height': 1024}, locale='de-DE')
        pg = await ctx.new_page()
        pg.on('pageerror', lambda e: errors.append(('pageerror-retry', str(e))))
        await pg.goto(SAME_ORIGIN)
        await pg.evaluate(SEED_IDB, [META, Q_OLD, G_OLD, Q_NEW, G_NEW])
        await pg.goto(URL); await ready(pg)
        # every write of the game fails for a while (e.g. storage full, lost connection)
        await pg.evaluate("""() => { const put = IDBObjectStore.prototype.put; window.__failing = true;
          IDBObjectStore.prototype.put = function (v, k) { if (window.__failing && String(k).startsWith('game:')) throw new DOMException('full', 'QuotaExceededError'); return put.call(this, v, k); }; }""")
        await play_first_open(pg, 2, 0)
        check(errors, 'failed write: the teacher is told', 'Speichern fehlgeschlagen' in await pg.inner_text('#toast'))
        raw = await pg.evaluate(READ_IDB)
        check(errors, 'failed write: not in the database yet', 'i3' not in raw['data']['game:qOld']['played'])
        await pg.evaluate('() => { window.__failing = false; }')
        # the next try comes after 2, 4, 8 … s: look until it is there (a fixed 4.5 s was too short on a busy machine)
        for _ in range(120):
            raw = await pg.evaluate(READ_IDB)
            if 'i3' in raw['data']['game:qOld']['played']: break
            await pg.wait_for_timeout(500)
        check(errors, 'failed write is tried again by itself and arrives', raw['data']['game:qOld']['played'].get('i3', {}).get('alloc') == {'tA': 300, 'tB': 0}, raw['data']['game:qOld']['played'].keys())
        await ctx.close()

        # ------------------------------------------------- D1: IndexedDB hangs at the start
        # ?hang=N: the first N requests to open the database never answer (Safari sometimes does this on the first open).
        HANG = """(() => { const m = /[?&]hang=(\\d+)/.exec(location.search); if (!m || !window.indexedDB) return; let n = +m[1];
          const open = IDBFactory.prototype.open; IDBFactory.prototype.open = function (...a) { if (n > 0) { n--; return {}; } return open.apply(this, a); }; })()"""
        ctx = await b.new_context(viewport={'width': 1366, 'height': 1024}, locale='de-DE')
        await ctx.add_init_script(HANG)
        pg = await ctx.new_page()
        pg.on('pageerror', lambda e: errors.append(('pageerror-hang', str(e))))
        await pg.goto(SAME_ORIGIN)
        await pg.evaluate(SEED_IDB, [META, Q_OLD, G_OLD, Q_NEW, G_NEW])
        await pg.goto(URL + '?hang=1'); await pg.wait_for_function('document.body.classList.contains("ready")', timeout=20000); await pg.wait_for_timeout(300)
        check(errors, 'one hanging open: tried again, real quizzes there', await pg.evaluate('[__cq.mode, __cq.store.order]') == ['idb', ['qOld', 'qNew']])

        # IndexedDB never answers: localStorage, but said loudly; the real data stays untouched
        await pg.goto(URL + '?hang=99'); await pg.wait_for_function('document.body.classList.contains("ready")', timeout=30000); await pg.wait_for_timeout(300)
        check(errors, 'no answer at all: falls back to localStorage', await pg.evaluate('__cq.mode') == 'ls')
        check(errors, 'fallback: a visible warning at the start', 'antwortet gerade nicht' in await pg.inner_text('#toast'), await pg.inner_text('#toast'))
        await pg.click('#menuBtn'); await pg.wait_for_timeout(400)
        check(errors, 'fallback: the menu says so as well', await pg.locator('#drawerBody .warn', has_text='nicht geantwortet').count() == 1)
        await pg.screenshot(path=SH + '02_fallback_menu.png')
        # a change in this session: rename the open sample quiz
        await pg.locator('.mitem', has_text='Quiz bearbeiten').click(); await pg.wait_for_timeout(400)
        await pg.locator('#drawerBody input.inp').first.fill('Notfall-Quiz'); await pg.wait_for_timeout(200)
        await pg.click('#drawerClose'); await pg.wait_for_timeout(300); await pg.evaluate('__cq.flush()'); await pg.wait_for_timeout(300)
        samples = await pg.evaluate('__cq.store.order.length')
        marker = await pg.evaluate("JSON.parse(localStorage.getItem('classroom-quiz:__fallback'))")
        check(errors, 'fallback: written keys are remembered', marker is not None and any(k.startswith('quiz:') for k in marker['keys']) and len(marker['seeded']) == samples, marker and list(marker['keys']))
        await pg.goto(SAME_ORIGIN); raw = await pg.evaluate(READ_IDB)   # (on the app page with ?hang the test's own open would hang too)
        check(errors, 'fallback: the real database is untouched', raw['data']['meta']['order'] == ['qOld', 'qNew'] and len([k for k in raw['data'] if k != '__probe']) == 5, sorted(raw['data'].keys()))

        # next start reaches IndexedDB: the changed quiz is handed over, unchanged samples are not, localStorage is cleaned up
        await pg.goto(URL); await ready(pg)
        order = await pg.evaluate('__cq.store.order')
        topics = await pg.evaluate('__cq.store.order.map(id => __cq.quizzes[id].topic)')
        check(errors, 'hand-over: real quizzes plus the changed one, no unchanged samples', order[:2] == ['qOld', 'qNew'] and topics[2:] == ['Notfall-Quiz'], topics)
        check(errors, 'hand-over: the teacher is told', 'übernommen' in await pg.inner_text('#toast'))
        check(errors, 'hand-over: real scores untouched', await pg.evaluate("__cq.games.qOld.teams.map(t => __cq.teamScore(t))") == [150, 200])
        left = await pg.evaluate("Object.keys(localStorage).filter(k => k.startsWith('classroom-quiz:') && !k.endsWith(':meta'))")
        check(errors, 'hand-over: copies and marker gone from localStorage', left == [], left)
        await pg.reload(); await ready(pg)
        check(errors, 'hand-over happens once', await pg.evaluate('__cq.store.order.length') == 3)
        await ctx.close()
        print('errors', errors)
        await b.close()
asyncio.run(main())
