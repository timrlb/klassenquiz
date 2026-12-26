"""Shared settings for the browser tests. Screenshots go to shots/ (not committed)."""
import os, pathlib, re, sys
from playwright.async_api import Browser, BrowserContext, Error, Page
ROOT = pathlib.Path(__file__).resolve().parent.parent
URL = os.environ.get('KQ_URL', 'http://localhost:8765/index.html')
SHOTS = str(ROOT / 'shots') + '/'
os.makedirs(SHOTS, exist_ok=True)
# System Chrome if present, then the Chromium of a cloud container, otherwise Playwright's bundled Chromium.
# The current version of the sample quizzes (meta.seed): a device with it gets no samples added on start.
SEED_VERSION = int(re.search(r'const SEED_VERSION = (\d+);', (ROOT / 'src' / 'app' / '04-model.js').read_text(encoding='utf-8')).group(1))
CHROME = os.environ.get('KQ_CHROME') or next((p for p in ('/usr/bin/google-chrome', '/opt/pw-browsers/chromium') if os.path.exists(p)), None)

# Time in the page (Dec 2026): the tests spent 89 % of their time waiting for animations and pauses. So the page's clock runs
# KQ_SPEED times as fast: timers, clocks and requestAnimationFrame by the script below, CSS and Web Animations by the browser,
# and the tests' own pauses are shortened alike. Every animation still runs to its end, in the same order. Tests need nothing
# for it: it is built into every page they open. KQ_SPEED=1 = real time. Real time stays where the clock is not the app's:
# the undo bar (5 s to tap it: a busy machine was too slow for a shortened one, which made fuzz_games fail; it waits
# SNACK_MS here, `window.__snackFast = true` lets it go in time) and the limit for opening the database (except ?hang=).
# Tests that look at a moment that passes by itself (the draw, the race, the big number of the countdown) play it in real time:
# `await at_speed(pg, 1)` before it, `await at_speed(pg)` after it. SPEEDS: sound in real time as a whole (exact times on the
# audio clock, which cannot be sped up), the random games faster (the rules and points count there, not the looks).
SPEEDS = {'sound': 1, 'fuzz_games': 32}
_script = pathlib.Path(sys.argv[0]).stem; NAME = _script.removeprefix('test_')
SPEED = 1.0 if _script == NAME else min(float(os.environ.get('KQ_SPEED') or SPEEDS.get(NAME, 16)), SPEEDS.get(NAME, 16))
SNACK_MS = 20000
FAST_JS = '''(() => { let K = %s, p0 = performance.now(), n0 = p0, d0 = Date.now(), m0 = p0; const rn = performance.now.bind(performance);
  performance.now = () => n0 + (rn() - p0) * K; Date.now = () => Math.round(d0 + performance.now() - m0);
  window.__speed = k => { const now = performance.now(); p0 = rn(); n0 = now; K = k; };   // goes on from the same time
  const st = window.setTimeout.bind(window), si = window.setInterval.bind(window);
  const real = (f, ms) => typeof f !== 'function' ? 0 : f.name === 'hideSnack' ? (window.__snackMs = ms, window.__snackFast ? 0 : %d)
    : ms >= 1000 && !location.search.includes('hang=') && String(f).includes("new Error('timeout')") ? ms : 0;
  window.setTimeout = (f, ms, ...a) => st(f, real(f, ms) || (ms || 0) / K, ...a);
  window.setInterval = (f, ms, ...a) => si(f, (ms || 0) / K, ...a);
  window.__brakes = new Set(); document.addEventListener('animationstart', ev => { const t = ev.target;   // for CALM_JS: also moments that are over before the app is calm
    if (t.ownerSVGElement && t.getAnimations().some(a => a.animationName === ev.animationName && a.effect.getComputedTiming().iterations === Infinity)) window.__brakes.add('endless inside a drawing: ' + ev.animationName + ' @' + (t.id || t.getAttribute('class') || t.tagName)); }, true);
  const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = f => raf(() => f(performance.now())); })()''' % (SPEED, SNACK_MS)

