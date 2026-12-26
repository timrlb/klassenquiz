"""Up to 10 questions per category (Tim, 20.12.2026; before at most 8): an 8 x 10 quiz imports whole, the editor adds point
values up to 10 and no more, and the board stays readable on the iPad and on a low window (Windows laptop or projector in a
browser): every field keeps its number inside, played fields keep a visible frame, nothing is cut off at the bottom."""
import asyncio, json, os, tempfile
from playwright.async_api import async_playwright
from _common import URL, SHOTS, CHROME, FRAME_JS, check, start_game, idle
SH = SHOTS + 'tall_board_'
errors = []

def quiz(cols, rows):
    cats = [{'name': 'Kategorie %d' % (c + 1), 'items': [{'type': 'open', 'q': 'Frage %d.%d' % (c + 1, r + 1), 'a': 'Antwort'} for r in range(rows)]} for c in range(cols)]
    return {'app': 'classroom-quiz', 'format': 2, 'quiz': {'topic': 'Großes Brett', 'lang': 'de', 'points': [100 * (r + 1) for r in range(12)], 'categories': cats}}

BOARD_JS = '''(() => { const t = [...document.querySelectorAll('#board .tile')], b = document.getElementById('board').getBoundingClientRect();
  const won = document.querySelector('#board .tile.won');
  return { n: t.length, minH: Math.min(...t.map(x => x.getBoundingClientRect().height)), bottom: b.bottom, vh: innerHeight,
    out: t.filter(x => { const n = x.querySelector('.tile-num').getBoundingClientRect(), r = x.getBoundingClientRect(); return n.width > r.width || n.height > r.height || r.bottom > innerHeight; }).length,
    frame: won ? parseFloat(getComputedStyle(won).borderTopWidth) : 0 }; })()'''

# Numbers in the middle and a visible gap between all teams (Tim, 26.12.2026: with 10 rows the numbers sat up to 1 px higher or
# lower from field to field, and gaps on the short sides vanished in the round corners). Every field gets one of the cases below.
SHARES = [None, [], [-100], [100], [50, 50], [10, 90], [34, 33, 33], [80, 10, 10], [10, 80, 10], [10, 10, 80], [60, 30, 10], [25] * 4, [70, 10, 10, 10], [20] * 5, [60, 10, 10, 10, 10], [1] * 6, [50, 10, 10, 10, 10, 10]]
CASES_JS = '''(shares) => { const g = __cq.game, q = __cq.quiz; while (g.teams.length < 6) g.teams.push(Object.assign({}, g.teams[0], { id: 'six' + g.teams.length, name: 'Team ' + (g.teams.length + 1) }));
  g.played = {}; let k = 0; q.categories.forEach(c => c.items.forEach(it => { const s = shares[k++ % shares.length]; if (!s) return;
    g.played[it.id] = { alloc: Object.fromEntries(s.map((p, i) => [g.teams[i].id, p])), at: 1000 + k, turn: g.teams[0].id }; }));
  __cq.render(); }'''
FIELDS_JS = '''() => { const frame = ''' + FRAME_JS + '''; return [...document.querySelectorAll('#board .tile')].map(t => { const r = t.getBoundingClientRect(), n = t.querySelector('.tile-num').getBoundingClientRect(), e = __cq.game.played[t.dataset.id];
  return { top: r.top, h: r.height, off: (n.top + n.bottom - r.top - r.bottom) / 2, teams: e ? Object.values(e.alloc).filter(p => p > 0).length : 0, f: frame(t) }; }); }'''

def gaps(f):
    """Gaps of a frame that can be seen: on a straight piece of an edge, not under the strip of the next edge in a corner."""
    n = 0
    for side, runs in f['edges'].items():
        size, strip = (f['w'] if side in ('top', 'bottom') else f['h']), f['rad'] + 1
        n += sum(1 for a, b in zip(runs, runs[1:]) if b[1] - a[2] >= 7.5 and a[2] >= strip - .5 and b[1] <= size - strip + .5)
    return n

