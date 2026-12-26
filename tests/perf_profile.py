"""Plays one whole game in real time and records what it costs: processor per thread, memory, drawing (Dec 2026).

   python3 tests/perf_profile.py                 one run -> shots/perf/run.json (numbers per phase, flame graph, peaks)
   KQ_PERF_TRACE=0 python3 tests/perf_profile.py same game without recording: memory only -> run.json.mem (the recording fills
                                                 the page's memory by itself, so its own memory numbers are far too high)
   python3 tests/perf_profile.py out.json        other output file
   KQ_PERF_QUESTIONS=2 ...                       only the first questions (about a minute): to see that the script works
   KQ_PERF_DPR=1 KQ_PERF_SEED=7 ...              other pixel density (default 2 = iPad Pro 12.9"), other game

The game is always the same for one seed (Math.random and the moves are seeded): 25 questions of the XXL-Weihnachtsquiz, 4 teams, one team on
turn, jokers, Endspurt, power-ups and countdown on, 1366x1024. Only times differ from run to run, so compare the median of
three runs before and after a change, on the same machine with nothing else running. Not a test: run.py does not start it.
Then: perf_effects.py (which effect causes the drawing) and perf_report.py (the page with the flame graph).

What it cannot say: absolute times on the iPad. Here the "graphics card" is a program (SwiftShader) on the processor, so
drawing is far slower than on a real one; the order of the phases and the causes are what counts."""
import asyncio, base64, bisect, collections, functools, http.server, json, os, pathlib, random, sys, threading, time
from playwright.async_api import async_playwright
from _common import ROOT, SHOTS, CHROME, SEED_VERSION

DPR = float(os.environ.get('KQ_PERF_DPR', '2'))
SEED = int(os.environ.get('KQ_PERF_SEED', '2612'))
TRACE = os.environ.get('KQ_PERF_TRACE') != '0'     # 0: memory only; the recording itself fills the page's memory
LIMIT = int(os.environ.get('KQ_PERF_QUESTIONS', '0'))
OUT = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else SHOTS + 'perf/run.json')
QUIZ = json.loads((ROOT / 'src/quizzes/xxl-weihnachten.json').read_text(encoding='utf-8'))

async def idle(pg, timeout=60000):
    """Like idle() in _common.py, but asks only 7 times a second: asking on every picture would itself cost what is measured here."""
    calm = 0; end = time.time() + timeout / 1000
    while calm < 2:
        if time.time() > end: raise TimeoutError('the app did not calm down')
        await asyncio.sleep(0.15); calm = calm + 1 if await pg.evaluate('__cq.idle()') else 0
async def until(pg, js, timeout=60000): await pg.wait_for_function(js, timeout=timeout, polling=150)

# Seeded chance plus a mark in the trace whenever the scene on screen changes. The scene is read from the classes the app sets.
INIT = '''(() => { let a = %d; Math.random = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  let last = '', since = 0, hold = 0; const has = (id, c) => { const e = document.getElementById(id); return !!e && e.classList.contains(c); };
  const scene = () => {
    if (!document.body || !document.body.classList.contains('ready')) return 'start';
    if (has('jokerReveal', 'visible')) return 'joker';
    if (has('puReveal', 'visible')) return document.querySelector('#puReveal.pk-finale, #puReveal .pk-finale') ? 'finale' : 'powerup';
    if (has('resultsOverlay', 'visible')) return has('resultsPanel', 'racing') ? 'race' : 'podium';
    if (has('quizOverlay', 'active')) return has('qcard', 'flipped') ? 'answer' : has('qcount', 'show') ? 'last5' : 'question';
    if (has('scorebar', 'rolling')) return 'roulette';
    return 'board'; };
  const mark = () => { const s = scene(); if (s !== last) { last = s; performance.mark('kq:' + s); } };
  performance.mark('kq:start');
  new MutationObserver(mark).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] }); })()''' % SEED

SEED_DB = '''async ([quiz, meta]) => { await new Promise((res, rej) => { const r = indexedDB.open('classroom-quiz', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('kv');
  r.onsuccess = () => { const db = r.result, tx = db.transaction('kv', 'readwrite'), st = tx.objectStore('kv');
    st.clear(); st.put(meta, 'meta'); st.put(quiz, 'quiz:' + quiz.id); tx.oncomplete = () => { db.close(); res(); }; tx.onerror = rej; }; r.onerror = rej; }); }'''

