# Klassenquiz – Arbeitsanleitung für Claude

Team-Quiz im Stil von „Jeopardy“ für den Unterricht. Die Lehrkraft (Tim) moderiert es live auf einem **iPad Pro 12,9"** (Safari, meist als Home-Bildschirm-App) per Beamer. Eine einzige HTML-Datei, läuft offline, speichert lokal im Browser.
Live: https://timrlb.github.io/klassenquiz/ aus `timrlb/klassenquiz`. Testsystem: `timrlb/klassentest` mit derselben Arbeitsanleitung (`CLAUDE.md` und `docs/` in beiden Repos gleich halten).

Hier steht nur der Kern. **Vor Arbeit an einem Thema die passenden Abschnitte in `docs/` lesen**, nicht die ganze Datei: `grep -no '^ *- \*\*[^*]*\*\*' docs/<datei>` zeigt die Themen mit Zeilennummer.

| Datei | Inhalt |
|---|---|
| `docs/spielregeln.md` | Spielablauf, Teams, Punkte, Joker, Spielmodi, Weitergabe, Countdown, Töne, KI-Quiz, Lehrerschlüssel, Drucken, „Meine Quizze“ |
| `docs/power-ups.md` | Aufhol-Power-Ups: Vergabe, Wirkung, Aussehen, Animation |
| `docs/formeln-editor.md` | Formeln, Chemie, Strukturformeln, Code, Noten, Editor |
| `docs/design.md` | Farben, Schriften, Kontrast, CSS-Ordnung, Symbole, Menü, Spielbrett |
| `docs/daten.md` | Speichern, Datenmodell, Export, Beispielquizze |
| `docs/sprachen.md` | Texte, Übersetzungen, Sprachwechsel im Spiel |
| `docs/entwicklung.md` | Tests, `window.__cq`, Regel-Kern, Typprüfung, Ablaufplan, Offline-Start, Prüflauf |
| `docs/aufbau.md` | alle Ordner und Dateien im Einzelnen, seltene Befehle, offener App-Name |

## Zusammenarbeit

- Antworten auf **Deutsch, in Du-Form, knapp und handyfreundlich**: was geändert wurde und warum, plus offene Fragen. Kein Nacherzählen der Schritte.
- Klare Aufträge direkt umsetzen. Nur bei echten Zielkonflikten kurz nachfragen, mit Empfehlung.
- Design in Feedback-Runden: Vorschläge begründen, Entscheidungen übernehmen und dokumentieren.
- **Nach jeder Änderung:** bauen → prüfen → passende Einzeltests → bei UI-Änderungen Screenshots ansehen → auf `main` committen und pushen → Prüflauf (dort laufen alle Tests) und Deploy prüfen → fertige `index.html` als **`Klassenquiz.html`** schicken.
- **Voller Testlauf nur einmal**, auf GitHub vor dem Veröffentlichen; lokal voll nur bei großen Umbauten (Tim, 26.12.2026).
- **Kleinigkeiten schlank** (Texte, Fragen in Beispielquizzen, KI-Auftrag u. Ä.; Tim, 20.12.2026): direkt live, nur bauen, `check_i18n.js` und der passende Einzeltest; kein Testsystem, kein voller Testlauf, keine `Klassenquiz.html`.
- **Mittleres bis hohes Risiko** (Fehler möglich oder schwer wiederherstellbar; Tim, 14.12.2026): erst in `klassentest` umsetzen und testen, nach Erfolg und ggf. Tims Freigabe nach `klassenquiz` übernehmen. Risiko selbst einschätzen.
- Neue Regeln, Designentscheidungen und verworfene Ideen in die passende Datei unter `docs/`; hierher nur Grundsätzliches.

## Aufbau

- Nur Quellen in `src/` (bzw. `tools/`, `tests/`) ändern. **`index.html` und `sw.js` sind gebaut, nie direkt bearbeiten.** Auch generiert: `src/vendor/`, `src/fonts.css`.
- `src/app/*.js` (Logik), `src/style/*.css` (Design), `src/template.html`, `src/i18n.js` (Texte), `src/quizzes/*.json` (Beispielquizze), `src/types.d.ts` (Datenmodell als Typen).
- `build.py` hängt JS und CSS in Namensreihenfolge aneinander: ein gemeinsamer Gültigkeitsbereich, Reihenfolge zählt. Neue Datei = Buchstaben-Zusatz (`08b-…`), nichts umnummerieren.
- **Neue Spielregeln gehören in den Regel-Kern** (`04a`–`04c`, `04e`–`04h`: reine Funktionen ohne Bildschirm) und bekommen dort einen Node-Test. Unterschiede zwischen Spielmodi nur als Eigenschaft in `MODES`, nie als neue Abfrage von `settings.allAnswer`.
- Zeitversetzte Abläufe im Spiel nur über `Flow`, Ebenen über dem Brett in `LAYERS` (`06b-flow.js`).