WAIT_JS = '''ms => new Promise(done => setTimeout(() => { const end = setTimeout(done, 8000);   // 8000: a page in the background draws nothing
  requestAnimationFrame(() => requestAnimationFrame(() => { clearTimeout(end); setTimeout(done, 0); })); }, ms))'''

async def _speed_up(pg):
    # the browser keeps the rate over reloads and new addresses in this page
    pg._kq_cdp = await pg.context.new_cdp_session(pg)
    await pg._kq_cdp.send('Animation.enable'); await pg._kq_cdp.send('Animation.setPlaybackRate', {'playbackRate': SPEED})

async def at_speed(pg, k=None):
    """From now on the page's clock runs k times as fast (none given: as usual); not faster than usual. A reload brings back the usual one."""
    if SPEED == 1: return
    k = min(k or SPEED, SPEED)
    await pg.evaluate('k => window.__speed(k)', k); await pg._kq_cdp.send('Animation.setPlaybackRate', {'playbackRate': k})

def _install_speed():
    new_context, ctx_page, br_page, pause = Browser.new_context, BrowserContext.new_page, Browser.new_page, Page.wait_for_timeout
    async def context(self, **kw):
        ctx = await new_context(self, **kw)
        if kw.get('java_script_enabled') is not False: await ctx.add_init_script(FAST_JS)
        else: ctx._kq_no_js = True
        return ctx
    async def page(self):
        pg = await ctx_page(self); await _speed_up(pg); return pg
    async def page_alone(self, **kw):
        pg = await br_page(self, **kw); await pg.add_init_script(FAST_JS); await _speed_up(pg); return pg
    async def wait(self, ms):
        # The page itself waits, on its own clock, and then for two pictures: whatever the app had planned within this time has
        # run and is drawn, also on a busy machine (a pause measured outside was too short there: 4 of 5 runs needed a retry).
        if getattr(self.context, '_kq_no_js', False): return await pause(self, ms)
        try: await self.evaluate(WAIT_JS, ms)
        except Error: await pause(self, ms / SPEED)   # the page was left meanwhile
    Browser.new_context, BrowserContext.new_page, Browser.new_page, Page.wait_for_timeout = context, page, page_alone, wait
if SPEED != 1: _install_speed()

def part(items):
    """The share of this process when run.py splits a long test (KQ_PART=1/2: every second item from the first), else all."""
    k, n = (int(x) for x in (os.environ.get('KQ_PART') or '1/1').split('/'))
    return list(items)[k - 1::n]

# Pictures (shots/) only when someone will look at them: single tests make them, the run of all tests does not (KQ_SHOTS=0).
if os.environ.get('KQ_SHOTS') == '0':
    from playwright.async_api import Locator
    def _no_file(cls):
        shot = cls.screenshot
        async def screenshot(self, **kw):
            if NAME == 'light_only' or 'path' not in kw: return await shot(self, **kw)   # measures the brightness of the picture
        cls.screenshot = screenshot
    _no_file(Page); _no_file(Locator)

def check(errors, label, ok, *info):
    """Prints one expectation and records it as an error when it fails, so the test ends with a non-empty error list."""
    print(('ok    ' if ok else 'FAIL  ') + label + ('  ' + ' '.join(str(x) for x in info) if info else ''))
    if not ok: errors.append(('check', label) + info)

# Reads the frame of a played tile (four edge strips in --back) as coloured runs per edge, in px along the edge
# (top: left to right, right: top to bottom, bottom: right to left, left: bottom to top), plus the px per team colour.
FRAME_JS = '''(el) => { const bg = el.style.getPropertyValue('--back'), w = el.offsetWidth, h = el.offsetHeight, edges = {}, total = {};
  for (const m of bg.matchAll(/linear-gradient\\((to \\w+),(.*?)\\) (top|right|bottom|left) \\//g)) {
    const len = m[3] === 'top' || m[3] === 'bottom' ? w : h, stops = m[2].split(/,(?![^(]*\\))/).map(x => x.trim().match(/^(.*) ([\\d.]+)%$/)).map(x => [x[1], +x[2] * len / 100]);
    const runs = []; for (let i = 0; i + 1 < stops.length; i++) if (stops[i][0] !== 'transparent' && stops[i][0] === stops[i + 1][0] && stops[i + 1][1] > stops[i][1]) runs.push([stops[i][0], stops[i][1], stops[i + 1][1]]);
    edges[m[3]] = runs; runs.forEach(r => total[r[0]] = (total[r[0]] || 0) + r[2] - r[1]); }
  return { w, h, rad: parseFloat(getComputedStyle(el).borderTopLeftRadius), edges, total }; }'''

