# Klassenquiz – Arbeitsanleitung für Claude

Team-Quiz im Stil von „Jeopardy“ für den Unterricht. Die Lehrkraft moderiert es live auf einem **iPad Pro 12,9"** (Safari, auch als Home-Bildschirm-App) per Beamer vor der Klasse.
Live: https://timrlb.github.io/klassenquiz/ (GitHub Pages aus `main`, veröffentlicht vom Prüflauf `.github/workflows/pages.yml`). Die App ist **eine einzige HTML-Datei**, läuft offline und speichert alles lokal im Browser. Dazu kommt `sw.js` (Service Worker), damit die gehostete App auch ohne Internet startet.

Diese Datei ist der **Kern**: Arbeitsweise, Aufbau, Befehle, Daten, Sprachen und die Grundregeln. Die Einzelheiten stehen nach Thema in `docs/` und werden **vor Arbeit am jeweiligen Thema gelesen**:

| Datei | Inhalt |
|---|---|
| `docs/spielregeln.md` | Spielablauf, Teams, Punkte, gespielte Felder, Joker, Spielmodus, „Alle Teams antworten“, Countdown, Töne, KI-Quiz, Lehrerschlüssel, Drucken, „Meine Quizze“ |
| `docs/power-ups.md` | Aufhol-Power-Ups: Vergabe, Wirkung je Art und Modus, Aussehen und Animation |
| `docs/formeln-editor.md` | Formeln, Chemie, Strukturformeln, Code, Noten; Editor für Laien |
| `docs/design.md` | Farben, Schriften, Kontrast, CSS-Ordnung, Symbole, Menü, Spielbrett, hell/Animationen/Hover |
| `docs/entwicklung.md` | Tests (`__cq`), Regel-Kern und Regel-Tests, Typprüfung, Offline-Start, Prüflauf auf GitHub, CSS-Dateien |
| `docs/daten.md` | Speichern, Datenmodell (meta, Quiz, Spiel, Power-Up-Felder), Export, Beispielquizze |

## Zusammenarbeit

- Antworten auf **Deutsch, in Du-Form, knapp und handyfreundlich**. Kein Nacherzählen der Arbeitsschritte, sondern: was geändert wurde und warum, plus offene Fragen.
- Klare Aufträge direkt umsetzen. Nur bei echten Zielkonflikten oder unklarer Absicht kurz nachfragen (dann mit Empfehlung).
- Design kommt in Feedback-Runden: Vorschläge begründen, Entscheidungen der Lehrkraft übernehmen und hier dokumentieren.
- Nach jeder Änderung: bauen → prüfen → testen → Screenshots ansehen → committen → pushen → Deploy prüfen → die fertige `index.html` als **`Klassenquiz.html`** an die Lehrkraft schicken.
- **Kleinigkeiten schlank** (Tim, 20.12.2026: „zig Tokens sparen“): Texte, Fragen in Beispielquizzen, KI-Auftrag u. Ä. direkt live, nur bauen, `check_i18n.js` und der passende Einzeltest; kein Testsystem, kein voller Testlauf, keine `Klassenquiz.html` schicken.
- Neue Regeln, Designentscheidungen und verworfene Ideen in die passende Datei unter `docs/` eintragen (Kern nur bei Grundsätzlichem), damit diese Datei schlank bleibt.

## Aufbau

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
| `tools/` | `build.py`, `i18n.js`, `check_i18n.js`, `fonts.py`, `icons.py` + `icon.svg`, `vendor.py` |
| `docs/` | Einzelheiten der Arbeitsanleitung nach Thema (siehe oben) |
| `.github/workflows/pages.yml` | Prüflauf: bauen, Texte, Tests; nur bei Grün auf GitHub Pages (siehe `docs/entwicklung.md`) |
| `tests/` | Browser-Tests (Playwright) mit echten Prüfungen (`check()` aus `_common.py`), Start mit `tests/run.py`; sie warten auf Zustände (`idle`, `open_tile`, `start_game` aus `_common.py`), nicht auf feste Zeiten; `tests/rules/*.test.js` schnelle Regel-Tests mit Node ohne Browser (auch Power-Up-Simulation und Tausende Zufallsspiele); Hilfsskript `style_snapshot.py` (CSS-Vergleich) |

