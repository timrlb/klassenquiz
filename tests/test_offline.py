"""Offline start via sw.js, on a separate server (port 8766) that this test stops, changes and slows down:
offline start with saved data, updates arriving as soon as the network is back, and a hanging network (school Wi-Fi)."""
import asyncio, pathlib, shutil, socket, subprocess, sys, tempfile, threading, time
from playwright.async_api import async_playwright
from _common import ROOT, SHOTS, CHROME, check
SH = SHOTS + 'offline_'
errors = []
PORT = 8766
BASE = f'http://localhost:{PORT}/'

def serve(folder):
    proc = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT)], cwd=folder, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for _ in range(50):
        try: socket.create_connection(('localhost', PORT), 0.2).close(); return proc
        except OSError: time.sleep(0.1)
    return proc

def stop(proc):
    proc.terminate(); proc.wait()

def hanging_server():
    """Accepts connections and never answers, like a school Wi-Fi that is connected but not working."""
    srv = socket.socket(); srv.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1); srv.bind(('localhost', PORT)); srv.listen(20)
    held = []
    def loop():
        while True:
            try: held.append(srv.accept()[0])
            except OSError: return
    threading.Thread(target=loop, daemon=True).start()
    return srv, held

async def ready(pg):
    await pg.wait_for_function('document.body.classList.contains("ready")', timeout=15000); await pg.wait_for_timeout(300)

async def main():
    tmp = pathlib.Path(tempfile.mkdtemp(prefix='kq-offline-'))
    for f in ['index.html', 'sw.js', 'manifest.webmanifest'] + [p.name for p in ROOT.glob('*.png')]: shutil.copy(ROOT / f, tmp / f)
    server = serve(tmp)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
            ctx = await b.new_context(viewport={'width': 1366, 'height': 1024}, locale='de-DE')
            pg = await ctx.new_page()
            pg.on('pageerror', lambda e: errors.append(('pageerror', str(e))))
            # first visit online: service worker installs and saves the app
            await pg.goto(BASE); await ready(pg)
            await pg.wait_for_function('navigator.serviceWorker.controller !== null', timeout=10000)
            cached = await pg.evaluate("caches.keys().then(k => Promise.all(k.map(n => caches.open(n).then(c => c.keys()).then(r => r.map(x => x.url)))))")
            urls = sorted(u.replace(BASE, '') for group in cached for u in group)
            check(errors, 'app files saved for offline use', urls == sorted(['', 'apple-touch-icon.png?v=3', 'manifest.webmanifest?v=3', 'icon-192.png?v=3', 'icon-512.png?v=3']), urls)
            # a game in progress
            await pg.evaluate('__cq.startGame()'); await pg.wait_for_timeout(4300)
            await pg.locator('.tile').nth(0).click(); await pg.wait_for_timeout(900)
            if await pg.locator('#jokerReveal.visible').count(): await pg.locator('#jokerReveal').click(); await pg.wait_for_timeout(300)
            await pg.click('#revealBtn'); await pg.wait_for_timeout(600)
            await pg.locator('.award-btn').first.click(); await pg.wait_for_timeout(1500)
            await pg.evaluate('__cq.flush()'); await pg.wait_for_timeout(300)
            scores = await pg.evaluate('__cq.game.teams.map(t=>__cq.teamScore(t))')

            # no internet at all
            stop(server)
            await pg.reload(); await ready(pg)
            check(errors, 'offline: app starts', await pg.evaluate('__cq.store.order.length') == 5)
            check(errors, 'offline: game and scores still there', await pg.evaluate('__cq.game.teams.map(t=>__cq.teamScore(t))') == scores and sum(scores) > 0, scores)
            await pg.screenshot(path=SH + '01_offline.png')
            await pg.goto(BASE + 'index.html?from=bookmark'); await ready(pg)
            check(errors, 'offline: other address of the app starts too', await pg.evaluate('__cq.game.teams.map(t=>__cq.teamScore(t))') == scores)
            check(errors, 'offline: manifest available', await pg.evaluate("fetch('manifest.webmanifest?v=3').then(r => r.ok, () => false)"))

            # network back with a new version: it is used at once and replaces the saved copy
            html = (tmp / 'index.html').read_text(encoding='utf-8')
            (tmp / 'index.html').write_text(html.replace('<head>', '<head>\n<meta name="kq-test-version" content="2" />', 1), encoding='utf-8')
            server = serve(tmp)
            await pg.goto(BASE); await ready(pg)
            marker = 'document.querySelector("meta[name=kq-test-version]") !== null'
            check(errors, 'online: new version used at once', await pg.evaluate(marker))
            check(errors, 'online: scores kept across the update', await pg.evaluate('__cq.game.teams.map(t=>__cq.teamScore(t))') == scores)
            await pg.wait_for_timeout(500)
            stop(server)
            await pg.reload(); await ready(pg)
            check(errors, 'offline again: the new version was saved', await pg.evaluate(marker))

            # connected but nothing comes back: the saved copy starts after a short wait
            srv, held = hanging_server()
            t0 = time.time(); await pg.goto(BASE, timeout=20000); await ready(pg); waited = time.time() - t0
            check(errors, 'hanging network: saved copy starts after about 3 s', 2.5 <= waited <= 8, round(waited, 1))
            check(errors, 'hanging network: scores there', await pg.evaluate('__cq.game.teams.map(t=>__cq.teamScore(t))') == scores)
            srv.close(); [c.close() for c in held]
            print('errors', errors)
            await b.close()
    finally:
        try: stop(server)
        except Exception: pass
        shutil.rmtree(tmp, ignore_errors=True)
asyncio.run(main())
