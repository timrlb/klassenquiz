"""Turns the numbers of perf_profile.py and perf_effects.py into one page to look at (flame graph, course of the game, effects).

   python3 tests/perf_report.py                              shots/perf/run.json + effects.json -> shots/perf/report.html
   python3 tests/perf_report.py run.json effects.json out.html [findings.html ["headline"]]     findings: own text, placed after the course of the game"""
import json, pathlib, sys
from _common import SHOTS
a = sys.argv[1:] + [None] * 5
run = json.loads(pathlib.Path(a[0] or SHOTS + 'perf/run.json').read_text(encoding='utf-8'))
f = pathlib.Path(a[1] or SHOTS + 'perf/effects.json'); fx = json.loads(f.read_text(encoding='utf-8')) if f.exists() else []
mem = pathlib.Path(str(a[0] or SHOTS + 'perf/run.json') + '.mem')      # from the run without recording, if there is one
if mem.exists(): run['mem'] = [m for m in json.loads(mem.read_text()) if m[0] <= run['seconds']]
NAMES = [('start', 'App starten'), ('roulette', 'Wer beginnt?'), ('board', 'Spielbrett'), ('question', 'Frage offen'), ('last5', 'Letzte 5 Sekunden'), ('answer', 'Antwortseite'),
         ('joker', 'Joker'), ('powerup', 'Power-Up-Auftritt'), ('finale', 'Endspurt-Auftritt'), ('race', 'Punkte-Rennen'), ('podium', 'Siegerehrung')]

def tree():
    root = []
    for key, name in NAMES:
        s = run['scenes'].get(key)
        if not s: continue
        def js(t, own):
            kids = sorted(([k, round(v['ms'], 1), 'js', js(v, k)] for k, v in t.items() if k != 'ms'), key=lambda x: -x[1])
            return [k for k in kids if k[1] >= 0.5]
        code = js(run['js'].get(key, {}), ''); ms = sum(k[1] for k in code); g = lambda n: s.get('main|' + n, 0)
        main = [['JavaScript', ms, 'js', code], ['Stil und Layout', g('Stil') + g('Layout'), 'layout', [['Stil berechnen', g('Stil'), 'layout', []], ['Layout berechnen', g('Layout'), 'layout', []]]],
                ['Malen vorbereiten', g('Malen vorbereiten'), 'paint', []], ['Speicher aufräumen', g('Speicher aufräumen'), 'rest', []],
                ['Übriges im Browser', g('Sonstiges') + g('Seite lesen') + max(0, g('Programm') - ms), 'rest', []]]
        kids = [['Zeichnen (Grafik)', s.get('draw', 0), 'draw', []], ['Hauptfaden', sum(k[1] for k in main), 'main', sorted((k for k in main if k[1] > 0), key=lambda x: -x[1])],
                ['Ebenen zusammensetzen', s.get('compositor', 0), 'paint', []], ['Kacheln malen', s.get('raster', 0), 'paint', []], ['Ton', s.get('audio', 0), 'rest', []]]
        kids = sorted((k for k in kids if k[1] > 0), key=lambda x: -x[1])
        root.append([name, sum(k[1] for k in kids), 'scene', kids])
    return ['Ganzes Spiel', sum(k[1] for k in root), 'scene', root]

rows = ''.join('<tr><td>%s%s</td><td>%s</td><td>%s</td></tr>' % (x['scene'] if not x['off'] else '', '– ' + x['off'] if x['off'] else '', ('%.0f' % x['fps']), '%d %%' % (x['draw'] / 10)) for x in fx)
effects = '<section><h2>Effekte einzeln</h2><p class="mut">Jede Szene 5 Sekunden ohne Berührung: Bilder pro Sekunde und Zeichenlast, dann mit einem Effekt weniger.</p><table><thead><tr><th>Szene</th><th>Bilder/s</th><th>Zeichnen</th></tr></thead><tbody>' + rows + '</tbody></table></section>' if fx else ''

data = dict(tree=tree(), names=dict(NAMES), spans=run['spans'], line=run['line'], mem=run['mem'], seconds=run['seconds'],
            table=[[n, s['times'], s['seconds'], sum(v for k, v in s.items() if k.startswith('main|')) / s['seconds'] / 10, s.get('draw', 0) / s['seconds'] / 10, s.get('frames', 0) / s['seconds']] for k, n in NAMES for s in [run['scenes'].get(k)] if s])
tot, share = data['tree'][1], lambda c: 100 * sum(k[1] for s in data['tree'][3] for k in s[3] if k[2] == c) / data['tree'][1]
code = sum(k[1] for s in data['tree'][3] for m in s[3] if m[2] == 'main' for k in m[3] if k[2] == 'js')
LEAD = '%d Minuten Spiel: %d %% der Rechenzeit gehen ins Zeichnen, %s %% ins eigene JavaScript. Gemessen auf einem Testrechner ohne Grafikchip, das iPad zeichnet deutlich schneller.' % (round(run['seconds'] / 60), round(share('draw')), ('%.1f' % (100 * code / tot)).replace('.', ','))
html = (pathlib.Path(__file__).parent / 'perf_report.html').read_text(encoding='utf-8')
html = html.replace('<!--HEAD-->', a[4] or 'Spieldurchlauf als Flamegraph').replace('<!--FINDINGS-->', pathlib.Path(a[3]).read_text(encoding='utf-8') if a[3] else '').replace('id="lead">', 'id="lead">' + LEAD).replace('<!--EFFECTS-->', effects).replace('/*DATA*/null', json.dumps(data, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/'))
out = pathlib.Path(a[2] or SHOTS + 'perf/report.html'); out.write_text(html, encoding='utf-8'); print('built', out, len(html))
