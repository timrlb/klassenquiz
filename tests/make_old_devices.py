"""Makes the device dumps in tests/fixtures/devices/ (before the live launch, 17.12.2026). Not a test, no checks.

Every dump is what a real older app version left in the browser after a short lesson: it is the built index.html of a commit of
timrlb/klassenquiz (the live repository), started on a fresh device (it seeds its sample quizzes), with a quiz file opened,
teams added, a game played through the screen (start, questions, answers, points), a correction typed in and, where the
version has them, power-ups held and switched on. Then every key of IndexedDB `classroom-quiz` and localStorage is written out
as it is stored. tests/test_old_devices.py loads them into this version and checks that nothing is lost.

   python3 tests/make_old_devices.py ../klassenquiz b9fca31 4a7ca4a ... 0c3e552
The first argument is a clone of the live repository with full history (git fetch --unshallow)."""
import asyncio, json, os, pathlib, random, subprocess, sys, tempfile, threading, http.server, functools
from playwright.async_api import async_playwright
from _common import CHROME

ROOT = pathlib.Path(__file__).resolve().parent
OUT = ROOT / 'fixtures' / 'devices'
DUMP = '''() => new Promise((res, rej) => { const r = indexedDB.open('classroom-quiz');
  r.onsuccess = () => { const db = r.result, out = {}; if (!db.objectStoreNames.contains('kv')) { db.close(); res(out); return; }
    const tx = db.transaction('kv', 'readonly'), c = tx.objectStore('kv').openCursor();
    c.onsuccess = () => { const cur = c.result; if (cur) { out[cur.key] = cur.value; cur.continue(); } };
    tx.oncomplete = () => { db.close(); res(out); }; tx.onerror = rej; }; r.onerror = rej; })'''
IMPORT = {'app': 'classroom-quiz', 'format': 2, 'quiz': {'topic': 'Importiert: Gemischte Fragen (Klasse 7)', 'lang': 'en', 'points': [100, 200, 300],
  'categories': [{'name': 'Mixed', 'items': [
    {'q': 'Open question with an image', 'a': 'Answer', 'type': 'open', 'img': 'data:image/gif;base64,R0lGODlhAQABAAAAACw=', 'aimg': ''},
    {'q': 'Choose', 'a': 'B is right', 'type': 'mc', 'opts': [{'t': 'A', 'ok': False}, {'t': 'B', 'ok': True}, {'t': 'C', 'ok': False}]},
    {'q': 'True?', 'a': 'Yes', 'type': 'tf', 'tf': True}]},
   {'name': 'Formeln', 'items': [
    {'q': 'Was ist \\(\\frac{1}{2}+\\frac{1}{4}\\)?', 'a': '\\(\\frac{3}{4}\\)', 'type': 'open'},
    {'q': '\\ce{H2O} besteht aus?', 'a': 'Wasserstoff und Sauerstoff', 'type': 'open'},
    {'q': 'Leer', 'a': '', 'type': 'open'}]},
   {'name': 'Sonderzeichen & Länge', 'items': [
    {'q': 'Umlaute äöüß, Emoji 🦊, <b>kein HTML</b> & "Anführung"', 'a': 'ok', 'type': 'open'},
    {'q': 'Lang: ' + 'Wort ' * 300, 'a': 'Lange Lösung ' * 50, 'type': 'open'},
    {'q': 'Wahr oder falsch?', 'a': 'Falsch, weil …', 'type': 'tf', 'tf': False}]}]}}

async def closeall(pg):
    for _ in range(3):
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(200)
        for sel in ('#drawerClose:visible', '#modalBox .btn.primary:visible'):
            if await pg.locator(sel).count():
                try: await pg.locator(sel).first.click(timeout=2000); await pg.wait_for_timeout(400)
                except Exception: pass

async def tap(loc):
    try: await loc.click(timeout=5000); return True
    except Exception as ex: print('  tap:', str(ex).split('\n')[0][:100]); return False

async def lesson(pg, version, rnd):
    wait = pg.wait_for_timeout
    await pg.goto('http://localhost:8770/%s/index.html' % version); await wait(2500)
    # a quiz file opened from disk
    f = pathlib.Path(tempfile.gettempdir()) / 'Klassenquiz - Import.json'; f.write_text(json.dumps(IMPORT), encoding='utf-8')
    try: await pg.set_input_files('#importInput', str(f)); await wait(1500); await closeall(pg)
    except Exception as ex: print('  import:', str(ex)[:80])
    # back to the first sample quiz, a third team (if the app has __cq with the game), then start
    has = await pg.evaluate('!!(window.__cq && __cq.game)')
    if has:
        await pg.evaluate('''() => { const g = __cq.game; if (g.teams.length < 3) g.teams.push({ id: 'tAdded', name: 'Die Füchse', adjust: 0 }); if (__cq.render) __cq.render(); }''')
    if await pg.locator('.startbtn').count(): await tap(pg.locator('.startbtn')); await wait(5000)
    for k in range(5):
        if k == 3 and has:
            # a correction typed in, power-ups held and switched on (versions that know them keep them, older ones drop them);
            # the next answers save the game in the app's own way
            await pg.evaluate('''() => { const g = __cq.game, ids = g.teams.map(t => t.id); g.teams[0].adjust = (g.teams[0].adjust || 0) - 50;
              if ('pu' in g) { g.pu = { [ids[1]]: 'swap' }; g.turbo = [ids[2] || ids[0]]; } }''')
        tiles = pg.locator('#board .tile:not(.used)')
        n = await tiles.count()
        if not n: break
        await tap(tiles.nth(rnd.randrange(n))); await wait(3200)      # a joker plays its moment first
        if await pg.locator('#revealBtn:visible').count(): await tap(pg.locator('#revealBtn'))
        else: await pg.keyboard.press(' ')
        await wait(1100)
        btns = pg.locator('#awardBar button:visible')
        m = await btns.count()
        if m: await tap(btns.nth(rnd.choice([0, 0, 1, min(2, m - 1)])))
        await wait(2600)
        await closeall(pg)
    await pg.keyboard.press('Escape'); await wait(1500)

async def main():
    live, versions = sys.argv[1], sys.argv[2:]
    tmp = pathlib.Path(tempfile.mkdtemp())
    for v in versions:
        (tmp / v).mkdir()
        (tmp / v / 'index.html').write_bytes(subprocess.check_output(['git', 'show', v + ':index.html'], cwd=live))
    srv = http.server.ThreadingHTTPServer(('localhost', 8770), functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(tmp)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    OUT.mkdir(parents=True, exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        for v in versions:
            date = subprocess.check_output(['git', 'log', '-1', '--format=%ad', '--date=short', v], cwd=live, text=True).strip()
            ctx = await b.new_context(viewport={'width': 1366, 'height': 1024}, locale='de-DE')
            pg = await ctx.new_page(); errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)))
            await lesson(pg, v, random.Random(v))
            kv = await pg.evaluate(DUMP); ls = await pg.evaluate('() => Object.fromEntries(Object.keys(localStorage).map(k => [k, localStorage.getItem(k)]))')
            await ctx.close()
            played = sum(len((x or {}).get('played', {})) for k, x in kv.items() if k.startswith('game:'))
            print(v, date, len(kv), 'keys,', played, 'answers', ('page errors: ' + str(errs[:2])) if errs else '')
            (OUT / ('%s-%s.json' % (date, v))).write_text(json.dumps({'version': v, 'date': date, 'idb': kv, 'localStorage': ls}, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
        await b.close()
    srv.shutdown()
asyncio.run(main())