async def main():
    path = os.path.join(tempfile.mkdtemp(), 'gross.json'); json.dump(quiz(8, 10), open(path, 'w'))
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        for label, w, h, min_h in (('iPad', 1366, 1024, 44), ('low window', 1536, 730, 26)):
            ctx = await b.new_context(viewport={'width': w, 'height': h}, locale='de-DE')
            pg = await ctx.new_page()
            pg.on('pageerror', lambda e: errors.append(('pageerror', str(e))))
            await pg.goto(URL); await pg.wait_for_function('document.body.classList.contains("ready")'); await pg.wait_for_timeout(500)
            await pg.set_input_files('#importInput', path); await pg.wait_for_timeout(600)
            check(errors, label + ': import keeps 10 of 12 point values and all 8 categories', await pg.evaluate('[__cq.quiz.points.length, __cq.quiz.categories.length, __cq.quiz.points[9]]') == [10, 8, 1000])
            if await pg.locator('#drawerClose:visible').count(): await pg.click('#drawerClose')
            await pg.wait_for_timeout(400)
            await start_game(pg)
            await pg.evaluate('''(() => { const g = __cq.game, q = __cq.quiz, T = g.teams.map(t => t.id);
              q.categories.forEach((c, ci) => c.items.forEach((it, r) => { if ((ci + r) % 3 === 0) { const a = {}; a[T[0]] = q.points[r]; if (ci % 2) a[T[1]] = q.points[r]; g.played[it.id] = { alloc: a, at: 1000 + ci * 10 + r, turn: T[0] }; } }));
              __cq.render(); })()''')
            await idle(pg); await pg.screenshot(path=SH + label.replace(' ', '_') + '.png')
            m = await pg.evaluate(BOARD_JS)
            check(errors, label + ': 80 fields, all numbers inside their field, nothing below the screen', m['n'] == 80 and m['out'] == 0 and m['bottom'] <= m['vh'], m)
            check(errors, label + ': fields at least %d px high' % min_h, m['minH'] >= min_h, m['minH'])
            check(errors, label + ': played fields keep a frame of 3-7 px', 3 <= m['frame'] <= 7, m['frame'])
            for hh in (h, h - 84) if label == 'iPad' else (h,):   # iPad: as an app on the home screen, and lower like in a Safari tab
                await pg.set_viewport_size({'width': w, 'height': hh}); await pg.evaluate(CASES_JS, SHARES); await idle(pg); await pg.wait_for_timeout(400)
                await pg.screenshot(path=SH + 'cases_%d.png' % hh); f = await pg.evaluate(FIELDS_JS)
                check(errors, '%s %d: all fields equally high, on whole pixels' % (label, hh), len({round(x['h'], 2) for x in f}) == 1 and all(abs(x[k] - round(x[k])) < .02 for x in f for k in ('top', 'h')), f[0]['h'])
                check(errors, '%s %d: numbers in the middle, open, wrong and scored alike' % (label, hh), all(abs(x['off']) < .1 for x in f), max(abs(x['off']) for x in f))
                bad = [(x['teams'], gaps(x['f']), x['f']['edges']) for x in f if x['teams'] > 1 and gaps(x['f']) != x['teams']]
                check(errors, '%s %d: a visible gap between all teams of a frame' % (label, hh), not bad and any(x['teams'] == 6 for x in f), bad[:2])
            await ctx.close()
        # Editor: "+" for point values up to 10, then gone; addRow stops at 10.
        ctx = await b.new_context(viewport={'width': 1366, 'height': 1024}, locale='de-DE'); pg = await ctx.new_page()
        pg.on('pageerror', lambda e: errors.append(('pageerror', str(e))))
        await pg.goto(URL); await pg.wait_for_function('document.body.classList.contains("ready")'); await pg.wait_for_timeout(500)
        await pg.click('#menuBtn'); await pg.wait_for_timeout(400)
        await pg.locator('.mitem', has_text='Quiz bearbeiten').click(); await pg.wait_for_timeout(500)
        n0 = await pg.evaluate('__cq.quiz.points.length')
        for _ in range(12):
            if not await pg.locator('.chip-add').count(): break
            await pg.locator('.chip-add').click(); await pg.wait_for_timeout(150)
        await pg.locator('.chips').scroll_into_view_if_needed(); await pg.wait_for_timeout(300); await pg.screenshot(path=SH + 'editor.png')
        st = await pg.evaluate('[__cq.quiz.points.length, __cq.quiz.categories.every(c => c.items.length === 10), document.querySelectorAll(".chips .chip-inp").length]')
        check(errors, 'editor: from %d point values up to 10, then no "+"' % n0, st == [10, True, 10] and await pg.locator('.chip-add').count() == 0, st)
        # A new quiz still starts with 5 point values (Tim, 20.12.2026: "der Standard sind ja weiterhin 5").
        n_before = await pg.evaluate('Object.keys(__cq.quizzes).length')
        await pg.click('#drawerClose'); await pg.wait_for_timeout(500)
        await pg.click('#menuBtn'); await pg.wait_for_timeout(500)
        await pg.locator('#drawerBody .mitem', has_text='Neues Quiz').first.click(); await pg.wait_for_timeout(500)
        await pg.locator('#drawerBody .create-way', has_text='Selbst erstellen').click(); await pg.wait_for_timeout(600)
        st = await pg.evaluate('[__cq.quiz.points, __cq.quiz.categories.map(c => c.items.length), Object.keys(__cq.quizzes).length]')
        check(errors, 'new quiz ("Selbst erstellen"): 5 point values 100-500', st[2] == n_before + 1 and st[0] == [100, 200, 300, 400, 500] and all(n == 5 for n in st[1]), st, n_before)
        # Sample quiz with 8 x 10 (Tim, 20.12.2026): complete on a new device, nothing cut off or empty.
        xxl = await pg.evaluate('''(() => { const q = Object.values(__cq.quizzes).find(q => q.topic === 'XXL-Weihnachtsquiz'); if (!q) return null;
          return [q.points, q.categories.length, q.categories.every(c => c.items.length === 10 && c.items.every(i => i.q.trim() && (i.type === 'tf' ? i.tf !== null : i.type === 'mc' ? i.opts.some(o => o.ok) : i.a.trim())))]; })()''')
        check(errors, 'sample quiz XXL-Weihnachtsquiz: 8 categories x 10 questions (50-500), all with question and solution', xxl == [[50 * (r + 1) for r in range(10)], 8, True], xxl)
        print('errors', errors); await b.close()
asyncio.run(main())