## Befehle

```bash
python3 tools/build.py                      # src/ -> index.html, sw.js
node tools/check_i18n.js                    # Texte vollständig, Platzhalter gleich
node tools/i18n.js set key "de" "en" "fr" "es"   # Spieltext (Plural: zweiter Schlüssel key_1); Menütext nur "de"
node tools/i18n.js del key1 key2            # Texte löschen
python3 tests/run.py ai_quiz joker_scoring  # einzelne Tests (mit Bildern in shots/); ohne Namen alle, ca. 80 s
npm ci && npm run typecheck                 # Typprüfung der Dateien mit // @ts-check
npm run test:rules                          # Regel-Tests ohne Browser (ca. 5 s)
git push origin main                        # GitHub prüft und veröffentlicht nur bei grünem Lauf
gh api repos/timrlb/klassenquiz/commits/main/check-runs --jq '.check_runs[] | [.name, .status, .conclusion, .output.annotations_count] | @tsv'   # letzte Zahl > 0 = Warnung: Ursache beheben, nicht nur neu starten
```

- Neue Funktionen bekommen neue Prüfungen (`check()`), besonders bei Punkten und gespeicherten Daten. Tests warten auf Zustände (`idle`, `open_tile`, `start_game`), nicht auf feste Zeiten.
- Screenshots (`shots/`, nicht im Repo) mit Viewport 1366×1024 = iPad quer. Pages und Safari cachen bis ca. 10 Minuten.
- Commit-Nachrichten auf Englisch.

## Daten (echte Daten auf den Geräten der Lehrkraft)

- **Gespeicherte Quizze und Spielstände dürfen nie verloren gehen.** IndexedDB `classroom-quiz`, Store `kv`, Schlüssel `meta`, `quiz:<id>`, `game:<id>`: **Namen nie ändern.** Schreiben über `markMeta()`, `markQuiz()`, `markGame()`, `flush()`.
- `sanitizeQuiz`/`sanitizeGame` müssen alte Formate weiter lesen. Bei jeder Änderung am Datenmodell: `docs/daten.md` lesen, neue Fixture in `tests/fixtures/`, `src/types.d.ts` anpassen.

## Grundregeln

- **Punktwertung muss fehlerfrei sein.**
- **Sprachen:** Menü und Lehrer-Dialoge nur Deutsch (`t()`/`tn()`). Spielbildschirm in der Sprache des Quiz (`tg()`/`tng()`, `data-game`), Spieltexte immer in de/en/fr/es; Französisch in Sie-Form, Spanisch in Du-Form.
- Schmale Breiten (≤ 640 px) mitprüfen, iOS-Eigenheiten zuerst bedenken.
- **Look:** moderner, einheitlicher Game-App-Look. **Indigo** für Struktur, **Gold nur für Belohnungen** (Joker, Führung, Sieg), Power-Ups eigene Farben, nie Gold. Teamfarben fest nach Position.
- **Immer hell**, keine `prefers-color-scheme`-Regeln; **keine `prefers-reduced-motion`-Regeln** (Animationen laufen immer voll); Hover nur in `@media(hover:hover)`; kein `backdrop-filter`.
- **Kontrast:** Text ≥ 4,5 : 1, Symbole ≥ 3 : 1, grauer Text immer `--muted`.
- **Animationen sprechen für sich:** Power-Up-Auftritte nur mit einem kurzen Satz ohne Sonderregeln; Erklärungen im Badge-Fenster.
- **Keine Hintergrundmusik.** Einstellungen als Seiten in der Seitenleiste; Pop-ups nur für Rückfragen, Team-Aktionen und Power-Ups.
- **Multiple Choice** (auch KI-Auftrag und Beispielquizze): richtige Option an zufälliger Stelle; Zahlen nach Größe geordnet und so nah beieinander, dass man nicht per Logik raten kann (nicht 2 g / 2 kg / 2 t / 200 Mio. t).
- **Lange Kategorienamen** trennt die App selbst nach Silben (Regeln in `docs/design.md`).
- Die Lehrkräfte der Schule sollen die App **ohne Erklärung** bedienen können: nichts Verstecktes, nicht überladen.