## Befehle

```bash
python3 tools/build.py                      # src/ -> index.html
python3 tools/vendor.py                     # Bibliotheken neu von npm holen (nur zum Aktualisieren, Versionen in der Datei)
node tools/check_i18n.js                    # Spieltexte in allen 4 Sprachen, Menütexte nur de, Platzhalter gleich
node tools/i18n.js set key "de" "en" "fr" "es"   # Spieltext setzen (Plural: zweiter Schlüssel key_1)
node tools/i18n.js set key "de"              # Menütext setzen (nur Deutsch, entfernt Übersetzungen)
node tools/i18n.js del key1 key2            # Texte löschen
python3 tests/run.py                        # alle Tests parallel, eigener Server auf Port 8765
python3 tests/run.py ai_quiz joker_scoring  # nur einzelne Tests
npm ci                                      # einmal: TypeScript für die Typprüfung (feste Version)
npm run typecheck                           # Typprüfung der Dateien mit // @ts-check
npm run test:rules                          # Regel-Tests ohne Browser (ca. 5 s), PU_SIM=1 davor druckt die Power-Up-Tabelle
git push origin main                        # GitHub prüft und veröffentlicht nur bei grünem Lauf
gh api "repos/timrlb/klassenquiz/actions/runs?per_page=1" --jq '.workflow_runs[0] | [.head_sha[0:7], .status, .conclusion]'
```

- Tests brauchen Playwright (Python) und Chrome/Chromium; Einzelheiten, `window.__cq`, Offline-Start und Prüflauf in `docs/entwicklung.md`. Neue Funktionen bekommen neue Prüfungen, besonders alles rund um Punkte und gespeicherte Daten. **Neue Spielregeln gehören in den Regel-Kern (`04a`–`04c`, `04e`–`04h`) und bekommen dort einen Node-Test**; Unterschiede zwischen den Spielmodi nur als Eigenschaft in `MODES`, nie als neue Abfrage von `settings.allAnswer`. Screenshots (`shots/`, nicht im Repo) bei UI-Änderungen ansehen, Viewport 1366×1024 = iPad quer.
- Pages und Safari cachen bis ca. 10 Minuten. Bei geänderten Icons oder Manifest `?v=N` in `src/template.html` und `manifest.webmanifest` hochzählen.
- Commit-Nachrichten auf Englisch.

## Daten (Vorsicht: echte Daten auf den Geräten der Lehrkraft)

- IndexedDB `classroom-quiz`, Store `kv`, Schlüssel `meta`, `quiz:<id>`, `game:<id>`; Ausweichlösung localStorage bzw. nur Arbeitsspeicher. **Namen nie ändern.** Änderungen über `markMeta()`, `markQuiz()`, `markGame()`, `flush()` schreibt.
- `sanitizeQuiz`/`sanitizeGame` müssen **alte Formate weiter lesen**, nichts darf verloren gehen. Bei jeder Änderung am Datenmodell: neue Fixture in `tests/fixtures/`, `src/types.d.ts` anpassen.
- Alle Felder (meta, Quiz, Spiel, Power-Up-Felder, Export, Beispielquizze mit `SEED_VERSION`/`SEED_OLD_TOPICS`): `docs/daten.md`.

## Sprachen

