"""What does the app draw while nobody touches it, and which effect causes it? (goes with perf_profile.py, Dec 2026)

   python3 tests/perf_effects.py                 all scenes -> shots/perf/effects.json and a table (about 10 minutes)
   python3 tests/perf_effects.py Frage           only scenes whose name contains the word

Every scene is measured for 5 s as it is and again with one effect switched off in the test page only. Columns: pictures drawn
per second, processor time per second of the page's main thread and of drawing (here a program replaces the graphics card).
0 pictures per second is the goal for a scene that stands still: then the iPad can rest."""
import asyncio, functools, http.server, json, os, random, sys, threading, time, pathlib
from playwright.async_api import async_playwright
from _common import ROOT, SHOTS, CHROME, SEED_VERSION, idle
import perf_profile as P

SECS = float(os.environ.get('KQ_PERF_SECS', '5'))
ONLY = os.environ.get('KQ_PERF_OFF') == '0'      # only the scenes as they are (quick: layers and memory)
CSS = {
    'ohne Unschärfe des Bretts': '.app{filter:none!important}',
    'ohne Farbwolken (aurora)': '.aurora{display:none!important}',
    'ohne Strahlen (pur-rays)': '.pur-rays{display:none!important}',
    'ohne Schein am Symbol (drop-shadow)': '.pur-part,.pu-emb,.pu-emb svg,.pu-badge .pu-wave{filter:none!important}',
    'ohne Schatten': '*{box-shadow:none!important}',
    'Dauer-Animationen aus': None,
}
ALL_OFF = "document.getAnimations().forEach(a => { const t = a.effect.getComputedTiming(); if (t.iterations === Infinity) a.cancel(); })"
CARD = "document.querySelector('#board [data-id=q0_0]').click()"
BADGES = "(() => { const g = __cq.game; g.pu[g.teams[0].id] = 'turbo'; g.pu[g.teams[2].id] = 'second'; __cq.render(); })()"
# scene: (steps, wait until calm?, effects worth switching off)
def scene(*steps, calm=True, off=(), timer=0): return dict(steps=steps, calm=calm, off=off, timer=timer)
SCENES = {
    'Spielbrett': scene(off=()),
    'Spielbrett, 2 Power-Ups': scene(BADGES, off=('Dauer-Animationen aus', 'ohne Schein am Symbol (drop-shadow)')),
    'Frage ohne Countdown': scene(CARD),
    'Frage mit Countdown': scene(CARD, timer=90, off=('Dauer-Animationen aus', 'ohne Unschärfe des Bretts', 'ohne Farbwolken (aurora)')),
    'Frage ohne Countdown, 2 Power-Ups': scene(BADGES, CARD, off=('Dauer-Animationen aus', 'ohne Unschärfe des Bretts', 'ohne Farbwolken (aurora)')),
    'Frage mit Countdown, 2 Power-Ups': scene(BADGES, CARD, timer=90, off=('Dauer-Animationen aus', 'ohne Unschärfe des Bretts')),
    'Antwortseite, 2 Power-Ups': scene(BADGES, CARD, "document.getElementById('revealBtn').click()", off=('Dauer-Animationen aus', 'ohne Unschärfe des Bretts')),
    'Auftritt Turbo': scene("__cq.showPuReveal('turbo', 'x', 'y', { read: 60000 })", calm=False, off=('ohne Strahlen (pur-rays)', 'ohne Schein am Symbol (drop-shadow)', 'Dauer-Animationen aus')),
    'Auftritt Zweite Chance': scene("__cq.showPuReveal('second', 'x', 'y', { read: 60000 })", calm=False, off=('ohne Strahlen (pur-rays)', 'ohne Schein am Symbol (drop-shadow)')),
}

def cpu(procs):
    r = {'main': 0, 'draw': 0, 'page': 0}
    for pid, kind in procs.items():
        for tid in os.listdir('/proc/%d/task' % pid):
            try: ns = int(open('/proc/%d/task/%s/schedstat' % (pid, tid)).read().split()[0])
            except FileNotFoundError: continue
            if kind == 'gpu': r['draw'] += ns
            elif int(tid) == pid: r['main'] += ns
            else: r['page'] += ns
    return r