META = {'order': ['perf'], 'activeId': 'perf', 'seed': SEED_VERSION, 'timer': 30, 'sound': True, 'jokers': True, 'powerUps': True, 'finale': True}
FOUR_TEAMS = '''() => { const g = __cq.game; while (g.teams.length < 4) g.teams.push(Object.assign({}, g.teams[0], { id: 'perf' + g.teams.length, name: 'Team ' + (g.teams.length + 1), adjust: 0 }));
  g.teams.length = 4; __cq.markGame(); __cq.render(); __cq.startGame(); }'''
def short_quiz():
    """Five categories, five rows: the usual size of a lesson (the whole quiz has 80 fields and would run for half an hour)."""
    cats = [dict(c, id='c%d' % n, items=[dict(it, id='q%d_%d' % (n, r)) for r, it in enumerate(c['items'][:5])]) for n, c in enumerate(QUIZ['categories'][:5])]
    return dict(QUIZ, id='perf', updated=1, points=QUIZ['points'][:5], categories=cats)

class Sampler(threading.Thread):
    """Processor time per thread and memory per process of the browser, 5 times a second, from /proc (Linux)."""
    def __init__(self, procs):
        super().__init__(daemon=True); self.procs, self.rows, self.on = procs, [], True
    def run(self):
        while self.on:
            t = time.clock_gettime(time.CLOCK_MONOTONIC); row = {'t': t, 'cpu': {}, 'mem': {}}
            for pid, kind in self.procs.items():
                try:
                    row['mem'][kind] = row['mem'].get(kind, 0) + int(open('/proc/%d/statm' % pid).read().split()[1]) * 4096 - int(open('/proc/%d/statm' % pid).read().split()[2]) * 4096
                    for tid in os.listdir('/proc/%d/task' % pid):
                        name = open('/proc/%d/task/%s/comm' % (pid, tid)).read().strip()
                        row['cpu']['%s|%s|%s' % (kind, tid, name)] = int(open('/proc/%d/task/%s/schedstat' % (pid, tid)).read().split()[0])
                except (FileNotFoundError, ProcessLookupError): pass
            self.rows.append(row); time.sleep(0.2)

# ------------------------------------------------------------------ evaluation
JS = {'FunctionCall', 'FireAnimationFrame', 'TimerFire', 'EventDispatch', 'EvaluateScript', 'RunMicrotasks', 'v8.run', 'v8.compile', 'V8.CompileCode', 'FireIdleCallback'}
GROUPS = {'UpdateLayoutTree': 'Stil', 'Layout': 'Layout', 'PrePaint': 'Malen vorbereiten', 'Paint': 'Malen vorbereiten', 'Layerize': 'Malen vorbereiten', 'UpdateLayer': 'Malen vorbereiten',
          'Commit': 'Malen vorbereiten', 'MinorGC': 'Speicher aufräumen', 'MajorGC': 'Speicher aufräumen', 'ParseHTML': 'Seite lesen', 'ParseAuthorStyleSheet': 'Seite lesen'}

DRIVER = {'evaluate', 'predicate', 'next', 'mark', 'scene', 'expectHitTarget', 'listener', 'screenIdle', 'querySelectorAll', '_queryEngineAll', 'extern'}

def source_lines():
    """Line of index.html -> 'file:line' in src/app, so the flame graph names the place to edit."""
    html = (ROOT / 'index.html').read_text(encoding='utf-8'); out = []
    for f in sorted((ROOT / 'src/app').glob('*.js')):
        at = html.index(f.read_text(encoding='utf-8')); out.append((html.count('\n', 0, at), f.name))
    def where(line):      # 0-based, as the profiler counts
        hit = [x for x in out if x[0] <= line]
        return '%s:%d' % (hit[-1][1], line - hit[-1][0] + 1) if hit else 'vendor'
    return where

