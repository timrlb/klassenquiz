"""Builds the single-file app -> index.html in the repository root (served as is by GitHub Pages), plus sw.js:
src/template.html with fonts.css + the design from src/style/*.css (in file name order) as CSS, and as JS: i18n.js, the default quizzes (src/quizzes)
the libraries in src/vendor and the app logic from src/app/*.js (in file name order, wrapped in one strict-mode function)."""
import hashlib, json, pathlib, re
root = pathlib.Path(__file__).resolve().parent.parent
src = root / 'src'
tpl = (src / 'template.html').read_text(encoding='utf-8')
vendor = src / 'vendor'  # libraries from tools/vendor.py (formulas, structures, code)
# The design is split into src/style/NN-name.css; the order counts (later rules win), like one file.
css = ''.join(f.read_text(encoding='utf-8') for f in [src / 'fonts.css', vendor / 'mono.css', vendor / 'katex.css'] + sorted((src / 'style').glob('*.css')))
# Quizzes that every new installation starts with (src/quizzes, in this order).
DEFAULTS = ['deutsch-6', 'englisch-7', 'franzoesisch-8', 'spanisch-9', 'englisch-k2', 'xxl-weihnachten']
defaults = [json.loads((src / 'quizzes' / (n + '.json')).read_text(encoding='utf-8')) for n in DEFAULTS]
sample = 'const DEFAULT_QUIZZES = ' + json.dumps(defaults, ensure_ascii=False, separators=(',', ':')) + ';'
# The app logic is split into src/app/NN-name.js; all parts share one scope, like a single file.
parts = sorted((src / 'app').glob('*.js'))
app = "'use strict';\n(function () {\n" + ''.join(p.read_text(encoding='utf-8') for p in parts) + '})();\n'
# Libraries load on first use (VENDOR.katex() etc.), so a quiz without formulas or code starts as fast as before.
lib = 'const VENDOR = {\n' + ',\n'.join('  %s: function () {\n%s}' % (k, (vendor / f).read_text(encoding='utf-8')) for k, f in
                                     [('katex', 'katex.js'), ('smiles', 'smiles-drawer.js'), ('hljs', 'highlight.js'), ('mathlive', 'mathlive.js'), ('abcjs', 'abcjs.js')]) + '\n};'
js = '\n'.join([(src / 'i18n.js').read_text(encoding='utf-8'), sample, lib, app])
assert '</script' not in js.lower(), 'script end tag inside JS'
out = tpl.replace('/*__CSS__*/', css).replace('/*__JS__*/', js)
(root / 'index.html').write_text(out, encoding='utf-8')
# Service worker for offline starts: caches the page, manifest and icons. Its version follows index.html,
# so every new build replaces the saved copy. Quizzes and games are not affected (they live in IndexedDB).
manifest = json.loads((root / 'manifest.webmanifest').read_text(encoding='utf-8'))
assets = ['./'] + re.findall(r'<link rel="(?:apple-touch-icon|manifest)" href="([^"]+)"', tpl) + [i['src'] for i in manifest.get('icons', [])]
assets = list(dict.fromkeys(assets))
assert all((root / a.split('?')[0]).exists() for a in assets[1:]), assets
sw = (src / 'sw.js').read_text(encoding='utf-8')
sw = sw.replace('/*__VERSION__*/', hashlib.sha256(out.encode('utf-8')).hexdigest()[:12]).replace('/*__ASSETS__*/', json.dumps(assets))
(root / 'sw.js').write_text(sw, encoding='utf-8')
print('built index.html,', len(out), 'characters; sw.js caches', ', '.join(assets))
