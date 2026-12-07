"""Shared settings for the browser tests. Screenshots go to shots/ (not committed)."""
import os, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
URL = os.environ.get('KQ_URL', 'http://localhost:8765/index.html')
SHOTS = str(ROOT / 'shots') + '/'
os.makedirs(SHOTS, exist_ok=True)
# System Chrome if present, otherwise Playwright's bundled Chromium.
CHROME = os.environ.get('KQ_CHROME') or ('/usr/bin/google-chrome' if os.path.exists('/usr/bin/google-chrome') else None)
