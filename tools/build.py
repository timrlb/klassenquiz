"""Builds the single-file app -> index.html in the repository root (served as is by GitHub Pages):
src/template.html with fonts.css + style.css as CSS, and as JS: i18n.js, the default quizzes (src/quizzes)
and the app logic from src/app/*.js (in file name order, wrapped in one strict-mode function)."""
import json, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
src = root / 'src'
tpl = (src / 'template.html').read_text(encoding='utf-8')
css = (src / 'fonts.css').read_text(encoding='utf-8') + (src / 'style.css').read_text(encoding='utf-8')
# Quizzes that every new installation starts with (src/quizzes, in this order).
DEFAULTS = ['deutsch-6', 'englisch-7', 'franzoesisch-8', 'spanisch-9', 'englisch-k2']
defaults = [json.loads((src / 'quizzes' / (n + '.json')).read_text(encoding='utf-8')) for n in DEFAULTS]
sample = 'const DEFAULT_QUIZZES = ' + json.dumps(defaults, ensure_ascii=False, separators=(',', ':')) + ';'
# The app logic is split into src/app/NN-name.js; all parts share one scope, like a single file.
parts = sorted((src / 'app').glob('*.js'))
app = "'use strict';\n(function () {\n" + ''.join(p.read_text(encoding='utf-8') for p in parts) + '})();\n'
js = '\n'.join([(src / 'i18n.js').read_text(encoding='utf-8'), sample, app])
assert '</script' not in js.lower(), 'script end tag inside JS'
out = tpl.replace('/*__CSS__*/', css).replace('/*__JS__*/', js)
(root / 'index.html').write_text(out, encoding='utf-8')
print('built index.html,', len(out), 'bytes')
