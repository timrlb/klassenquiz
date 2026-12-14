"""Fetches the bundled libraries from npm and writes them to src/vendor/ (run again only to update a version):
- KaTeX with mhchem: formulas \\( ... \\) and chemistry \\ce{...}; katex.css carries the KaTeX fonts inline (WOFF2)
- SmilesDrawer: structural formulas from SMILES (\\smiles{...})
- highlight.js core with a few school languages: syntax colours in ```code``` blocks
- JetBrains Mono 400/700 (Latin): font for program code ("KQ Mono")
- MathLive: visual formula editor with an on-screen keyboard (editor only; uses the KaTeX fonts above, no sounds)
- abcjs: sheet music from ABC notation (```abc blocks), drawing only, no sound
All MIT/BSD/OFL licensed; see src/vendor/README.md. build.py puts them into index.html."""
import base64, pathlib, re, subprocess, tarfile, tempfile
root = pathlib.Path(__file__).resolve().parent.parent
out = root / 'src' / 'vendor'
PKGS = {'katex': '0.19.1', 'smiles-drawer': '2.4.2', '@highlightjs/cdn-assets': '11.12.0', '@fontsource/jetbrains-mono': '5.3.1', 'mathlive': '0.111.4', 'abcjs': '6.7.3'}
HL_LANGS = ['python', 'java', 'javascript', 'xml', 'css', 'sql', 'c', 'cpp', 'csharp', 'php']

def fetch(tmp):
    dirs = {}
    for name, ver in PKGS.items():
        res = subprocess.run(['npm', 'pack', name + '@' + ver, '--pack-destination', str(tmp)], capture_output=True, text=True, check=True)
        tgz = tmp / res.stdout.strip().splitlines()[-1]
        d = tmp / re.sub(r'\W', '_', name); d.mkdir()
        with tarfile.open(tgz) as t: t.extractall(d, filter='data')
        dirs[name] = d / 'package'
    return dirs

def main():
    out.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        p = fetch(pathlib.Path(tmp))
        kx = p['katex'] / 'dist'
        # KaTeX fonts inline, WOFF2 only (every browser the app supports reads it).
        css = (kx / 'katex.min.css').read_text(encoding='utf-8')
        def font(m):
            data = base64.b64encode((kx / m.group(1)).read_bytes()).decode()
            return 'src:url(data:font/woff2;base64,' + data + ') format("woff2")'
        css, n = re.subn(r'src:url\((fonts/[^)]+\.woff2)\) format\("woff2"\)(?:,url\([^)]+\) format\("[a-z]+"\))*', font, css)
        assert n >= 20 and 'fonts/' not in css, n
        (out / 'katex.css').write_text(css + '\n', encoding='utf-8')
        (out / 'katex.js').write_text((kx / 'katex.min.js').read_text(encoding='utf-8') + '\n' + (kx / 'contrib' / 'mhchem.min.js').read_text(encoding='utf-8') + '\n', encoding='utf-8')
        sd = (p['smiles-drawer'] / 'dist' / 'smiles-drawer.min.js').read_text(encoding='utf-8')
        (out / 'smiles-drawer.js').write_text(re.sub(r'\n//# sourceMappingURL=\S+\s*$', '\n', sd), encoding='utf-8')
        # highlight.js: the ES core as a global (like the CDN build), plus the language files that register themselves.
        hl = p['@highlightjs/cdn-assets']
        core = (hl / 'es' / 'core.min.js').read_text(encoding='utf-8')
        core, n = re.subn(r'export\s*\{\s*(\w+)\s+as\s+default\s*\}\s*;?\s*$', r'var hljs=\1;self.hljs=hljs;', core.rstrip())
        assert n == 1
        langs = [(hl / 'languages' / (l + '.min.js')).read_text(encoding='utf-8') for l in HL_LANGS]
        (out / 'highlight.js').write_text('(function(){' + core + '\n' + '\n'.join(langs) + '\n})();\n', encoding='utf-8')
        fm = p['@fontsource/jetbrains-mono'] / 'files'
        faces = ''.join('@font-face{font-family:"KQ Mono";font-style:normal;font-weight:%d;font-display:swap;src:url(data:font/woff2;base64,%s) format("woff2")}\n'
                        % (w, base64.b64encode((fm / ('jetbrains-mono-latin-%d-normal.woff2' % w)).read_bytes()).decode()) for w in (400, 700))
        (out / 'mono.css').write_text(faces, encoding='utf-8')
        # MathLive (UMD build, sets globalThis.MathLive and defines <math-field>); fonts and sounds are not loaded (see 13b-fxedit.js).
        ml = (p['mathlive'] / 'mathlive.min.js').read_text(encoding='utf-8')
        # It guesses its own file location from a stack trace for relative asset paths; inline in index.html (and as a file://)
        # that only logs an error. The app loads no assets through it, so the guess is skipped.
        ml, n = re.subn(r'(\.currentScript\)==null\?void 0:\w+\.src\)\|\|)\w+\(\)', r'\1""', ml)
        assert n == 1, 'MathLive: location guess not found'
        (out / 'mathlive.js').write_text(re.sub(r'\n//# sourceMappingURL=\S+\s*$', '\n', ml), encoding='utf-8')
        # abcjs (UMD build, sets window.ABCJS); only renderAbc is used.
        ab = (p['abcjs'] / 'dist' / 'abcjs-basic-min.js').read_text(encoding='utf-8')
        # its UMD wrapper attaches to `this`, which inside VENDOR.abcjs() is the VENDOR object: attach to self instead
        ab, n = re.subn(r'^(.*?e\.ABCJS=t\(\)\}\()this,', r'\1self,', ab, count=1, flags=re.S)
        assert n == 1, 'abcjs: UMD wrapper not found'
        (out / 'abcjs.js').write_text(re.sub(r'\n//# sourceMappingURL=\S+\s*$', '\n', ab), encoding='utf-8')
    for f in sorted(out.glob('*.*')):
        if f.suffix in ('.js', '.css'): assert '</script' not in f.read_text(encoding='utf-8').lower(), f
        print(f.name, f.stat().st_size)

if __name__ == '__main__':
    main()
