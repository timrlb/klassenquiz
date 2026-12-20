"""Shared settings for the browser tests. Screenshots go to shots/ (not committed)."""
import os, pathlib, re
ROOT = pathlib.Path(__file__).resolve().parent.parent
URL = os.environ.get('KQ_URL', 'http://localhost:8765/index.html')
SHOTS = str(ROOT / 'shots') + '/'
os.makedirs(SHOTS, exist_ok=True)
# System Chrome if present, then the Chromium of a cloud container, otherwise Playwright's bundled Chromium.
# The current version of the sample quizzes (meta.seed): a device with it gets no samples added on start.
SEED_VERSION = int(re.search(r'const SEED_VERSION = (\d+);', (ROOT / 'src' / 'app' / '04-model.js').read_text(encoding='utf-8')).group(1))
CHROME = os.environ.get('KQ_CHROME') or next((p for p in ('/usr/bin/google-chrome', '/opt/pw-browsers/chromium') if os.path.exists(p)), None)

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
# Calm for 100 ms on end, so a callback that runs right after an animation (e.g. the next step) is not missed.
IDLE_JS = '''(() => { const t = performance.now(); if (!(window.__cq && __cq.idle())) { window.__calm = 0; return false; }
  window.__calm = window.__calm || t; return t - window.__calm >= 100; })()'''
async def idle(pg, timeout=30000):
    await pg.evaluate('window.__calm = 0')
    await pg.wait_for_function(IDLE_JS, timeout=timeout)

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
