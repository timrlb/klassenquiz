"""The standing scenes of perf_effects.py in WebKit, the engine of Safari (Dec 2026): pictures per second and processor time per picture.

   apt-get update && apt-get install -y webkit2gtk-driver xvfb     once per machine (Linux)
   python3 tests/perf_webkit.py                                    all scenes, about 3 minutes
   python3 tests/perf_webkit.py Turbo old.html new.html            scenes whose name contains the word, two builds side by side

Safari itself runs only on Apple devices. This is WebKitGTK: the same engine decides what becomes a layer and what is painted again,
but it draws without a graphics card on the processor and puts the layers together with other code than the iPad. So compare two
builds or two variants with it; its absolute times say nothing about the iPad. Chromium and WebKit had different bottlenecks here:
measure in both. Not a test: run.py does not start it."""
import functools, http.server, json, os, pathlib, subprocess, sys, threading, time, urllib.error, urllib.request
import perf_effects as F, perf_profile as P
from _common import ROOT
SECS = float(os.environ.get('KQ_PERF_SECS', '3'))
BROWSER = os.environ.get('KQ_MINIBROWSER', '/usr/lib/x86_64-linux-gnu/webkit2gtk-4.1/MiniBrowser')
files = [pathlib.Path(a) for a in sys.argv[1:] if a.endswith('.html')] or [ROOT / 'index.html']
word = next((a for a in sys.argv[1:] if not a.endswith('.html')), '')
page = files[0]

class Site(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        if not self.path.startswith('/index.html'): return super().do_GET()
        b = page.read_bytes(); self.send_response(200); self.send_header('content-type', 'text/html; charset=utf-8'); self.send_header('content-length', str(len(b))); self.end_headers(); self.wfile.write(b)

def family(pid):
    out = [pid]
    for d in filter(str.isdigit, os.listdir('/proc')):
        try: parent = int(open('/proc/%s/stat' % d).read().rsplit(')', 1)[1].split()[1])
        except (OSError, IndexError): continue
        if parent == pid: out += family(int(d))
    return out
def cpu(pid):
    """Processor time in ms of the browser and everything it started."""
    ms = 0
    for p in family(pid):
        try: ms += sum(int(open('/proc/%d/task/%s/schedstat' % (p, t)).read().split()[0]) for t in os.listdir('/proc/%d/task' % p)) / 1e6
        except (OSError, IndexError): pass
    return ms

def main():
    global page
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Site, directory=str(ROOT))); threading.Thread(target=srv.serve_forever, daemon=True).start()
    url = 'http://127.0.0.1:%d/' % srv.server_address[1]
    env = {k: v for k, v in os.environ.items() if k.lower() not in ('http_proxy', 'https_proxy', 'all_proxy')}
    env.update(DISPLAY=':94', GDK_SCALE='2', GDK_BACKEND='x11', LIBGL_ALWAYS_SOFTWARE='1', NO_AT_BRIDGE='1', WEBKIT_DISABLE_SANDBOX_THIS_IS_DANGEROUS='1')
    screen = subprocess.Popen(['Xvfb', ':94', '-screen', '0', '2900x2300x24'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1.5)
    driver = subprocess.Popen(['WebKitWebDriver', '--port=4494'], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
    direct = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    def call(method, path, body=None):
        r = urllib.request.Request('http://127.0.0.1:4494' + path, data=None if body is None else json.dumps(body).encode(), method=method, headers={'content-type': 'application/json'})
        try: return json.loads(direct.open(r, timeout=100).read())['value']
        except urllib.error.HTTPError as e: raise RuntimeError(e.read().decode()[:500])
    try:
        for name, sc in F.SCENES.items():
            if word not in name: continue
            for page in files:
                sid = '/session/' + call('POST', '/session', {'capabilities': {'alwaysMatch': {'webkitgtk:browserOptions': {'binary': BROWSER, 'args': ['--automation', '--full-screen']}}}})['sessionId']
                call('POST', sid + '/window/rect', {'x': 0, 'y': 0, 'width': 1366, 'height': 1024}); call('POST', sid + '/timeouts', {'script': 90000})
                js = lambda code, *a: call('POST', sid + '/execute/sync', {'script': code, 'args': list(a)})
                def until(cond, calm=1):
                    n, end = 0, time.time() + 60
                    while n < calm:
                        time.sleep(.15); n = n + 1 if js('return !!(%s)' % cond) else 0
                        if time.time() > end: raise TimeoutError(cond)
                call('POST', sid + '/url', {'url': url + 'manifest.webmanifest'})
                call('POST', sid + '/execute/async', {'script': 'const done = arguments[2]; (%s)([arguments[0], arguments[1]]).then(() => done(1), e => done(String(e)))' % P.SEED_DB, 'args': [P.short_quiz(), dict(P.META, sound=False)]})
                call('POST', sid + '/url', {'url': url + 'index.html'}); until('window.__cq && document.body.classList.contains("ready")'); time.sleep(.5)
                js('(%s)()' % P.FOUR_TEAMS); until('!document.querySelector("#board .startcard")'); until('__cq.idle()', 2)
                js('const s = document.createElement("style"); s.textContent = "#snack,#toast{display:none!important}"; document.head.append(s); __cq.settings.timer = arguments[0]; __cq.game.jokers = []', sc['timer'])
                for st in sc['steps']: js(st); (until('__cq.idle()', 2) if sc['calm'] else time.sleep(3.5))
                js('window.__n = 0; const f = () => { window.__n++; requestAnimationFrame(f); }; f()'); time.sleep(1.5)
                n0, c0, t0 = js('return window.__n'), cpu(driver.pid), time.time(); time.sleep(SECS)
                c1, t = cpu(driver.pid), time.time() - t0; n = max(1, js('return window.__n') - n0)
                print('%-36s %-24s %5.1f pictures/s  %5d ms of processor time per picture' % (name, page.name, n / t, (c1 - c0) / n), flush=True)
                call('DELETE', sid)
    finally: driver.terminate(); screen.terminate()

if __name__ == '__main__': main()
