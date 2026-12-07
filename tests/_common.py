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