async def main():
    pathlib.Path(SHOTS + 'perf').mkdir(exist_ok=True)
    http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(ROOT))); threading.Thread(target=srv.serve_forever, daemon=True).start()
    url = 'http://127.0.0.1:%d/' % srv.server_address[1]; out = []
    async with async_playwright() as p:
        for name, sc in SCENES.items():
            if len(sys.argv) > 1 and sys.argv[1] not in name: continue
            for off in ('',) + (() if ONLY else tuple(sc['off'])):
                b = await p.chromium.launch(executable_path=CHROME)
                ctx = await b.new_context(viewport={'width': 1366, 'height': 1024}, device_scale_factor=P.DPR, locale='de-DE', service_workers='block')
                pg = await ctx.new_page(); await pg.goto(url + 'manifest.webmanifest')
                await pg.evaluate(P.SEED_DB, [P.short_quiz(), dict(P.META, sound=False)])
                await pg.add_init_script(P.INIT); await pg.goto(url + 'index.html'); await pg.wait_for_function('document.body.classList.contains("ready")')
                await pg.evaluate(P.FOUR_TEAMS); await pg.wait_for_function('!document.querySelector("#board .startcard")'); await idle(pg, 60000)
                await pg.evaluate('t => { __cq.settings.timer = t; __cq.game.jokers = []; }', sc['timer'])
                for st in sc['steps']: await pg.evaluate(st); await (idle(pg, 60000) if sc['calm'] else pg.wait_for_timeout(3500))
                if off and CSS[off]: await pg.add_style_tag(content=CSS[off])
                elif off: await pg.evaluate(ALL_OFF)
                await pg.wait_for_timeout(6500)      # the undo bar, banners and fades of the start are gone
                anims = await pg.evaluate("document.getAnimations().filter(a => a.playState === 'running').map(a => (a.animationName || 'script') + ' @' + ((e => e ? e.id || e.getAttribute('class') : '')(a.effect.target)))")
                bs = await b.new_browser_cdp_session(); info = (await bs.send('SystemInfo.getProcessInfo'))['processInfo']
                rend = max((x['id'] for x in info if x['type'] == 'renderer'), key=lambda i: int(open('/proc/%d/statm' % i).read().split()[1]))
                procs = {rend: 'renderer', **{x['id']: 'gpu' for x in info if x['type'] == 'GPU'}}
                ev = []; done = asyncio.get_event_loop().create_future()
                bs.on('Tracing.dataCollected', lambda e: ev.extend(e['value'])); bs.on('Tracing.tracingComplete', lambda e: done.set_result(1))
                await bs.send('Tracing.start', {'transferMode': 'ReportEvents', 'traceConfig': {'includedCategories': ['disabled-by-default-devtools.timeline.frame'], 'excludedCategories': ['*']}})
                c0, t0 = cpu(procs), time.time(); await asyncio.sleep(SECS); c1, t = cpu(procs), time.time() - t0
                await bs.send('Tracing.end'); await done
                frames = sum(1 for e in ev if e['name'] == 'DrawFrame')
                row = dict(scene=name, off=off, running=anims, fps=round(frames / t, 1), **{k: round((c1[k] - c0[k]) / 1e6 / t) for k in c0}); out.append(row)
                if not off: await pg.screenshot(path=SHOTS + 'perf/fx_%d.png' % len(out))
                print('%-44s %-38s %5.1f pictures/s  main %4d ms/s  draw %4d ms/s' % (name, off or 'as it is', row['fps'], row['main'], row['draw']), sorted(set(anims))[:6], flush=True)
                if not off:       # memory of the picture layers: device pixels x 4 bytes, the same on every device
                    cd = await ctx.new_cdp_session(pg); got = asyncio.get_event_loop().create_future()
                    cd.on('LayerTree.layerTreeDidChange', lambda e: got.done() or not e.get('layers') or got.set_result(e['layers']))
                    await cd.send('DOM.enable'); await cd.send('LayerTree.enable')
                    await pg.evaluate("document.body.style.outline = '1px solid transparent'")     # a still page reports its layers only after a change
                    try: ls = await asyncio.wait_for(got, 5)
                    except asyncio.TimeoutError: ls = []
                    row['layers'] = len(ls); row['layerMB'] = round(sum(l['width'] * l['height'] for l in ls if l.get('drawsContent')) * 4 * P.DPR ** 2 / 1e6)
                    print('   layers', row['layers'], row['layerMB'], 'MB', flush=True)
                await b.close()
    json.dump(out, open(SHOTS + ('perf/layers.json' if ONLY else 'perf/effects.json'), 'w'), ensure_ascii=False, indent=1)

if __name__ == '__main__': asyncio.run(main())
