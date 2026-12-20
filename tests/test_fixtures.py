"""Saved data from every format generation (tests/fixtures/*.json) is read exactly as recorded in its "expect" fields,
reading twice gives the same as reading once, and a start of the app with all of them stores them unchanged.

A fixture holds what was saved on a device ("quiz", "game") and what the app makes of it ("expect_quiz", "expect_game";
"*" stands for a value made up on reading, like the id of a filled-up empty question). A new data format gets a new fixture.
`python3 tests/test_fixtures.py --update` writes the expect fields from the current code: only after checking every
difference by hand, because a change there means saved data is read differently."""
import asyncio, json, pathlib, sys
from playwright.async_api import async_playwright
from _common import URL, CHROME, check, SEED_VERSION
errors = []
FIX = sorted((pathlib.Path(__file__).resolve().parent / 'fixtures').glob('*.json'))
SAME_ORIGIN = URL.rsplit('/', 1)[0] + '/manifest.webmanifest'
UPDATE = '--update' in sys.argv

def match(exp, got, path='$'):
    """Differences between expected and read data ('*' matches any value)."""
    if exp == '*': return []
    if isinstance(exp, dict) and isinstance(got, dict):
        out = [path + '.' + k + ' missing' for k in exp if k not in got] + [path + '.' + k + ' unexpected' for k in got if k not in exp]
        for k in exp:
            if k in got: out += match(exp[k], got[k], path + '.' + k)
        return out
    if isinstance(exp, list) and isinstance(got, list):
        if len(exp) != len(got): return [path + ' length %d != %d' % (len(exp), len(got))]
        return [d for i, (a, b) in enumerate(zip(exp, got)) for d in match(a, b, '%s[%d]' % (path, i))]
    return [] if exp == got else ['%s: %r != %r' % (path, exp, got)]

def wild(raw, read):
    """Expected value for --update: ids the reader had to make up become '*'."""
    def ids(x, out):
        if isinstance(x, dict):
            if isinstance(x.get('id'), str): out.add(x['id'])
            for v in x.values(): ids(v, out)
        elif isinstance(x, list):
            for v in x: ids(v, out)
        return out
    known = ids(raw, set())
    def walk(x, key=None):
        if isinstance(x, dict): return {k: walk(v, k) for k, v in x.items()}
        if isinstance(x, list): return [walk(v) for v in x]
        if key == 'id' and x not in known: return '*'
        if key == 'updated' and not (isinstance(raw, dict) and 'updated' in raw): return '*'
        return x
    return walk(read)

READ = '''(f) => { const q = __cq.sanitizeQuiz(JSON.parse(JSON.stringify(f.quiz))); const g = __cq.sanitizeGame(JSON.parse(JSON.stringify(f.game)), q);
  const q2 = __cq.sanitizeQuiz(JSON.parse(JSON.stringify(q))); const g2 = __cq.sanitizeGame(JSON.parse(JSON.stringify(g)), q2);
  return { q, g, q2, g2 }; }'''

async def main():
    fixtures = [json.loads(p.read_text(encoding='utf-8')) for p in FIX]
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 1366, 'height': 1024}, locale='de-DE')
        pg = await ctx.new_page()
        pg.on('pageerror', lambda e: errors.append(('pageerror', str(e))))
        await pg.goto(URL); await pg.wait_for_function('document.body.classList.contains("ready")')
        for path, f in zip(FIX, fixtures):
            r = await pg.evaluate(READ, f)
            if UPDATE:
                f['expect_quiz'] = wild(f['quiz'], r['q']); f['expect_game'] = wild(f['game'], r['g'])
                path.write_text(json.dumps(f, ensure_ascii=False, indent=1) + '\n', encoding='utf-8'); print('updated', path.name); continue
            dq, dg = match(f['expect_quiz'], r['q']), match(f['expect_game'], r['g'])
            check(errors, path.name + ': quiz read as recorded', not dq, dq[:5])
            check(errors, path.name + ': game read as recorded', not dg, dg[:5])
            check(errors, path.name + ': reading twice = reading once', r['q2'] == r['q'] and r['g2'] == r['g'], match(r['q'], r['q2'])[:3], match(r['g'], r['g2'])[:3])
        await ctx.close()
        if UPDATE: await b.close(); return

        # All generations on one device: start, save, and what is stored is what was read.
        ctx = await b.new_context(viewport={'width': 1366, 'height': 1024}, locale='de-DE')
        pg = await ctx.new_page()
        pg.on('pageerror', lambda e: errors.append(('pageerror-boot', str(e))))
        await pg.goto(SAME_ORIGIN)
        ids = [f['quiz']['id'] for f in fixtures]
        await pg.evaluate('''async ([fx, meta]) => { await new Promise((res, rej) => { const r = indexedDB.open('classroom-quiz', 1);
          r.onupgradeneeded = () => r.result.createObjectStore('kv');
          r.onsuccess = () => { const db = r.result, tx = db.transaction('kv', 'readwrite'), st = tx.objectStore('kv');
            st.clear(); st.put(meta, 'meta'); fx.forEach(f => { st.put(f.quiz, 'quiz:' + f.quiz.id); st.put(f.game, 'game:' + f.quiz.id); });
            tx.oncomplete = () => { db.close(); res(); }; tx.onerror = rej; }; r.onerror = rej; }); }''',
                          [fixtures, {'order': ids, 'activeId': ids[-1], 'seed': SEED_VERSION}])
        await pg.goto(URL); await pg.wait_for_function('document.body.classList.contains("ready")'); await pg.wait_for_timeout(400)
        await pg.evaluate('__cq.flush()'); await pg.wait_for_timeout(400)
        raw = await pg.evaluate('''() => new Promise((res, rej) => { const r = indexedDB.open('classroom-quiz');
          r.onsuccess = () => { const db = r.result, out = {}, tx = db.transaction('kv', 'readonly'), c = tx.objectStore('kv').openCursor();
            c.onsuccess = () => { const cur = c.result; if (cur) { out[cur.key] = cur.value; cur.continue(); } };
            tx.oncomplete = () => { db.close(); res(out); }; tx.onerror = rej; }; r.onerror = rej; })''')
        check(errors, 'start keeps the order of all generations, adds nothing', raw['meta']['order'] == ids, raw['meta']['order'])
        for path, f in zip(FIX, fixtures):
            i = f['quiz']['id']
            stored_q = raw.get('quiz:' + i, f['quiz']); stored_g = raw.get('game:' + i, f['game'])
            # a key the app did not need to write keeps the old format, so read it like the app would
            r = await pg.evaluate(READ, {'quiz': stored_q, 'game': stored_g})
            dq, dg = match(f['expect_quiz'], r['q']), match(f['expect_game'], r['g'])
            check(errors, path.name + ': after a start the saved quiz still reads as recorded', not dq, dq[:5])
            check(errors, path.name + ': after a start the saved game still reads as recorded', not dg, dg[:5])
        print('errors', errors)
        await b.close()
asyncio.run(main())