# D6 (Etappe 4, Dec 2026): wait for the app instead of fixed times. __cq.idle() is true when the screen is calm: nothing
# scheduled in the flow (messages after an award, roulette, podium, joker and power-up moments), no flying points, no
# finite animation running. Waiting for it is as fast as the app on a quiet machine and still right on a busy one.
# Calm for 100 ms and three pictures on end, so a callback that runs right after an animation (e.g. the next step) is not missed.
IDLE_JS = '''(() => { const t = performance.now(); if (!(window.__cq && __cq.idle())) { window.__calm = 0; return false; }
  if (!window.__calm) { window.__calm = t; window.__calmN = 0; } return ++window.__calmN > 3 && t - window.__calm >= 100; })()'''
# Every calm screen is also checked for animations that make the iPad draw for nothing (Dec 2026, docs/design.md "Flüssig und sparsam"):
# ended ones that hold their element ("both"/"forwards"), endless ones behind an open layer, endless ones on parts inside an <svg>.
# A find is a FAIL line, which makes run.py count the test as failed. Exceptions, by name of the animation, with the reason:
CALM_OK = ['snackbar',       # the line of the undo bar: the bar stays longer in tests than its 5 s (SNACK_MS)
           'piece-flight']   # confetti: each piece is removed right after its flight
CALM_JS = '''ok => { const out = new Set(window.__brakes || []), covered = getComputedStyle(document.getElementById('app')).filter.includes('blur');
  if (window.__brakes) window.__brakes.clear();
  for (const a of document.getAnimations()) { const t = a.effect && a.effect.target; if (!t || !t.isConnected || ok.includes(a.animationName)) continue;
    const n = (a.animationName || 'script') + ' @' + (t.id || t.getAttribute('class') || t.tagName) + (a.effect.pseudoElement || ''), endless = a.effect.getComputedTiming().iterations === Infinity;
    if (a.playState === 'finished') out.add('ended but holds its element: ' + n);
    if (endless && t.ownerSVGElement) out.add('endless inside a drawing: ' + n);
    if (endless && covered && t.closest('#app')) out.add('endless behind an open layer: ' + n); }
  return [...out]; }'''
_brakes = set()
async def idle(pg, timeout=30000):
    await pg.evaluate('window.__calm = 0')
    await pg.wait_for_function(IDLE_JS, timeout=timeout)
    for x in await pg.evaluate(CALM_JS, CALM_OK):
        if x not in _brakes: _brakes.add(x); print('FAIL  screen at rest: ' + x)

async def start_game(pg):
    """Waits for the app, starts the game if it is not running and waits until "who starts?" is over."""
    await pg.wait_for_function('document.body.classList.contains("ready")', timeout=30000)
    if await pg.evaluate("window.__cq && !__cq.game.started && (__cq.startGame(), true)"):
        await pg.wait_for_function('!document.querySelector("#board .startcard")', timeout=30000)
        await idle(pg)

async def open_tile(pg, tile, calm=True, timeout=30000):
    """Taps a field and waits until its question card is open (a joker plays its moment first, it is not tapped away:
    tapping it while it closes by itself made tests fail under load). calm: also until everything else is over (messages
    and power-up moments of the last answer); False for quick play, where the next answer cuts those short anyway."""
    await tile.click()
    await pg.wait_for_function('!!document.querySelector("#quizOverlay.active")', timeout=timeout)
    if calm: await idle(pg, timeout)

async def reveal(pg):
    """"Antwort zeigen". With one team on turn, multiple choice and true/false start with the options to tap only (the button
    comes after a wrong tap); there the button is pressed in code, like the Space key does it."""
    if await pg.locator('#revealBtn:visible').count(): await pg.click('#revealBtn')
    else: await pg.evaluate("document.getElementById('revealBtn').click()")
