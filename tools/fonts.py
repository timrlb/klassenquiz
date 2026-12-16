"""Builds src/fonts.css with the two embedded fonts (base64 WOFF2, so the app stays one offline file; needs fontTools and brotli):
- "KQ Num":  Montserrat Black, digits and score symbols only, without tabular figures (slim 1 everywhere).
             Copyright 2011 The Montserrat Project Authors, SIL Open Font License 1.1.
- "KQ Text": Inter 400/700/800/900 (CSS weights in between use the next heavier face), Latin + Latin-1 + Latin Extended-A + punctuation,
             plus the characters of the "Zeichen" palette in the editor (Greek, phonetic alphabet, macrons, math signs, super-/subscripts).
             Copyright 2016 The Inter Project Authors, SIL Open Font License 1.1.
Licence: https://openfontlicense.org"""
import base64, io, pathlib
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from fontTools import subset
root = pathlib.Path(__file__).resolve().parent.parent

def woff(font, unicodes, features):
    o = subset.Options(); o.flavor = 'woff2'; o.layout_features = features; o.hinting = False
    o.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]; o.notdef_outline = True
    s = subset.Subsetter(o); s.populate(unicodes=unicodes); s.subset(font); font.flavor = 'woff2'
    b = io.BytesIO(); font.save(b); return base64.b64encode(b.getvalue()).decode()

def face(family, data, weight):
    return ('@font-face{font-family:"' + family + '";src:url(data:font/woff2;base64,' + data + ') format("woff2");'
            'font-weight:' + weight + ';font-style:normal;font-display:block}')

MONT = pathlib.Path('/usr/share/fonts/truetype/google-fonts/ofl/montserrat/Montserrat[wght].ttf')
if MONT.exists():
    num = instancer.instantiateVariableFont(TTFont(str(MONT)), {'wght': 900})
    num_face = face('KQ Num', woff(num, [ord(c) for c in '0123456789+-−–×·., '], ['kern']), '100 1000')
else:  # Montserrat not installed: keep the digits face that is already embedded
    num_face = next(l for l in (root / 'src' / 'fonts.css').read_text(encoding='utf-8').splitlines() if l.startswith('@font-face{font-family:"KQ Num"'))
out = ['/* Score digits: Montserrat Black, subset without tabular figures. Copyright 2011 The Montserrat Project Authors,\n'
       '   SIL Open Font License 1.1, https://openfontlicense.org */',
       num_face,
       '/* Text: Inter (subset: Latin, Latin-1, Latin Extended-A, punctuation, Greek, phonetic and math signs). Copyright 2016 The Inter Project Authors,\n'
       '   SIL Open Font License 1.1, https://openfontlicense.org. Embedded so texts break and fit the same way on every device. */']
uni = (list(range(0x20, 0x7f)) + list(range(0xa0, 0x180)) + list(range(0x2010, 0x2028)) + list(range(0x2030, 0x203b))
       + [0x20ac, 0x2122, 0x2190, 0x2191, 0x2192, 0x2193, 0x2212, 0x2605, 0x2713])
# Characters offered by the "Zeichen" palette of the formula editor (src/app/13b*.js); those Inter lacks come from the system font.
uni += [ord(c) for c in ('αβγδεζηθικλμνξοπρστυφχψωΑΒΓΔΕΖΗΘΙΚΛΜΝΞΟΠΡΣΤΥΦΧΨΩ'
                         'əʊʌæɑɒɔɜʃʒðŋɡɹʔːˈˌɛœøɐçʎɲɾ' 'ǎǐǒǔȳ'
                         '≈≠≤≥∞√∑∫∆∂⇒⇔↔⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻₀₁₂₃₄₅₆₇₈₉₊₋′″')]
uni = sorted(set(uni))
for w, name in [(400, 'Regular'), (700, 'Bold'), (800, 'ExtraBold'), (900, 'Black')]:
    out.append(face('KQ Text', woff(TTFont('/usr/share/fonts/opentype/inter/Inter-' + name + '.otf'), uni,
                                    ['kern', 'liga', 'calt', 'locl', 'case', 'ccmp', 'mark', 'mkmk']), str(w)))
css = '\n'.join(out) + '\n'
(root / 'src' / 'fonts.css').write_text(css, encoding='utf-8')
print('fonts.css', len(css), 'bytes')
