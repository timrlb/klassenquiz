"""Shared settings for the browser tests. Screenshots go to shots/ (not committed)."""
import os, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
URL = os.environ.get('KQ_URL', 'http://localhost:8765/index.html')
SHOTS = str(ROOT / 'shots') + '/'
os.makedirs(SHOTS, exist_ok=True)
# System Chrome if present, then the Chromium of a cloud container, otherwise Playwright's bundled Chromium.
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
