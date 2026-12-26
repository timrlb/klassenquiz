# Aufbau

Teil der Arbeitsanleitung (Kern: `CLAUDE.md`). Lesen, wenn unklar ist, wo etwas hingehört, oder wenn eine neue Datei dazukommt.

| Pfad | Inhalt |
|---|---|
| `src/template.html` | HTML-Gerüst mit Platzhaltern `/*__CSS__*/` und `/*__JS__*/` |
| `src/style/*.css` | gesamtes Design, nach Themen aufgeteilt (`01-base` … `16-question-editor`), von `build.py` in Namensreihenfolge aneinandergehängt (Reihenfolge zählt) |
| `src/fonts.css` | eingebettete Schriften (generiert von `tools/fonts.py`, nicht von Hand ändern) |
| `src/vendor/` | gebündelte Bibliotheken für Formeln, Strukturformeln und Code (KaTeX + mhchem mit Schriften, SmilesDrawer, highlight.js, MathLive für den Formel-Editor, abcjs für Noten, Codeschrift JetBrains Mono); generiert von `tools/vendor.py` (feste npm-Versionen, Liste in `src/vendor/README.md`), nicht von Hand ändern |
| `src/i18n.js` | alle Texte, Schlüssel alphabetisch: Spieltexte in de/en/fr/es, Menütexte nur de |
| `src/app/*.js` | gesamte Logik, nach Themen aufgeteilt (`01-core` … `14-boot`). `build.py` hängt die Dateien in Namensreihenfolge aneinander und legt **eine** Funktion darum: alle Teile teilen sich einen Gültigkeitsbereich, Reihenfolge zählt (z. B. `boot()` zuletzt). Neue Datei = neue Nummer oder Buchstaben-Zusatz (`08b-powerups.js`), damit nichts umnummeriert wird. **Regel-Kern** (Etappe 3): `04a-modes.js` (Modus-Tabelle `MODES`), `04b-rules.js` (Punkte, Joker, Züge, Runden, uneinholbar, Antwort verbuchen), `04c-rules-powerups.js` (Power-Ups), `04e-rules-answer.js` (eine Antwort verbuchen und die Folgen als Ereignisliste, Etappe 4), `04f-rules-pass.js` (Weitergabe und Antwort per Optionstipp, Etappe 7), `04g-rules-live.js` (Serien, Plätze, Überholen, Etappe 8), `04h-rules-awards.js` (Punkte-Rennen und Auszeichnungen, Etappe 8) sind reine Funktionen ohne Bildschirm; `04d-rules-bind.js` verbindet sie mit dem offenen Quiz. **Ablaufplan** `06b-flow.js` (Etappe 4): alle zeitversetzten Abläufe im Spiel über `Flow`, alle Ebenen über dem Brett in `LAYERS` (siehe `docs/entwicklung.md`). |
| `src/types.d.ts`, `tsconfig.json` | Datenmodell als Typen für die Typprüfung (`npm run typecheck`, kein Build-Schritt, landet nicht in `index.html`) |
| `package.json`, `package-lock.json` | nur Werkzeuge (TypeScript in fester Version), die App selbst braucht keine Pakete; `node_modules/` nicht im Repo |
| `src/quizzes/*.json` | Beispielquizze für neue Geräte (Reihenfolge in `tools/build.py`, `DEFAULTS`) |
| `index.html` | **gebaute** App, wird von Pages ausgeliefert. Nie direkt bearbeiten. |
| `src/sw.js` → `sw.js` | Service Worker für den Offline-Start, ebenfalls von `build.py` gebaut (Version = Hash der index.html, Dateiliste aus Template und Manifest). |
| `manifest.webmanifest`, `*.png` | Home-Bildschirm-App und Icons |
| `LICENSE` | MIT für den Code (Entscheidung Dez. 2026, damit Kolleginnen und Schulen die App weiterverwenden dürfen); Schriften unter OFL |
| `tools/` | `build.py`, `i18n.js`, `check_i18n.js`, `check_css.js`, `fonts.py`, `icons.py` + `icon.svg`, `vendor.py` |
| `docs/` | Einzelheiten der Arbeitsanleitung nach Thema (Liste in `CLAUDE.md`) |
| `.github/workflows/pages.yml` | Prüflauf: bauen, Texte, Tests; nur bei Grün auf GitHub Pages (siehe `docs/entwicklung.md`) |
| `tests/` | Browser-Tests (Playwright) mit echten Prüfungen (`check()` aus `_common.py`), Start mit `tests/run.py`; sie warten auf Zustände (`idle`, `open_tile`, `start_game` aus `_common.py`), nicht auf feste Zeiten; `tests/rules/*.test.js` schnelle Regel-Tests mit Node ohne Browser (auch Power-Up-Simulation und Tausende Zufallsspiele); Hilfsskript `style_snapshot.py` (CSS-Vergleich) |

## Seltene Befehle

```bash
python3 tools/vendor.py                     # Bibliotheken neu von npm holen (nur zum Aktualisieren, Versionen in der Datei)
PU_SIM=1 npm run test:rules                 # Regel-Tests und dazu die Power-Up-Tabelle ausgeben
```

Bei geänderten Icons oder Manifest `?v=N` in `src/template.html` und `manifest.webmanifest` hochzählen.

## Offene Themen

- **App-Name** noch offen, vorerst „Klassenquiz“ (eine Konstante `APP_NAME` plus Manifest). Wunsch: griffig, ohne Übersetzung in jede Sprache. Verworfen: Qlasse (klingt im Satz merkwürdig), Qlash (Esport-Marke), Quizlieb (zu niedlich), Kletti/Qlettgau (Klett-Assoziation). Diskutiert: Quizzly (US-Marke existiert; Idee: Grizzly als Maskottchen).