- **Menü und alle Lehrer-Dialoge immer Deutsch**: `t()` / `tn()`.
- **Spielbildschirm in der Sprache des Quiz** (`quiz.lang`, de/en/fr/es): `tg()` / `tng()`. Elemente mit `data-game` im Template folgen der Spielsprache.
- **Spieltexte** (alles, was per `tg()`/`tng()`/`tr(sprache, …)`, `PU`-Tabelle oder `data-game` erscheint) immer in allen vier Sprachen vollständig pflegen. Französisch in Sie-Form, Spanisch in Du-Form.
- **Menütexte** (nur über `t()`/`tn()` oder Template außerhalb von `data-game`) **nur auf Deutsch** (Tim, Dez. 2026: „Beim Menü muss nur noch Deutsch gepflegt werden“; vorher 188 Menütexte unnötig in vier Sprachen). Wird ein Menütext später auch im Spiel gebraucht, bekommt er alle vier Sprachen. `check_i18n.js` teilt die Schlüssel danach ein, meldet fehlende Spieltexte und Übersetzungen reiner Menütexte als Fehler. Schlüssel, die im Code nur über eine Variable gewählt werden, stehen dort in einer Liste (Spiel bzw. Menü) und müssen bei neuen Fällen ergänzt werden.
- **Sprachwechsel mitten im Spiel** (`setGameLang`, Seite „Quiz bearbeiten“) gilt sofort: Spielbildschirm, Teamkarten (Standardnamen wie „Team 2“ → „Equipo 2“, eigene Namen bleiben), Power-Up-Badges und die Rückgängig-Leiste werden neu gezeichnet, eine noch sichtbare Meldung verschwindet; Punkte und Spielstand bleiben. Wer Text im DOM zwischenspeichert (z. B. Badge über `dataset.key`), nimmt `gameLang()` in den Schlüssel (Fehler Dez. 2026: Badges blieben in der alten Sprache). `tests/test_game_language.py` prüft das.


## Grundregeln (Kurzfassung, Einzelheiten in `docs/`)

- **Punktwertung muss fehlerfrei sein**; gespeicherte Quizze und Spielstände dürfen nie verloren gehen (siehe „Daten“).
- **Zielgerät** iPad Pro 12,9" quer (1366×1024) als Home-Bildschirm-App per Beamer; schmale Breiten (≤ 640 px) mitprüfen. iOS-Eigenheiten zuerst bedenken.
- **Look:** moderner Game-App-Look, überall einheitlich. **Indigo** für Struktur, **Gold nur für Belohnungen** (Joker, Führung, Sieg), Power-Ups eigene Farben, nie Gold. Teamfarben fest nach Position.
- **Immer hell**, keine `prefers-color-scheme`-Regeln; **keine `prefers-reduced-motion`-Regeln** (Animationen laufen immer voll); Hover nur in `@media(hover:hover)`.
- **Kontrast:** Text ≥ 4,5 : 1, Symbole ≥ 3 : 1, grauer Text immer `--muted`.
- **Animationen sprechen für sich:** Power-Up-Auftritte zeigen unter dem Namen nur einen kurzen Satz ohne Sonderregeln; Erklärungen stehen im Badge-Fenster (Tim, 17.12.2026, siehe `docs/power-ups.md`).
- **Keine Hintergrundmusik.** Einstellungen als Seiten in der Seitenleiste; Pop-ups nur für Rückfragen, Team-Aktionen und Power-Ups.
- **Multiple Choice:** die richtige Option steht an zufälliger Stelle (nicht immer derselben); Zahlen und Mengen nach Größe geordnet und so nah beieinander, dass man nicht per Logik raten kann (nicht 2 g / 2 kg / 2 t / 200 Mio. t); so auch im KI-Auftrag und in Beispielquizzen (Tim, 20.12.2026).
- **Lange Kategorienamen** werden automatisch nach Silben der Quizsprache getrennt, nur wenn nötig, je Teil mind. 4 Buchstaben; ein eigener Bindestrich ist die Trennstelle (Tim, 20.12.2026, Einzelheiten `docs/design.md`).
- Die Lehrkräfte der Schule sollen die App **ohne Erklärung** bedienen können: nichts Verstecktes, nicht überladen.

## Offene Themen

- **App-Name** noch offen, vorerst „Klassenquiz“ (eine Konstante `APP_NAME` plus Manifest). Wunsch: griffig, ohne Übersetzung in jede Sprache. Verworfen: Qlasse (klingt im Satz merkwürdig), Qlash (Esport-Marke), Quizlieb (zu niedlich), Kletti/Qlettgau (Klett-Assoziation). Diskutiert: Quizzly (US-Marke existiert; Idee: Grizzly als Maskottchen).