def evaluate(trace, sam):
    ev = trace['traceEvents']; names = {(e['pid'], e['tid']): e['args']['name'] for e in ev if e['name'] == 'thread_name'}
    marks = sorted((e['ts'], e['name'][3:], e['pid'], e['tid']) for e in ev if e['name'].startswith('kq:')); pid, tid = marks[-1][2:]
    marks = [m for m in marks if m[2] == pid]
    # the first mark comes with the page's script; the loading before it belongs to the start as well
    nav = [e['ts'] for e in ev if e['name'] == 'navigationStart' and e['pid'] == pid and e['ts'] <= marks[0][0]]
    t0 = min([marks[0][0]] + nav[-1:]); end = int(sam['rows'][-1]['t'] * 1e6)
    spans = [(m[0] if i else t0, marks[i + 1][0] if i + 1 < len(marks) else end, m[1]) for i, m in enumerate(marks)]
    starts = [s[0] for s in spans]
    def scene(ts): return spans[max(0, bisect.bisect_right(starts, ts) - 1)][2]
    bins = int((end - t0) / 5e5) + 1; line = {k: [0] * bins for k in ('main', 'draw', 'raster', 'compositor')}
    scenes = collections.defaultdict(lambda: collections.defaultdict(float)); js = collections.defaultdict(dict); where = source_lines()
    for a, b, n in spans: scenes[n]['seconds'] += (b - a) / 1e6; scenes[n]['times'] += 1
    # main thread: own time of every event, by group; everything inside a script counts as script
    main = sorted((e for e in ev if e['ph'] == 'X' and e['pid'] == pid and e['tid'] == tid and e['ts'] >= t0 and 'dur' in e), key=lambda e: (e['ts'], -e['dur']))
    stack, tasks = [], []
    def close(x):
        own = max(0, x['dur'] - x['kids']); s = scenes[x['scene']]
        g = 'Programm' if x['js'] else x['g'] or 'Sonstiges'; s['main|' + g] += own / 1e3
    for e in main:
        while stack and stack[-1]['end'] <= e['ts']: close(stack.pop())
        up = stack[-1] if stack else None; n = e['name']
        if up: up['kids'] += e['dur']
        x = dict(end=e['ts'] + e['dur'], dur=e['dur'], kids=0, scene=scene(e['ts']), js=n in JS or bool(up and up['js']), g=GROUPS.get(n) or (up['g'] if up else None)); stack.append(x)
        if n == 'RunTask' and not (up):
            tasks.append((e['dur'] / 1e3, e['ts'])); k = min(bins - 1, int((e['ts'] - t0) / 5e5)); line['main'][k] += e['dur'] / 1e3
    while stack: close(stack.pop())
    # script samples: call stack by function name and place in src/app
    nodes, samples = {}, []; pids = {e.get('id') for e in ev if e['name'] == 'Profile' and e['pid'] == pid and e['tid'] == tid}; clock = {}
    for e in ev:
        if e['name'] == 'Profile' and e['pid'] == pid and e.get('id') in pids: clock[e['id']] = e['args']['data']['startTime']
    for e in sorted((e for e in ev if e['name'] == 'ProfileChunk' and e['pid'] == pid and e.get('id') in pids), key=lambda e: e['ts']):
        dt = e['args']['data']; i = e['id']
        for n in dt.get('cpuProfile', {}).get('nodes', []): nodes[(i, n['id'])] = (n['callFrame'], n.get('parent'))
        for q, d in zip(dt.get('cpuProfile', {}).get('samples', []), dt.get('timeDeltas', [])): clock[i] += d; samples.append((clock[i], i, q))
    def path(i, q):
        out = []
        while q is not None and (i, q) in nodes:
            f, up = nodes[(i, q)]; nm = f['functionName']
            if nm not in ('(root)', '(program)', '(idle)') and (nm or f.get('url')):
                out.append(nm.strip('()') if not f.get('url') else '%s  %s' % (nm or 'Funktion', where(f.get('lineNumber', 0))) if 'index.html' in f['url'] else nm or 'extern')
            q = up
        return out[::-1]
    cache = {}
    long = collections.defaultdict(collections.Counter); big = sorted(tasks, reverse=True)[:25]; bigs = sorted((ts, ts + d * 1e3) for d, ts in big)
    for (ts, i, q), nxt in zip(samples, samples[1:] + samples[-1:]):
        if ts < t0: continue
        pth = cache.setdefault((i, q), path(i, q)); w = max(0, min(20000, nxt[0] - ts)) / 1e3
        if not pth or DRIVER & {x.split('  ')[0] for x in pth}: continue        # the script that plays is not the app
        node = js[scene(ts)]
        for nm in pth: node = node.setdefault(nm, {}); node['ms'] = node.get('ms', 0) + w
        k = bisect.bisect_right(bigs, (ts, 9e18)) - 1
        if k >= 0 and bigs[k][0] <= ts <= bigs[k][1]:
            for nm in set(pth): long[bigs[k][0]][nm] += w
    inner = collections.defaultdict(collections.Counter)
    for e in main:
        k = bisect.bisect_right(bigs, (e['ts'], 9e18)) - 1
        if k >= 0 and e['ts'] <= bigs[k][1] and (e['name'] in GROUPS or e['name'] in ('EventDispatch', 'EvaluateScript', 'v8.compile')): inner[bigs[k][0]][e['name'] + (' ' + str(e['args']['data'].get('type')) if e['name'] == 'EventDispatch' else '')] += e['dur'] / 1e3
    # pictures drawn, and processor time of the other threads (from /proc, spread between two samples)
    frames = [e['ts'] for e in ev if e['name'] == 'DrawFrame' and e['ts'] >= t0 and (e['pid'] == pid)]
    for f in frames: scenes[scene(f)]['frames'] += 1
    rows = sam['rows']; mem = []
    for a, b in zip(rows, rows[1:]):
        ts = b['t'] * 1e6
        if ts < t0: continue
        k = min(bins - 1, int((ts - t0) / 5e5))
        for key, v in b['cpu'].items():
            d = (v - a['cpu'].get(key, 0)) / 1e6; kind, _, nm = key.split('|')
            g = 'draw' if kind == 'gpu' else 'compositor' if nm == 'Compositor' else 'raster' if nm.startswith('ThreadPool') else 'audio' if 'udio' in nm else None
            if g and d > 0:
                scenes[scene((a['t'] + b['t']) * 5e5)][g] += d
                if g in line: line[g][k] += d
        mem.append([round((ts - t0) / 1e6, 1), round(b['mem'].get('renderer', 0) / 1e6), round(b['mem'].get('gpu', 0) / 1e6)])
    heap = [[round((e['ts'] - t0) / 1e6, 2), round(e['args']['data']['jsHeapSizeUsed'] / 1e6, 1), e['args']['data']['nodes']] for e in ev if e['name'] == 'UpdateCounters' and e['pid'] == pid and e['ts'] >= t0]
    peaks = [dict(ms=round(d), at=round((ts - t0) / 1e6, 1), scene=scene(ts), code=long[ts].most_common(8), work=[(a, round(b)) for a, b in inner[ts].most_common(5)]) for d, ts in big]
    return dict(seconds=round((end - t0) / 1e6), spans=[[round((a - t0) / 1e6, 2), round((b - t0) / 1e6, 2), n] for a, b, n in spans], scenes=scenes, js=js, line=line, mem=mem, heap=heap[::max(1, len(heap) // 1500)],
                heapMax=max(heap, key=lambda h: h[1]), nodesMax=max(heap, key=lambda h: h[2]), peaks=peaks, tasks50=sum(1 for d, _ in tasks if d > 50), final=sam['final'], dpr=DPR, seed=SEED)

async def play(pg, rnd, log):
    """The whole game with a fixed script: team 1 mostly right, the others less, so jokers, passes, power-ups and overtaking all come up."""
    n = 0
    while True:
        tiles = pg.locator('#board .tile:not(.used):not(.done):not([disabled])')
        g = await pg.evaluate('({ played: Object.keys(__cq.game.played), turn: __cq.game.teams.findIndex(t => t.id === __cq.game.turn), pu: __cq.game.pu[__cq.game.turn] || "", team: __cq.game.turn, jokers: __cq.game.jokers, all: __cq.quiz.categories.flatMap(c => c.items.map(i => i.id)) })')
        left = [i for i in g['all'] if i not in g['played']]
        if not left or LIMIT and n >= LIMIT or await pg.evaluate("document.getElementById('resultsOverlay').classList.contains('visible')"): return n
        if g['pu'] in ('turbo', 'extra', 'radar'):      # use a held power-up on the board
            b = pg.locator('#scorebar .team[data-team="%s"] .pu-badge' % g['team'])
            if await b.count():
                await b.click(); await pg.wait_for_selector('#modalBox .btn.primary'); await pg.wait_for_timeout(700)
                await pg.locator('#modalBox .btn.primary').click(); log.append('board ' + g['pu']); await idle(pg, 60000)
        qid = rnd.choice(left)
        await pg.wait_for_timeout(1500)                  # the team chooses a field
        await pg.locator('#board [data-id="%s"]' % qid).click()
        await until(pg, '!!document.querySelector("#quizOverlay.active")', timeout=30000)
        await idle(pg, 60000)
        # three questions run into the last 5 seconds and past the end of the countdown
        if n in (4, 13, 22): await until(pg, 'document.getElementById("qclock").classList.contains("c-over")', timeout=120000)
        else: await pg.wait_for_timeout(3000)
        right = rnd.random() < (0.85 if g['turn'] == 0 else 0.45)
        for step in range(12):
            if await pg.locator('.award-done').count(): await pg.wait_for_timeout(1200); await pg.locator('.award-done-go').click(); break
            if not await pg.evaluate("!!document.querySelector('#quizOverlay.active')"): break
            if await pg.locator('#qcard.flipped').count():
                await pg.wait_for_timeout(2000)
                if right: await pg.locator('#awardBar .award-main .award-btn').first.click()
                else: await pg.locator('#awardBar .achip.neutral').first.click()
                break
            act = pg.locator('#puAction .qpu-act')
            if step == 0 and await act.count():
                await act.click(); await pg.wait_for_selector('#modalBox .btn.primary'); await pg.wait_for_timeout(500)
                await pg.locator('#modalBox .btn.primary').click(); log.append('card pu'); await idle(pg, 60000); continue
            opts = pg.locator('#questionOpts.taps .qopt[data-opt]:not([disabled])'); k = await opts.count()
            if k:
                ok = await pg.evaluate('''() => { const id = __cq.game.swap && !__cq.game.played[__cq.game.swap.to] ? __cq.game.swap.to : null, txt = document.getElementById('questionText').textContent;
                  const it = __cq.quiz.categories.flatMap(c => c.items).find(i => id ? i.id === id : __cq.fxText(i.q).trim() === txt.trim()) ; if (!it) return -1;
                  return it.type === 'tf' ? (it.tf ? 0 : 1) : it.opts.findIndex(o => o.ok); }''')
                keys = [int(await opts.nth(i).get_attribute('data-opt')) for i in range(k)]
                pick = ok if right and ok in keys else next((x for x in keys if x != ok), keys[0])
                await pg.locator('#questionOpts .qopt[data-opt="%d"]' % pick).click(); await idle(pg, 60000)
                if pick != ok and await pg.locator('#passBtn:not(.hidden)').count():
                    await pg.locator('#passBtn').click(); log.append('pass'); await idle(pg, 60000); await pg.wait_for_timeout(1500); right = rnd.random() < .6
                continue
            await pg.locator('#revealBtn').click(); await idle(pg, 60000)
        n += 1; log.append('%s %s' % (qid, 'right' if right else 'wrong')); print(n, log[-1], flush=True)
        if n < len(g['all']) and not await pg.evaluate("document.getElementById('resultsOverlay').classList.contains('visible')"):
            for _ in range(3):
                await idle(pg, 60000)
                if await pg.evaluate("document.getElementById('modal').classList.contains('open') && !!document.querySelector('#modalBox .decided')"):
                    await pg.locator('#modalBox .modal-actions .btn:not(.primary)').click(); log.append('play on')
                else: break

async def main():
    OUT.parent.mkdir(parents=True, exist_ok=True)
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(ROOT)); handler.log_message = lambda *a: None
    http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), handler); threading.Thread(target=srv.serve_forever, daemon=True).start()
    url = 'http://127.0.0.1:%d/index.html' % srv.server_address[1]
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--enable-precise-memory-info'])
        ctx = await b.new_context(viewport={'width': 1366, 'height': 1024}, device_scale_factor=DPR, locale='de-DE', service_workers='block')
        pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(url.replace('index.html', 'manifest.webmanifest'))
        await pg.evaluate(SEED_DB, [short_quiz(), META])
        await pg.add_init_script(INIT)
        bs = await b.new_browser_cdp_session(); info = (await bs.send('SystemInfo.getProcessInfo'))['processInfo']
        kinds = {'renderer': 'renderer', 'GPU': 'gpu'}
        # the page's own process: the renderer with the most memory (others are spare ones)
        rend = [x['id'] for x in info if x['type'] == 'renderer']; rend = max(rend, key=lambda i: int(open('/proc/%d/statm' % i).read().split()[1]))
        procs = {x['id']: kinds[x['type']] for x in info if x['type'] in kinds and (x['type'] != 'renderer' or x['id'] == rend)}
        tr = await b.new_browser_cdp_session(); chunks = []; done = asyncio.get_event_loop().create_future()
        tr.on('Tracing.tracingComplete', lambda e: done.set_result(e))
        if TRACE: await tr.send('Tracing.start', {'transferMode': 'ReturnAsStream', 'traceConfig': {'recordMode': 'recordUntilFull', 'traceBufferSizeInKb': 1500000,
            'includedCategories': ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'disabled-by-default-v8.cpu_profiler', 'blink.user_timing', 'disabled-by-default-devtools.timeline.frame', '__metadata'], 'excludedCategories': ['*']}})
        s = Sampler(procs); s.start()
        await pg.goto(url); await until(pg, 'document.body.classList.contains("ready")'); await pg.wait_for_timeout(5000)
        await pg.evaluate(FOUR_TEAMS)
        await until(pg, '!document.querySelector("#board .startcard")'); await idle(pg, 60000)
        await pg.wait_for_timeout(5000)
        log = []; await play(pg, random.Random(SEED), log)
        if not LIMIT: await until(pg, "document.getElementById('resultsOverlay').classList.contains('visible')", timeout=60000)
        await idle(pg, 90000); await pg.wait_for_timeout(3000)
        if TRACE: await pg.screenshot(path=SHOTS + 'perf/end.png')      # a screenshot alone takes 150 MB
        s.on = False
        if not TRACE:
            pathlib.Path(str(OUT) + '.mem').write_text(json.dumps([[round(r['t'] - s.rows[0]['t'], 1), round(r['mem'].get('renderer', 0) / 1e6), round(r['mem'].get('gpu', 0) / 1e6)] for r in s.rows]))
            for r in s.rows[::25] + s.rows[-1:]: print('%6.1f s  page %4d MB  graphics %4d MB' % (r['t'] - s.rows[0]['t'], r['mem'].get('renderer', 0) / 1e6, r['mem'].get('gpu', 0) / 1e6))
            await pg.evaluate("document.getElementById('resultsOverlay').classList.contains('visible') && document.getElementById('resultsBack').click()"); cd = await ctx.new_cdp_session(pg)
            for _ in range(3): await cd.send('HeapProfiler.collectGarbage'); await pg.wait_for_timeout(2000)
            print('board again, after tidying up: %d MB' % ((int(open('/proc/%d/statm' % rend).read().split()[1]) - int(open('/proc/%d/statm' % rend).read().split()[2])) * 4096 / 1e6)); await b.close(); return
        await tr.send('Tracing.end'); e = await done
        with open(str(OUT) + '.trace', 'wb') as f:
            while True:
                r = await tr.send('IO.read', {'handle': e['stream'], 'size': 4 << 20})
                f.write(base64.b64decode(r['data']) if r.get('base64Encoded') else r['data'].encode())
                if r['eof']: break
        final = await pg.evaluate('({ scores: __cq.game.teams.map(t => __cq.teamScore(t)), played: Object.keys(__cq.game.played).length })')
        json.dump({'rows': s.rows, 'log': log, 'errors': errs, 'final': final, 'dataLoss': e.get('dataLossOccurred')}, open(str(OUT) + '.samples', 'w'))
        print('errors', errs, final, 'data loss', e.get('dataLossOccurred')); await b.close()

def finish():
    trace = pathlib.Path(str(OUT) + '.trace'); res = evaluate(json.loads(trace.read_bytes()), json.loads(pathlib.Path(str(OUT) + '.samples').read_text()))
    OUT.write_text(json.dumps(res, ensure_ascii=False), encoding='utf-8')
    print('%-10s %4s %7s %9s %9s %9s' % ('scene', 'n', 'sec', 'main ms/s', 'draw ms/s', 'pictures/s'))
    for n, x in sorted(res['scenes'].items(), key=lambda kv: -kv[1]['seconds']):
        print('%-10s %4d %7.1f %9.0f %9.0f %9.1f' % (n, x['times'], x['seconds'], sum(v for k, v in x.items() if k.startswith('main|')) / x['seconds'], x['draw'] / x['seconds'], x['frames'] / x['seconds']))
    for p in res['peaks'][:12]: print('%5d ms at %6.1f s  %-9s %s  %s' % (p['ms'], p['at'], p['scene'], p['work'][:4], [c[0] for c in p['code'][:5]]))

if __name__ == '__main__':
    if os.environ.get('KQ_PERF_EVAL') != 'only': asyncio.run(main())     # KQ_PERF_EVAL=only: read the last recording again
    if TRACE: finish()
